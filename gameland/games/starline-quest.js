(function () {
'use strict';
if (typeof window === 'undefined') return;
if (!window.GameLand || typeof window.GameLand.register !== 'function') {
window.GameLand = window.GameLand || {
_games: [],
register: function (def) {
this._games.push(def);
}
};
}
var GAME_ID = 'starline-quest';
var GAME_NAME = '스타라인 퀘스트';
var GAME_ICON = '🔭';
var GAME_GENRE = '별자리 퍼즐';
var GAME_DESC = '네온 밤하늘의 별들을 한 붓으로 이어 별자리를 완성하는 우주 퍼즐';
var ACCENTS = ['#38bdf8', '#c084fc'];
var VIRTUAL_W = 480;
var VIRTUAL_H = 854;
var MAX_COINS_PER_RUN = 40;
var FEVER_COMBO_THRESHOLD = 6;
var FEVER_DURATION = 9.0;
var BASE_STAGE_TIME = 24.0;
var MIN_STAGE_TIME = 12.0;
var CONSTELLATION_CATALOG = [
{
name: '카시오페이아',
latin: 'Cassiopeia',
tier: 1,
nodes: [
[0.18, 0.42],
[0.34, 0.56],
[0.50, 0.45],
[0.68, 0.59],
[0.83, 0.41]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 4]
]
},
{
name: '양자리',
latin: 'Aries',
tier: 1,
nodes: [
[0.20, 0.40],
[0.44, 0.43],
[0.66, 0.51],
[0.78, 0.62],
[0.56, 0.66]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 4]
]
},
{
name: '삼각형자리',
latin: 'Triangulum',
tier: 1,
nodes: [
[0.50, 0.30],
[0.22, 0.62],
[0.78, 0.58],
[0.50, 0.50]
],
edges: [
[0, 1],
[1, 2],
[2, 0],
[0, 3],
[3, 2]
]
},
{
name: '거문고자리',
latin: 'Lyra',
tier: 1,
nodes: [
[0.50, 0.28],
[0.36, 0.42],
[0.64, 0.42],
[0.32, 0.63],
[0.68, 0.63]
],
edges: [
[0, 1],
[0, 2],
[1, 2],
[1, 3],
[2, 4],
[3, 4]
]
},
{
name: '북두칠성',
latin: 'Ursa Major',
tier: 2,
nodes: [
[0.14, 0.38],
[0.29, 0.41],
[0.43, 0.46],
[0.56, 0.51],
[0.59, 0.66],
[0.80, 0.64],
[0.82, 0.48]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 4],
[4, 5],
[5, 6],
[6, 3]
]
},
{
name: '백조자리',
latin: 'Cygnus',
tier: 2,
nodes: [
[0.50, 0.25],
[0.50, 0.46],
[0.50, 0.70],
[0.20, 0.44],
[0.80, 0.44],
[0.34, 0.33],
[0.66, 0.33]
],
edges: [
[0, 1],
[1, 2],
[3, 1],
[1, 4],
[3, 5],
[5, 0],
[0, 6],
[6, 4]
]
},
{
name: '오리온자리',
latin: 'Orion',
tier: 2,
nodes: [
[0.28, 0.28],
[0.72, 0.28],
[0.40, 0.49],
[0.50, 0.48],
[0.60, 0.47],
[0.30, 0.71],
[0.70, 0.71]
],
edges: [
[0, 2],
[2, 3],
[3, 4],
[4, 1],
[0, 1],
[2, 5],
[5, 6],
[6, 4]
]
},
{
name: '페가수스자리',
latin: 'Pegasus',
tier: 2,
nodes: [
[0.30, 0.32],
[0.70, 0.32],
[0.70, 0.60],
[0.30, 0.60],
[0.16, 0.46],
[0.84, 0.46]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 0],
[0, 4],
[4, 3],
[1, 5],
[5, 2]
]
},
{
name: '전갈자리',
latin: 'Scorpius',
tier: 3,
nodes: [
[0.20, 0.30],
[0.34, 0.36],
[0.24, 0.44],
[0.46, 0.44],
[0.56, 0.54],
[0.64, 0.66],
[0.78, 0.68],
[0.84, 0.56]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[1, 3],
[3, 4],
[4, 5],
[5, 6],
[6, 7]
]
},
{
name: '용자리',
latin: 'Draco',
tier: 3,
nodes: [
[0.22, 0.28],
[0.38, 0.25],
[0.44, 0.37],
[0.26, 0.40],
[0.58, 0.44],
[0.74, 0.52],
[0.62, 0.65],
[0.38, 0.68],
[0.24, 0.58]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 0],
[2, 4],
[4, 5],
[5, 6],
[6, 7],
[7, 8]
]
},
{
name: '불사조자리',
latin: 'Phoenix',
tier: 3,
nodes: [
[0.50, 0.24],
[0.26, 0.38],
[0.74, 0.38],
[0.36, 0.52],
[0.64, 0.52],
[0.50, 0.64],
[0.50, 0.76]
],
edges: [
[0, 1],
[0, 2],
[1, 3],
[2, 4],
[3, 4],
[3, 5],
[4, 5],
[1, 2],
[5, 6]
]
},
{
name: '쌍둥이자리',
latin: 'Gemini',
tier: 3,
nodes: [
[0.32, 0.26],
[0.68, 0.26],
[0.30, 0.48],
[0.70, 0.48],
[0.28, 0.70],
[0.72, 0.70],
[0.50, 0.38],
[0.50, 0.60]
],
edges: [
[0, 1],
[0, 2],
[1, 3],
[2, 4],
[3, 5],
[2, 6],
[6, 3],
[4, 7],
[7, 5]
]
},
{
name: '일식의 왕관',
latin: 'Corona Eclipse',
tier: 4,
boss: true,
nodes: [
[0.50, 0.23],
[0.74, 0.32],
[0.82, 0.54],
[0.66, 0.72],
[0.34, 0.72],
[0.18, 0.54],
[0.26, 0.32],
[0.50, 0.48]
],
edges: [
[0, 1],
[1, 2],
[2, 3],
[3, 4],
[4, 5],
[5, 6],
[6, 0],
[0, 7],
[7, 3],
[5, 7],
[7, 1]
]
},
{
name: '성운의 심장',
latin: 'Nebula Core',
tier: 4,
boss: true,
nodes: [
[0.50, 0.24],
[0.24, 0.38],
[0.76, 0.38],
[0.24, 0.62],
[0.76, 0.62],
[0.50, 0.75],
[0.50, 0.49]
],
edges: [
[0, 1],
[0, 2],
[1, 3],
[2, 4],
[3, 5],
[4, 5],
[0, 6],
[1, 6],
[2, 6],
[3, 6],
[4, 6],
[5, 6]
]
}
];
function clamp(v, min, max) {
return v < min ? min : v > max ? max : v;
}
function lerp(a, b, t) {
return a + (b - a) * t;
}
function dist(x1, y1, x2, y2) {
var dx = x2 - x1;
var dy = y2 - y1;
return Math.sqrt(dx * dx + dy * dy);
}
function randRange(min, max) {
return min + Math.random() * (max - min);
}
function edgeKey(a, b) {
return a < b ? a + '-' + b : b + '-' + a;
}
function safeSfx(api, name) {
try {
if (api && api.sfx && typeof api.sfx[name] === 'function') {
api.sfx[name]();
}
} catch (_err) {
// Ignore audio errors when locked

}
}
function isEditableTarget(el) {
if (!el || !el.tagName) return false;
var tag = el.tagName.toUpperCase();
return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}
function drawStarShape(ctx, cx, cy, spikes, outerR, innerR, rot) {
var step = Math.PI / spikes;
var angle = rot || -Math.PI / 2;
ctx.beginPath();
for (var i = 0; i < spikes * 2; i++) {
var r = i % 2 === 0 ? outerR : innerR;
var x = cx + Math.cos(angle) * r;
var y = cy + Math.sin(angle) * r;
if (i === 0) ctx.moveTo(x, y);
else ctx.lineTo(x, y);
angle += step;
}
ctx.closePath();
}
function drawPreview(ctx, w, h, t) {
ctx.save();
var grad = ctx.createLinearGradient(0, 0, w, h);
grad.addColorStop(0, '#070b1e');
grad.addColorStop(0.5, '#131638');
grad.addColorStop(1, '#1e113a');
ctx.fillStyle = grad;
ctx.fillRect(0, 0, w, h);
var neb1 = ctx.createRadialGradient(w * 0.25, h * 0.3, 4, w * 0.25, h * 0.3, w * 0.55);
neb1.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
neb1.addColorStop(1, 'rgba(56, 189, 248, 0)');
ctx.fillStyle = neb1;
ctx.fillRect(0, 0, w, h);
var neb2 = ctx.createRadialGradient(w * 0.78, h * 0.72, 4, w * 0.78, h * 0.72, w * 0.52);
neb2.addColorStop(0, 'rgba(192, 132, 252, 0.28)');
neb2.addColorStop(1, 'rgba(192, 132, 252, 0)');
ctx.fillStyle = neb2;
ctx.fillRect(0, 0, w, h);
for (var i = 0; i < 24; i++) {
var sx = ((i * 73.13) % 1) * w;
var sy = ((i * 41.77) % 1) * h;
var tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 2.1 + i * 1.3));
ctx.fillStyle = 'rgba(224, 242, 254, ' + (tw * 0.75).toFixed(2) + ')';
ctx.beginPath();
ctx.arc(sx, sy, 0.9 + (i % 3) * 0.45, 0, Math.PI * 2);
ctx.fill();
}
var pts = [
[w * 0.16, h * 0.58],
[w * 0.34, h * 0.34],
[w * 0.52, h * 0.52],
[w * 0.70, h * 0.30],
[w * 0.85, h * 0.54]
];
var cycle = (t * 0.65) % 5.2;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
ctx.lineWidth = 2;
ctx.setLineDash([4, 5]);
ctx.beginPath();
for (var p = 0; p < pts.length; p++) {
if (p === 0) ctx.moveTo(pts[p][0], pts[p][1]);
else ctx.lineTo(pts[p][0], pts[p][1]);
}
ctx.stroke();
ctx.setLineDash([]);
ctx.shadowColor = '#38bdf8';
ctx.shadowBlur = 12;
ctx.strokeStyle = '#38bdf8';
ctx.lineWidth = 3;
ctx.beginPath();
ctx.moveTo(pts[0][0], pts[0][1]);
var segs = pts.length - 1;
var prog = clamp(cycle, 0, segs);
for (var s = 0; s < segs; s++) {
var f = clamp(prog - s, 0, 1);
if (f > 0) {
var nx = lerp(pts[s][0], pts[s + 1][0], f);
var ny = lerp(pts[s][1], pts[s + 1][1], f);
ctx.lineTo(nx, ny);
}
}
ctx.stroke();
ctx.shadowBlur = 0;
for (var k = 0; k < pts.length; k++) {
var lit = prog >= k - 0.05;
var pulse = 1 + 0.18 * Math.sin(t * 4 + k);
var r = (lit ? 6.2 : 4.2) * pulse;
if (lit) {
var glow = ctx.createRadialGradient(pts[k][0], pts[k][1], 1, pts[k][0], pts[k][1], r * 2.5);
glow.addColorStop(0, 'rgba(56, 189, 248, 0.9)');
glow.addColorStop(1, 'rgba(192, 132, 252, 0)');
ctx.fillStyle = glow;
ctx.beginPath();
ctx.arc(pts[k][0], pts[k][1], r * 2.5, 0, Math.PI * 2);
ctx.fill();
}
ctx.fillStyle = lit ? '#f8fafc' : '#94a3b8';
drawStarShape(ctx, pts[k][0], pts[k][1], 4, r, r * 0.42, t * 0.5 + k);
ctx.fill();
}
var shootT = (t * 0.8) % 3.0;
if (shootT < 0.7) {
var sf = shootT / 0.7;
var shX = lerp(w * 0.85, w * 0.15, sf);
var shY = lerp(h * 0.12, h * 0.44, sf);
var shGrad = ctx.createLinearGradient(shX, shY, shX + 32, shY - 14);
shGrad.addColorStop(0, 'rgba(248, 250, 252, 0.95)');
shGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
ctx.strokeStyle = shGrad;
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(shX, shY);
ctx.lineTo(shX + 32, shY - 14);
ctx.stroke();
}
ctx.restore();
}
function createStyleText() {
return [
'.slq-root {',
'  position: relative;',
'  width: 100%;',
'  height: 100%;',
'  min-height: 360px;',
'  overflow: hidden;',
'  background: #050816;',
'  display: flex;',
'  align-items: center;',
'  justify-content: center;',
'  user-select: none;',
'  -webkit-user-select: none;',
'  touch-action: none;',
'  font-family: "Pretendard", "Apple SD Gothic Neo", "Noto Sans KR", system-ui, sans-serif;',
'}',
'.slq-root [hidden] { display: none !important; }',
'.slq-stage {',
'  position: relative;',
'  width: 100%;',
'  height: 100%;',
'  display: flex;',
'  align-items: center;',
'  justify-content: center;',
'}',
'.slq-canvas {',
'  display: block;',
'  background: #050816;',
'  border-radius: 14px;',
'  box-shadow: 0 18px 50px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(56, 189, 248, 0.18);',
'  touch-action: none;',
'}',
'.slq-overlay {',
'  position: absolute;',
'  inset: 0;',
'  display: flex;',
'  align-items: center;',
'  justify-content: center;',
'  padding: 20px;',
'  background: radial-gradient(circle at 50% 35%, rgba(15, 23, 42, 0.72), rgba(5, 8, 22, 0.90));',
'  backdrop-filter: blur(6px);',
'  -webkit-backdrop-filter: blur(6px);',
'  z-index: 10;',
'}',
'.slq-card {',
'  width: 100%;',
'  max-width: 340px;',
'  background: linear-gradient(165deg, rgba(15, 23, 42, 0.94), rgba(24, 16, 48, 0.96));',
'  border: 1px solid rgba(56, 189, 248, 0.35);',
'  border-radius: 22px;',
'  padding: 24px 20px;',
'  text-align: center;',
'  color: #f8fafc;',
'  box-shadow: 0 20px 55px rgba(0, 0, 0, 0.6), 0 0 32px rgba(56, 189, 248, 0.16);',
'}',
'.slq-badge {',
'  display: inline-block;',
'  padding: 4px 12px;',
'  border-radius: 999px;',
'  font-size: 12px;',
'  font-weight: 700;',
'  letter-spacing: 0.04em;',
'  color: #7dd3fc;',
'  background: rgba(56, 189, 248, 0.14);',
'  border: 1px solid rgba(56, 189, 248, 0.32);',
'  margin-bottom: 10px;',
'}',
'.slq-title {',
'  margin: 0 0 8px;',
'  font-size: 26px;',
'  font-weight: 800;',
'  letter-spacing: -0.02em;',
'  background: linear-gradient(90deg, #7dd3fc, #e9d5ff);',
'  -webkit-background-clip: text;',
'  background-clip: text;',
'  color: transparent;',
'}',
'.slq-sub {',
'  margin: 0 0 16px;',
'  font-size: 13.5px;',
'  line-height: 1.55;',
'  color: #cbd5e1;',
'}',
'.slq-rules {',
'  text-align: left;',
'  background: rgba(15, 23, 42, 0.65);',
'  border: 1px solid rgba(148, 163, 184, 0.18);',
'  border-radius: 14px;',
'  padding: 12px 14px;',
'  margin-bottom: 18px;',
'  font-size: 12.5px;',
'  line-height: 1.6;',
'  color: #e2e8f0;',
'}',
'.slq-rule-line { margin: 3px 0; }',
'.slq-stats {',
'  display: grid;',
'  grid-template-columns: repeat(3, 1fr);',
'  gap: 8px;',
'  margin-bottom: 18px;',
'}',
'.slq-stat {',
'  background: rgba(15, 23, 42, 0.72);',
'  border: 1px solid rgba(192, 132, 252, 0.26);',
'  border-radius: 12px;',
'  padding: 10px 6px;',
'}',
'.slq-stat-label {',
'  font-size: 11px;',
'  color: #94a3b8;',
'  margin-bottom: 4px;',
'}',
'.slq-stat-val {',
'  font-size: 18px;',
'  font-weight: 800;',
'  color: #f8fafc;',
'}',
'.slq-btn {',
'  width: 100%;',
'  border: 0;',
'  border-radius: 14px;',
'  padding: 14px 18px;',
'  font-size: 16px;',
'  font-weight: 800;',
'  color: #050816;',
'  background: linear-gradient(90deg, #38bdf8, #c084fc);',
'  cursor: pointer;',
'  box-shadow: 0 10px 24px rgba(56, 189, 248, 0.34);',
'  transition: transform 0.12s ease, filter 0.12s ease;',
'}',
'.slq-btn:hover { filter: brightness(1.08); }',
'.slq-btn:active { transform: scale(0.97); }',
'.slq-btn-sec {',
'  margin-top: 10px;',
'  background: rgba(30, 41, 59, 0.9);',
'  color: #e2e8f0;',
'  border: 1px solid rgba(148, 163, 184, 0.3);',
'  box-shadow: none;',
'}',
'.slq-hud-btns {',
'  position: absolute;',
'  top: 10px;',
'  right: 10px;',
'  display: flex;',
'  gap: 6px;',
'  z-index: 6;',
'}',
'.slq-mini-btn {',
'  border: 1px solid rgba(56, 189, 248, 0.35);',
'  background: rgba(15, 23, 42, 0.78);',
'  color: #e2e8f0;',
'  border-radius: 10px;',
'  padding: 6px 10px;',
'  font-size: 12px;',
'  font-weight: 700;',
'  cursor: pointer;',
'  backdrop-filter: blur(4px);',
'}',
'.slq-mini-btn:hover { background: rgba(30, 41, 59, 0.92); }'
].join('\n');
}
function createGame(root, api) {
var styleEl = document.createElement('style');
styleEl.setAttribute('data-game-style', GAME_ID);
styleEl.textContent = createStyleText();
document.head.appendChild(styleEl);
var container = document.createElement('div');
container.className = 'slq-root';
var stageWrap = document.createElement('div');
stageWrap.className = 'slq-stage';
var canvas = document.createElement('canvas');
canvas.className = 'slq-canvas';
canvas.setAttribute('aria-label', GAME_NAME);
stageWrap.appendChild(canvas);
var hudBtns = document.createElement('div');
hudBtns.className = 'slq-hud-btns';
var hintBtn = document.createElement('button');
hintBtn.type = 'button';
hintBtn.className = 'slq-mini-btn';
hintBtn.textContent = '✨ 힌트 (H)';
var undoBtn = document.createElement('button');
undoBtn.type = 'button';
undoBtn.className = 'slq-mini-btn';
undoBtn.textContent = '↩ 되돌리기';
var pauseBtn = document.createElement('button');
pauseBtn.type = 'button';
pauseBtn.className = 'slq-mini-btn';
pauseBtn.textContent = '⏸ 일시정지';
hudBtns.appendChild(hintBtn);
hudBtns.appendChild(undoBtn);
hudBtns.appendChild(pauseBtn);
stageWrap.appendChild(hudBtns);
// Start overlay card

var startOverlay = document.createElement('div');
startOverlay.className = 'slq-overlay';
var startCard = document.createElement('div');
startCard.className = 'slq-card';
var startBadge = document.createElement('div');
startBadge.className = 'slq-badge';
startBadge.textContent = GAME_ICON + ' ' + GAME_GENRE;
var startTitle = document.createElement('h2');
startTitle.className = 'slq-title';
startTitle.textContent = GAME_NAME;
var startSub = document.createElement('p');
startSub.className = 'slq-sub';
startSub.textContent = '빛나는 별을 드래그하거나 탭해 모든 별자리를 완성하세요. 콤보를 쌓으면 피버 타임이 발동합니다!';
var rulesBox = document.createElement('div');
rulesBox.className = 'slq-rules';
var ruleTexts = [
'• 드래그 / 탭 / 방향키로 인접한 별을 연결하세요.',
'• 골든 노바(★) · 시간 결정(⏳) · 자석 펄스(⚡) 보너스!',
'• 6콤보 달성 시 🔥 FEVER TIME (점수 2.5배 + 네온 글로우)',
'• 4스테이지마다 🌑 일식 보스 & ☄️ 유성우 위기 이벤트!'
];
for (var rIdx = 0; rIdx < ruleTexts.length; rIdx++) {
var rLine = document.createElement('div');
rLine.className = 'slq-rule-line';
rLine.textContent = ruleTexts[rIdx];
rulesBox.appendChild(rLine);
}
var startBtn = document.createElement('button');
startBtn.type = 'button';
startBtn.className = 'slq-btn';
startBtn.textContent = '관측 시작하기';
startCard.appendChild(startBadge);
startCard.appendChild(startTitle);
startCard.appendChild(startSub);
startCard.appendChild(rulesBox);
startCard.appendChild(startBtn);
startOverlay.appendChild(startCard);
// Pause overlay

var pauseOverlay = document.createElement('div');
pauseOverlay.className = 'slq-overlay';
pauseOverlay.hidden = true;
var pauseCard = document.createElement('div');
pauseCard.className = 'slq-card';
var pauseTitle = document.createElement('h2');
pauseTitle.className = 'slq-title';
pauseTitle.textContent = '일시정지';
var pauseSub = document.createElement('p');
pauseSub.className = 'slq-sub';
pauseSub.textContent = '별빛 관측이 잠시 멈췄습니다.';
var resumeBtn = document.createElement('button');
resumeBtn.type = 'button';
resumeBtn.className = 'slq-btn';
resumeBtn.textContent = '계속하기';
var restartFromPauseBtn = document.createElement('button');
restartFromPauseBtn.type = 'button';
restartFromPauseBtn.className = 'slq-btn slq-btn-sec';
restartFromPauseBtn.textContent = '처음부터 다시';
pauseCard.appendChild(pauseTitle);
pauseCard.appendChild(pauseSub);
pauseCard.appendChild(resumeBtn);
pauseCard.appendChild(restartFromPauseBtn);
pauseOverlay.appendChild(pauseCard);
// Game over overlay

var overOverlay = document.createElement('div');
overOverlay.className = 'slq-overlay';
overOverlay.hidden = true;
var overCard = document.createElement('div');
overCard.className = 'slq-card';
var overBadge = document.createElement('div');
overBadge.className = 'slq-badge';
overBadge.textContent = '관측 종료';
var overTitle = document.createElement('h2');
overTitle.className = 'slq-title';
overTitle.textContent = '별빛이 저물었습니다';
var overStats = document.createElement('div');
overStats.className = 'slq-stats';
function makeStatCell(label) {
var cell = document.createElement('div');
cell.className = 'slq-stat';
var lbl = document.createElement('div');
lbl.className = 'slq-stat-label';
lbl.textContent = label;
var val = document.createElement('div');
val.className = 'slq-stat-val';
val.textContent = '0';
cell.appendChild(lbl);
cell.appendChild(val);
return { cell: cell, val: val };
}
var statScore = makeStatCell('최종 점수');
var statStage = makeStatCell('완성 별자리');
var statBest = makeStatCell('최고 기록');
overStats.appendChild(statScore.cell);
overStats.appendChild(statStage.cell);
overStats.appendChild(statBest.cell);
var overCoinsLine = document.createElement('p');
overCoinsLine.className = 'slq-sub';
overCoinsLine.textContent = '획득 코인: 0';
var retryBtn = document.createElement('button');
retryBtn.type = 'button';
retryBtn.className = 'slq-btn';
retryBtn.textContent = '다시 도전하기';
overCard.appendChild(overBadge);
overCard.appendChild(overTitle);
overCard.appendChild(overStats);
overCard.appendChild(overCoinsLine);
overCard.appendChild(retryBtn);
overOverlay.appendChild(overCard);
stageWrap.appendChild(startOverlay);
stageWrap.appendChild(pauseOverlay);
stageWrap.appendChild(overOverlay);
container.appendChild(stageWrap);
root.appendChild(container);
var ctx = canvas.getContext('2d');
var state = {
phase: 'start', // 'start' | 'playing' | 'clear_anim' | 'gameover'

paused: false,
destroyed: false,
playReported: false,
score: 0,
bestScore: 0,
coinsEarned: 0,
stageNum: 1,
clearedCount: 0,
combo: 0,
maxCombo: 0,
feverTimer: 0,
feverActive: false,
timeLeft: BASE_STAGE_TIME,
maxTime: BASE_STAGE_TIME,
hintsLeft: 3,
hintEdgeKey: null,
hintFlash: 0,
clearAnimTimer: 0,
elapsed: 0,
shakeTime: 0,
shakeMag: 0,
flashAlpha: 0,
flashColor: '#38bdf8',
pointerDown: false,
pointerX: VIRTUAL_W * 0.5,
pointerY: VIRTUAL_H * 0.5,
activeNode: -1,
hoverNode: -1,
kbCursor: 0,
constellation: null,
nodes: [],
edges: [],
edgeMap: {},
connectedEdges: {},
edgeOrder: [],
nodeHistory: [],
particles: [],
shockwaves: [],
floatingTexts: [],
cursorTrail: [],
shootingStars: [],
meteors: [],
meteorEventTimer: 0,
meteorWarning: 0,
eclipseAngle: 0,
eclipsePulse: 0,
isBossStage: false,
bgStarsFar: [],
bgStarsMid: [],
bgNebulae: [],
lastComboTime: 0
};
function initBackground() {
state.bgStarsFar = [];
state.bgStarsMid = [];
state.bgNebulae = [];
for (var i = 0; i < 65; i++) {
state.bgStarsFar.push({
x: Math.random() * VIRTUAL_W,
y: Math.random() * VIRTUAL_H,
r: randRange(0.7, 1.8),
speed: randRange(4, 11),
phase: Math.random() * Math.PI * 2,
color: i % 5 === 0 ? '#bae6fd' : i % 7 === 0 ? '#e9d5ff' : '#f8fafc'
});
}
for (var j = 0; j < 28; j++) {
state.bgStarsMid.push({
x: Math.random() * VIRTUAL_W,
y: Math.random() * VIRTUAL_H,
r: randRange(1.4, 2.8),
speed: randRange(14, 28),
phase: Math.random() * Math.PI * 2,
color: j % 2 === 0 ? '#38bdf8' : '#c084fc'
});
}
state.bgNebulae = [
{ x: 110, y: 210, r: 210, vx: 6, vy: 4, c1: 'rgba(56, 189, 248, 0.16)', c2: 'rgba(56, 189, 248, 0)' },
{ x: 370, y: 580, r: 240, vx: -5, vy: -3, c1: 'rgba(192, 132, 252, 0.18)', c2: 'rgba(192, 132, 252, 0)' },
{ x: 240, y: 410, r: 190, vx: 3, vy: -5, c1: 'rgba(244, 114, 182, 0.11)', c2: 'rgba(244, 114, 182, 0)' }
];
}
function awardCoins(amount) {
if (amount <= 0) return;
var remain = MAX_COINS_PER_RUN - state.coinsEarned;
if (remain <= 0) return;
var grant = Math.min(amount, remain);
state.coinsEarned += grant;
if (api && typeof api.addCoins === 'function') {
try {
api.addCoins(grant);
} catch (_e) {
// ignore

}
}
}
function reportPlayOnce() {
if (state.playReported) return;
state.playReported = true;
if (api && typeof api.addPlay === 'function') {
try {
api.addPlay();
} catch (_e) {
// ignore

}
}
}
function updateBestScore() {
if (state.score > state.bestScore) {
state.bestScore = state.score;
if (api && typeof api.setBest === 'function') {
try {
api.setBest(state.bestScore);
} catch (_e) {
// ignore

}
}
}
}
function triggerShake(mag, duration) {
state.shakeMag = Math.max(state.shakeMag, mag);
state.shakeTime = Math.max(state.shakeTime, duration);
}
function spawnParticles(x, y, color, count, speedMin, speedMax) {
for (var i = 0; i < count; i++) {
var ang = Math.random() * Math.PI * 2;
var spd = randRange(speedMin || 45, speedMax || 190);
state.particles.push({
x: x,
y: y,
vx: Math.cos(ang) * spd,
vy: Math.sin(ang) * spd,
size: randRange(1.8, 4.4),
life: randRange(0.35, 0.85),
maxLife: 0.85,
color: color,
drag: 0.94
});
}
}
function spawnShockwave(x, y, color, maxR) {
state.shockwaves.push({
x: x,
y: y,
r: 8,
maxR: maxR || 70,
life: 0.48,
maxLife: 0.48,
color: color || '#38bdf8'
});
}
function spawnFloatingText(x, y, text, color, size) {
state.floatingTexts.push({
x: x,
y: y,
vy: -56,
text: text,
color: color || '#f8fafc',
size: size || 20,
life: 1.05,
maxLife: 1.05
});
}
function pickConstellation(stageNum) {
var isBoss = stageNum % 4 === 0;
var pool = [];
if (isBoss) {
for (var b = 0; b < CONSTELLATION_CATALOG.length; b++) {
if (CONSTELLATION_CATALOG[b].boss) pool.push(CONSTELLATION_CATALOG[b]);
}
} else {
var maxTier = stageNum <= 2 ? 1 : stageNum <= 5 ? 2 : 3;
var minTier = stageNum <= 3 ? 1 : stageNum <= 7 ? 2 : 2;
for (var i = 0; i < CONSTELLATION_CATALOG.length; i++) {
var item = CONSTELLATION_CATALOG[i];
if (!item.boss && item.tier >= minTier && item.tier <= maxTier) {
pool.push(item);
}
}
}
if (pool.length === 0) pool = CONSTELLATION_CATALOG;
var chosen = pool[(stageNum - 1 + Math.floor(Math.random() * pool.length)) % pool.length];
return chosen;
}
function loadStage(stageNum) {
var tpl = pickConstellation(stageNum);
state.constellation = tpl;
state.isBossStage = !!tpl.boss || stageNum % 4 === 0;
state.connectedEdges = {};
state.edgeOrder = [];
state.nodeHistory = [];
state.activeNode = -1;
state.hoverNode = -1;
state.kbCursor = 0;
state.hintEdgeKey = null;
state.hintFlash = 0;
state.meteors = [];
state.meteorWarning = 0;
state.meteorEventTimer = state.isBossStage ? 3.5 : randRange(6.5, 11.0);
var timeBudget = Math.max(MIN_STAGE_TIME, BASE_STAGE_TIME - (stageNum - 1) * 0.85);
if (state.isBossStage) timeBudget += 4.5;
state.maxTime = timeBudget;
state.timeLeft = timeBudget;
var areaX = 36;
var areaY = 175;
var areaW = VIRTUAL_W - 72;
var areaH = 540;
var flipX = stageNum > 4 && Math.random() < 0.4;
var jitter = stageNum > 2 ? 12 : 0;
state.nodes = [];
for (var i = 0; i < tpl.nodes.length; i++) {
var nx = tpl.nodes[i][0];
var ny = tpl.nodes[i][1];
if (flipX) nx = 1 - nx;
var px = areaX + nx * areaW + (jitter ? randRange(-jitter, jitter) : 0);
var py = areaY + ny * areaH + (jitter ? randRange(-jitter, jitter) : 0);
px = clamp(px, 56, VIRTUAL_W - 56);
py = clamp(py, 195, VIRTUAL_H - 135);
state.nodes.push({
id: i,
x: px,
y: py,
baseR: 13,
pulse: Math.random() * Math.PI * 2,
special: null, // 'nova' | 'chrono' | 'magnet'

specialClaimed: false,
lit: false
});
}
// Assign special stars

var specialCount = state.isBossStage ? 2 : stageNum >= 2 ? 1 : 0;
var types = ['nova', 'chrono', 'magnet'];
for (var s = 0; s < specialCount; s++) {
var idx = Math.floor(Math.random() * state.nodes.length);
if (!state.nodes[idx].special) {
state.nodes[idx].special = types[(stageNum + s) % types.length];
}
}
state.edges = [];
state.edgeMap = {};
for (var e = 0; e < tpl.edges.length; e++) {
var a = tpl.edges[e][0];
var b = tpl.edges[e][1];
var k = edgeKey(a, b);
var edgeObj = { a: a, b: b, key: k, progress: 0 };
state.edges.push(edgeObj);
state.edgeMap[k] = edgeObj;
}
if (state.isBossStage) {
spawnFloatingText(VIRTUAL_W * 0.5, 220, '🌑 일식 보스 출현!', '#f472b6', 24);
triggerShake(5, 0.35);
}
}
function startNewGame() {
reportPlayOnce();
state.phase = 'playing';
state.paused = false;
state.score = 0;
state.coinsEarned = 0;
state.stageNum = 1;
state.clearedCount = 0;
state.combo = 0;
state.maxCombo = 0;
state.feverTimer = 0;
state.feverActive = false;
state.hintsLeft = 3;
state.particles = [];
state.shockwaves = [];
state.floatingTexts = [];
state.cursorTrail = [];
state.meteors = [];
state.flashAlpha = 0;
startOverlay.hidden = true;
pauseOverlay.hidden = true;
overOverlay.hidden = true;
pauseBtn.textContent = '⏸ 일시정지';
loadStage(1);
safeSfx(api, 'tap');
}
function setPausedState(nextPaused) {
if (state.phase !== 'playing' && state.phase !== 'clear_anim') return;
state.paused = !!nextPaused;
pauseOverlay.hidden = !state.paused;
pauseBtn.textContent = state.paused ? '▶ 재개' : '⏸ 일시정지';
}
function triggerGameOver() {
state.phase = 'gameover';
state.pointerDown = false;
updateBestScore();
safeSfx(api, 'over');
triggerShake(9, 0.45);
statScore.val.textContent = String(state.score);
statStage.val.textContent = String(state.clearedCount);
statBest.val.textContent = String(state.bestScore);
overCoinsLine.textContent = '획득 코인: +' + state.coinsEarned + ' (최대 ' + MAX_COINS_PER_RUN + ')';
overOverlay.hidden = false;
}
function getConnectedCount() {
var count = 0;
for (var i = 0; i < state.edges.length; i++) {
if (state.connectedEdges[state.edges[i].key]) count++;
}
return count;
}
function activateSpecialStar(node) {
if (!node || !node.special || node.specialClaimed) return;
node.specialClaimed = true;
if (node.special === 'nova') {
var bonus = state.feverActive ? 450 : 250;
state.score += bonus;
awardCoins(2);
spawnParticles(node.x, node.y, '#fbbf24', 24, 60, 220);
spawnShockwave(node.x, node.y, '#fbbf24', 85);
spawnFloatingText(node.x, node.y - 26, '★ 골든 노바 +' + bonus, '#fbbf24', 20);
safeSfx(api, 'score');
} else if (node.special === 'chrono') {
state.timeLeft = Math.min(state.maxTime + 4, state.timeLeft + 4.5);
spawnParticles(node.x, node.y, '#22d3ee', 20, 50, 180);
spawnShockwave(node.x, node.y, '#22d3ee', 80);
spawnFloatingText(node.x, node.y - 26, '⏳ 시간 +4.5s', '#22d3ee', 20);
safeSfx(api, 'combo');
} else if (node.special === 'magnet') {
spawnParticles(node.x, node.y, '#e879f9', 22, 60, 200);
spawnShockwave(node.x, node.y, '#e879f9', 90);
spawnFloatingText(node.x, node.y - 26, '⚡ 자석 펄스!', '#e879f9', 20);
autoConnectOneEdge();
}
updateBestScore();
}
function autoConnectOneEdge() {
for (var i = 0; i < state.edges.length; i++) {
var e = state.edges[i];
if (!state.connectedEdges[e.key]) {
state.connectedEdges[e.key] = true;
state.edgeOrder.push(e.key);
state.nodes[e.a].lit = true;
state.nodes[e.b].lit = true;
var mx = (state.nodes[e.a].x + state.nodes[e.b].x) * 0.5;
var my = (state.nodes[e.a].y + state.nodes[e.b].y) * 0.5;
spawnParticles(mx, my, '#e879f9', 18, 40, 150);
safeSfx(api, 'score');
checkStageClear();
return true;
}
}
return false;
}
function checkStageClear() {
if (getConnectedCount() < state.edges.length) return;
state.phase = 'clear_anim';
state.clearAnimTimer = 1.35;
state.pointerDown = false;
state.clearedCount += 1;
var timeBonus = Math.round(state.timeLeft * 25);
var bossBonus = state.isBossStage ? 800 : 0;
var meteorBonus = state.meteors.length > 0 ? 300 : 0;
var mult = state.feverActive ? 2.5 : 1 + Math.min(state.combo, 10) * 0.1;
var totalAdd = Math.round((350 + timeBonus + bossBonus + meteorBonus) * mult);
state.score += totalAdd;
updateBestScore();
awardCoins(state.isBossStage ? 6 : 3);
state.flashAlpha = 0.45;
state.flashColor = state.isBossStage ? '#f472b6' : '#38bdf8';
triggerShake(7, 0.35);
safeSfx(api, state.feverActive ? 'fever' : 'score');
for (var i = 0; i < state.nodes.length; i++) {
var nd = state.nodes[i];
spawnParticles(nd.x, nd.y, state.feverActive ? '#fde047' : '#38bdf8', 14, 55, 200);
spawnShockwave(nd.x, nd.y, '#c084fc', 65);
}
spawnFloatingText(
VIRTUAL_W * 0.5,
VIRTUAL_H * 0.46,
state.constellation.name + ' 완성! +' + totalAdd,
state.feverActive ? '#fde047' : '#7dd3fc',
24
);
if (meteorBonus > 0) {
spawnFloatingText(VIRTUAL_W * 0.5, VIRTUAL_H * 0.52, '☄️ 유성우 돌파 보너스!', '#fb923c', 18);
}
state.meteors = [];
}
function tryConnectEdge(fromIdx, toIdx) {
if (fromIdx === toIdx || fromIdx < 0 || toIdx < 0) return false;
var key = edgeKey(fromIdx, toIdx);
var edge = state.edgeMap[key];
if (!edge) {
// Invalid connection attempt

state.combo = 0;
state.feverActive = false;
state.feverTimer = 0;
triggerShake(4, 0.18);
safeSfx(api, 'hit');
var tNode = state.nodes[toIdx];
spawnFloatingText(tNode.x, tNode.y - 22, '경로 이탈!', '#fb7185', 16);
return false;
}
if (state.connectedEdges[key]) {
// Already connected, just move active cursor smoothly without penalty

state.activeNode = toIdx;
state.kbCursor = toIdx;
safeSfx(api, 'tap');
return true;
}
state.connectedEdges[key] = true;
state.edgeOrder.push(key);
state.nodeHistory.push({ from: fromIdx, to: toIdx, key: key });
state.nodes[fromIdx].lit = true;
state.nodes[toIdx].lit = true;
state.activeNode = toIdx;
state.kbCursor = toIdx;
if (state.hintEdgeKey === key) {
state.hintEdgeKey = null;
}
state.combo += 1;
if (state.combo > state.maxCombo) state.maxCombo = state.combo;
state.lastComboTime = state.elapsed;
if (!state.feverActive && state.combo >= FEVER_COMBO_THRESHOLD) {
state.feverActive = true;
state.feverTimer = FEVER_DURATION;
state.flashAlpha = 0.35;
state.flashColor = '#facc15';
triggerShake(6, 0.28);
safeSfx(api, 'fever');
spawnFloatingText(VIRTUAL_W * 0.5, 250, '🔥 FEVER TIME! x2.5', '#fde047', 26);
} else {
safeSfx(api, state.combo >= 3 ? 'combo' : 'tap');
}
var basePts = 100 + state.combo * 20;
var mult = state.feverActive ? 2.5 : 1.0;
var pts = Math.round(basePts * mult);
state.score += pts;
updateBestScore();
var nA = state.nodes[fromIdx];
var nB = state.nodes[toIdx];
var midX = (nA.x + nB.x) * 0.5;
var midY = (nA.y + nB.y) * 0.5;
var burstColor = state.feverActive ? '#fde047' : '#38bdf8';
spawnParticles(nB.x, nB.y, burstColor, 14, 45, 175);
spawnParticles(midX, midY, '#c084fc', 8, 25, 110);
spawnShockwave(nB.x, nB.y, burstColor, 52);
spawnFloatingText(nB.x, nB.y - 24, '+' + pts, burstColor, 17);
triggerShake(2.2, 0.10);
activateSpecialStar(nA);
activateSpecialStar(nB);
checkStageClear();
return true;
}
function undoLastEdge() {
if (state.phase !== 'playing' || state.paused) return;
if (state.nodeHistory.length === 0) return;
var last = state.nodeHistory.pop();
delete state.connectedEdges[last.key];
var idx = state.edgeOrder.lastIndexOf(last.key);
if (idx >= 0) state.edgeOrder.splice(idx, 1);
state.activeNode = last.from;
state.kbCursor = last.from;
state.combo = 0;
safeSfx(api, 'tap');
}
function useHint() {
if (state.phase !== 'playing' || state.paused) return;
if (state.hintsLeft <= 0) {
spawnFloatingText(VIRTUAL_W * 0.5, 160, '힌트가 모두 소진됐습니다', '#94a3b8', 16);
return;
}
var candidate = null;
if (state.activeNode >= 0) {
for (var i = 0; i < state.edges.length; i++) {
var e = state.edges[i];
if (!state.connectedEdges[e.key] && (e.a === state.activeNode || e.b === state.activeNode)) {
candidate = e;
break;
}
}
}
if (!candidate) {
for (var j = 0; j < state.edges.length; j++) {
if (!state.connectedEdges[state.edges[j].key]) {
candidate = state.edges[j];
break;
}
}
}
if (candidate) {
state.hintsLeft -= 1;
state.hintEdgeKey = candidate.key;
state.hintFlash = 3.2;
safeSfx(api, 'combo');
spawnFloatingText(VIRTUAL_W * 0.5, 165, '✨ 다음 별빛 경로 표시!', '#fde047', 17);
}
}
function findNodeAt(x, y, radius) {
var hitR = radius || 34;
var best = -1;
var bestD = hitR;
for (var i = 0; i < state.nodes.length; i++) {
var d = dist(x, y, state.nodes[i].x, state.nodes[i].y);
if (d < bestD) {
bestD = d;
best = i;
}
}
return best;
}
function toVirtualCoords(clientX, clientY) {
var rect = canvas.getBoundingClientRect();
if (!rect.width || !rect.height) return { x: VIRTUAL_W * 0.5, y: VIRTUAL_H * 0.5 };
return {
x: ((clientX - rect.left) / rect.width) * VIRTUAL_W,
y: ((clientY - rect.top) / rect.height) * VIRTUAL_H
};
}
function onPointerDown(ev) {
if (state.phase !== 'playing' || state.paused) return;
reportPlayOnce();
var pt = toVirtualCoords(ev.clientX, ev.clientY);
state.pointerDown = true;
state.pointerX = pt.x;
state.pointerY = pt.y;
var hit = findNodeAt(pt.x, pt.y, 38);
if (hit >= 0) {
if (state.activeNode >= 0 && state.activeNode !== hit && state.edgeMap[edgeKey(state.activeNode, hit)]) {
tryConnectEdge(state.activeNode, hit);
} else {
state.activeNode = hit;
state.kbCursor = hit;
state.nodes[hit].lit = true;
spawnShockwave(state.nodes[hit].x, state.nodes[hit].y, '#38bdf8', 38);
safeSfx(api, 'tap');
}
}
}
function onPointerMove(ev) {
if (state.phase !== 'playing' || state.paused) return;
var pt = toVirtualCoords(ev.clientX, ev.clientY);
state.pointerX = pt.x;
state.pointerY = pt.y;
state.cursorTrail.push({
x: pt.x,
y: pt.y,
life: 0.28,
maxLife: 0.28,
fever: state.feverActive
});
if (state.cursorTrail.length > 26) state.cursorTrail.shift();
var hit = findNodeAt(pt.x, pt.y, 36);
state.hoverNode = hit;
if (state.pointerDown && hit >= 0) {
if (state.activeNode < 0) {
state.activeNode = hit;
state.kbCursor = hit;
state.nodes[hit].lit = true;
safeSfx(api, 'tap');
} else if (hit !== state.activeNode) {
if (state.edgeMap[edgeKey(state.activeNode, hit)]) {
tryConnectEdge(state.activeNode, hit);
}
}
}
}
function onPointerUp() {
state.pointerDown = false;
}
function moveKeyboardCursor(dx, dy) {
if (state.nodes.length === 0) return;
var cur = state.nodes[state.kbCursor] || state.nodes[0];
var best = -1;
var bestScore = Infinity;
for (var i = 0; i < state.nodes.length; i++) {
if (i === state.kbCursor) continue;
var nd = state.nodes[i];
var vx = nd.x - cur.x;
var vy = nd.y - cur.y;
var dot = vx * dx + vy * dy;
if (dot <= 12) continue;
var d = Math.sqrt(vx * vx + vy * vy);
var align = dot / d;
if (align < 0.35) continue;
var metric = d / align;
if (metric < bestScore) {
bestScore = metric;
best = i;
}
}
if (best >= 0) {
state.kbCursor = best;
safeSfx(api, 'tap');
}
}
function onKeyDown(ev) {
if (isEditableTarget(document.activeElement)) return;
var key = ev.key;
if (key === 'p' || key === 'P' || key === 'Escape') {
if (state.phase === 'playing' || state.phase === 'clear_anim') {
ev.preventDefault();
setPausedState(!state.paused);
}
return;
}
if (state.phase === 'start' && (key === 'Enter' || key === ' ')) {
ev.preventDefault();
startNewGame();
return;
}
if (state.phase === 'gameover' && (key === 'Enter' || key === ' ')) {
ev.preventDefault();
startNewGame();
return;
}
if (state.phase !== 'playing' || state.paused) return;
if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
ev.preventDefault();
moveKeyboardCursor(-1, 0);
} else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
ev.preventDefault();
moveKeyboardCursor(1, 0);
} else if (key === 'ArrowUp' || key === 'w' || key === 'W') {
ev.preventDefault();
moveKeyboardCursor(0, -1);
} else if (key === 'ArrowDown' || key === 's' || key === 'S') {
ev.preventDefault();
moveKeyboardCursor(0, 1);
} else if (key === 'Enter' || key === ' ') {
ev.preventDefault();
reportPlayOnce();
if (state.activeNode < 0) {
state.activeNode = state.kbCursor;
state.nodes[state.kbCursor].lit = true;
safeSfx(api, 'tap');
} else if (state.activeNode === state.kbCursor) {
// Auto-connect any adjacent unvisited edge

for (var i = 0; i < state.edges.length; i++) {
var e = state.edges[i];
if (!state.connectedEdges[e.key]) {
if (e.a === state.activeNode) {
tryConnectEdge(e.a, e.b);
break;
} else if (e.b === state.activeNode) {
tryConnectEdge(e.b, e.a);
break;
}
}
}
} else {
tryConnectEdge(state.activeNode, state.kbCursor);
}
} else if (key === 'Backspace' || key === 'z' || key === 'Z') {
ev.preventDefault();
undoLastEdge();
} else if (key === 'h' || key === 'H') {
ev.preventDefault();
useHint();
}
}
function resizeCanvas() {
var rect = stageWrap.getBoundingClientRect();
var availW = Math.max(240, rect.width || VIRTUAL_W);
var availH = Math.max(320, rect.height || VIRTUAL_H);
var scale = Math.min(availW / VIRTUAL_W, availH / VIRTUAL_H);
var cssW = Math.floor(VIRTUAL_W * scale);
var cssH = Math.floor(VIRTUAL_H * scale);
var dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.style.width = cssW + 'px';
canvas.style.height = cssH + 'px';
canvas.width = Math.round(VIRTUAL_W * dpr);
canvas.height = Math.round(VIRTUAL_H * dpr);
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
function spawnMeteor() {
var fromLeft = Math.random() < 0.5;
state.meteors.push({
x: fromLeft ? -25 : VIRTUAL_W + 25,
y: randRange(180, 560),
vx: fromLeft ? randRange(130, 210) : -randRange(130, 210),
vy: randRange(40, 110),
r: randRange(9, 14),
rot: Math.random() * Math.PI * 2
});
}
function updateBackground(dt) {
var speedMult = state.feverActive ? 2.6 : 1 + Math.min(state.combo, 8) * 0.12;
for (var i = 0; i < state.bgStarsFar.length; i++) {
var s = state.bgStarsFar[i];
s.y += s.speed * speedMult * dt;
s.phase += dt * 2.2;
if (s.y > VIRTUAL_H + 4) {
s.y = -4;
s.x = Math.random() * VIRTUAL_W;
}
}
for (var j = 0; j < state.bgStarsMid.length; j++) {
var m = state.bgStarsMid[j];
m.y += m.speed * speedMult * dt;
m.phase += dt * 3.1;
if (m.y > VIRTUAL_H + 6) {
m.y = -6;
m.x = Math.random() * VIRTUAL_W;
}
}
for (var n = 0; n < state.bgNebulae.length; n++) {
var nb = state.bgNebulae[n];
nb.x += nb.vx * dt;
nb.y += nb.vy * dt;
if (nb.x < 40 || nb.x > VIRTUAL_W - 40) nb.vx *= -1;
if (nb.y < 100 || nb.y > VIRTUAL_H - 100) nb.vy *= -1;
}
if (Math.random() < dt * (state.feverActive ? 1.2 : 0.35)) {
state.shootingStars.push({
x: randRange(60, VIRTUAL_W),
y: randRange(30, 260),
vx: -randRange(260, 420),
vy: randRange(120, 210),
life: 0.65,
maxLife: 0.65
});
}
for (var sh = state.shootingStars.length - 1; sh >= 0; sh--) {
var st = state.shootingStars[sh];
st.x += st.vx * dt;
st.y += st.vy * dt;
st.life -= dt;
if (st.life <= 0) state.shootingStars.splice(sh, 1);
}
}
function updateEffects(dt) {
if (state.shakeTime > 0) {
state.shakeTime = Math.max(0, state.shakeTime - dt);
if (state.shakeTime === 0) state.shakeMag = 0;
}
if (state.flashAlpha > 0) {
state.flashAlpha = Math.max(0, state.flashAlpha - dt * 1.4);
}
for (var i = state.particles.length - 1; i >= 0; i--) {
var p = state.particles[i];
p.x += p.vx * dt;
p.y += p.vy * dt;
p.vx *= p.drag;
p.vy *= p.drag;
p.life -= dt;
if (p.life <= 0) state.particles.splice(i, 1);
}
for (var s = state.shockwaves.length - 1; s >= 0; s--) {
var sw = state.shockwaves[s];
sw.life -= dt;
var f = 1 - clamp(sw.life / sw.maxLife, 0, 1);
sw.r = lerp(8, sw.maxR, f);
if (sw.life <= 0) state.shockwaves.splice(s, 1);
}
for (var t = state.floatingTexts.length - 1; t >= 0; t--) {
var ft = state.floatingTexts[t];
ft.y += ft.vy * dt;
ft.life -= dt;
if (ft.life <= 0) state.floatingTexts.splice(t, 1);
}
for (var c = state.cursorTrail.length - 1; c >= 0; c--) {
state.cursorTrail[c].life -= dt;
if (state.cursorTrail[c].life <= 0) state.cursorTrail.splice(c, 1);
}
}
function updateGameplay(dt) {
state.elapsed += dt;
updateBackground(dt);
updateEffects(dt);
if (state.phase === 'clear_anim') {
state.clearAnimTimer -= dt;
if (state.clearAnimTimer <= 0) {
state.stageNum += 1;
state.phase = 'playing';
loadStage(state.stageNum);
}
return;
}
if (state.phase !== 'playing') return;
if (state.hintFlash > 0) {
state.hintFlash = Math.max(0, state.hintFlash - dt);
if (state.hintFlash === 0) state.hintEdgeKey = null;
}
if (state.feverActive) {
state.feverTimer -= dt;
if (state.feverTimer <= 0) {
state.feverActive = false;
state.feverTimer = 0;
}
}
var drainRate = state.feverActive ? 0.72 : 1.0;
state.timeLeft -= dt * drainRate;
if (state.timeLeft <= 0) {
state.timeLeft = 0;
triggerGameOver();
return;
}
if (state.isBossStage) {
state.eclipseAngle += dt * 0.9;
state.eclipsePulse += dt * 2.4;
}
// Meteor shower crisis event

state.meteorEventTimer -= dt;
if (state.meteorEventTimer <= 0) {
state.meteorWarning = 1.6;
state.meteorEventTimer = state.isBossStage ? 5.0 : randRange(8.5, 13.0);
spawnFloatingText(VIRTUAL_W * 0.5, 165, '☄️ 유성우 접근 중!', '#fb923c', 18);
}
if (state.meteorWarning > 0) {
state.meteorWarning -= dt;
if (state.meteorWarning <= 0) {
var burst = state.isBossStage ? 3 : 2;
for (var mb = 0; mb < burst; mb++) spawnMeteor();
}
}
for (var mi = state.meteors.length - 1; mi >= 0; mi--) {
var met = state.meteors[mi];
met.x += met.vx * dt;
met.y += met.vy * dt;
met.rot += dt * 4.5;
if (Math.random() < 0.45) {
state.particles.push({
x: met.x,
y: met.y,
vx: -met.vx * 0.15 + randRange(-20, 20),
vy: -met.vy * 0.15 + randRange(-20, 20),
size: randRange(1.5, 3.2),
life: 0.25,
maxLife: 0.25,
color: '#fb923c',
drag: 0.92
});
}
if (met.x < -50 || met.x > VIRTUAL_W + 50 || met.y > VIRTUAL_H + 50) {
state.meteors.splice(mi, 1);
}
}
for (var ni = 0; ni < state.nodes.length; ni++) {
state.nodes[ni].pulse += dt * 3.4;
}
}
function drawBackground() {
var bgGrad = ctx.createLinearGradient(0, 0, 0, VIRTUAL_H);
bgGrad.addColorStop(0, '#050817');
bgGrad.addColorStop(0.5, state.isBossStage ? '#190b29' : '#0b1128');
bgGrad.addColorStop(1, '#120a26');
ctx.fillStyle = bgGrad;
ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
for (var n = 0; n < state.bgNebulae.length; n++) {
var nb = state.bgNebulae[n];
var g = ctx.createRadialGradient(nb.x, nb.y, 10, nb.x, nb.y, nb.r);
g.addColorStop(0, nb.c1);
g.addColorStop(1, nb.c2);
ctx.fillStyle = g;
ctx.beginPath();
ctx.arc(nb.x, nb.y, nb.r, 0, Math.PI * 2);
ctx.fill();
}
// Subtle star-chart grid

ctx.strokeStyle = 'rgba(56, 189, 248, 0.05)';
ctx.lineWidth = 1;
for (var gx = 40; gx < VIRTUAL_W; gx += 80) {
ctx.beginPath();
ctx.moveTo(gx, 130);
ctx.lineTo(gx, VIRTUAL_H - 70);
ctx.stroke();
}
for (var gy = 170; gy < VIRTUAL_H - 70; gy += 80) {
ctx.beginPath();
ctx.moveTo(20, gy);
ctx.lineTo(VIRTUAL_W - 20, gy);
ctx.stroke();
}
for (var i = 0; i < state.bgStarsFar.length; i++) {
var s = state.bgStarsFar[i];
var a = 0.3 + 0.65 * Math.abs(Math.sin(s.phase));
ctx.globalAlpha = a;
ctx.fillStyle = s.color;
ctx.beginPath();
ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
ctx.fill();
}
for (var j = 0; j < state.bgStarsMid.length; j++) {
var m = state.bgStarsMid[j];
var ma = 0.4 + 0.55 * Math.abs(Math.sin(m.phase));
ctx.globalAlpha = ma;
ctx.fillStyle = m.color;
ctx.beginPath();
ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
ctx.fill();
}
ctx.globalAlpha = 1;
for (var sh = 0; sh < state.shootingStars.length; sh++) {
var st = state.shootingStars[sh];
var sf = clamp(st.life / st.maxLife, 0, 1);
var grad = ctx.createLinearGradient(st.x, st.y, st.x - st.vx * 0.14, st.y - st.vy * 0.14);
grad.addColorStop(0, 'rgba(248, 250, 252, ' + sf.toFixed(2) + ')');
grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
ctx.strokeStyle = grad;
ctx.lineWidth = 2.2;
ctx.beginPath();
ctx.moveTo(st.x, st.y);
ctx.lineTo(st.x - st.vx * 0.14, st.y - st.vy * 0.14);
ctx.stroke();
}
if (state.isBossStage && state.phase === 'playing') {
var cx = VIRTUAL_W * 0.5;
var cy = 445;
var ringR = 165 + Math.sin(state.eclipsePulse) * 8;
ctx.save();
ctx.strokeStyle = 'rgba(244, 114, 182, 0.22)';
ctx.lineWidth = 3;
ctx.setLineDash([14, 10]);
ctx.beginPath();
ctx.arc(cx, cy, ringR, state.eclipseAngle, state.eclipseAngle + Math.PI * 2);
ctx.stroke();
ctx.setLineDash([]);
ctx.restore();
}
}
function drawConstellation() {
if (!state.constellation) return;
// Blueprint guide edges

for (var i = 0; i < state.edges.length; i++) {
var e = state.edges[i];
var a = state.nodes[e.a];
var b = state.nodes[e.b];
if (state.connectedEdges[e.key]) continue;
var isHint = state.hintEdgeKey === e.key;
ctx.save();
if (isHint) {
ctx.strokeStyle = '#fde047';
ctx.shadowColor = '#fde047';
ctx.shadowBlur = 14;
ctx.lineWidth = 4;
ctx.setLineDash([8, 6]);
} else {
ctx.strokeStyle = state.isBossStage
? 'rgba(244, 114, 182, 0.28)'
: 'rgba(148, 163, 184, 0.28)';
ctx.lineWidth = 2.5;
ctx.setLineDash([6, 7]);
}
ctx.beginPath();
ctx.moveTo(a.x, a.y);
ctx.lineTo(b.x, b.y);
ctx.stroke();
ctx.restore();
}
// Connected glowing edges

for (var c = 0; c < state.edges.length; c++) {
var ce = state.edges[c];
if (!state.connectedEdges[ce.key]) continue;
var na = state.nodes[ce.a];
var nb = state.nodes[ce.b];
ctx.save();
var lineGrad = ctx.createLinearGradient(na.x, na.y, nb.x, nb.y);
if (state.feverActive) {
lineGrad.addColorStop(0, '#fde047');
lineGrad.addColorStop(0.5, '#fb923c');
lineGrad.addColorStop(1, '#f472b6');
} else {
lineGrad.addColorStop(0, '#38bdf8');
lineGrad.addColorStop(1, '#c084fc');
}
ctx.strokeStyle = lineGrad;
ctx.shadowColor = state.feverActive ? '#facc15' : '#38bdf8';
ctx.shadowBlur = 16;
ctx.lineWidth = 5;
ctx.lineCap = 'round';
ctx.beginPath();
ctx.moveTo(na.x, na.y);
ctx.lineTo(nb.x, nb.y);
ctx.stroke();
ctx.strokeStyle = 'rgba(248, 250, 252, 0.85)';
ctx.shadowBlur = 0;
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.moveTo(na.x, na.y);
ctx.lineTo(nb.x, nb.y);
ctx.stroke();
ctx.restore();
}
// Active drag tether line

if (state.pointerDown && state.activeNode >= 0 && state.phase === 'playing') {
var act = state.nodes[state.activeNode];
ctx.save();
ctx.strokeStyle = state.feverActive ? 'rgba(253, 224, 71, 0.7)' : 'rgba(125, 211, 252, 0.7)';
ctx.lineWidth = 3;
ctx.setLineDash([5, 5]);
ctx.beginPath();
ctx.moveTo(act.x, act.y);
ctx.lineTo(state.pointerX, state.pointerY);
ctx.stroke();
ctx.restore();
}
// Star nodes

for (var k = 0; k < state.nodes.length; k++) {
var nd = state.nodes[k];
var isActive = k === state.activeNode;
var isHover = k === state.hoverNode || k === state.kbCursor;
var pulse = 1 + 0.14 * Math.sin(nd.pulse);
var outerR = (nd.lit ? 14 : 11) * pulse;
var glowColor = '#38bdf8';
if (nd.special && !nd.specialClaimed) {
glowColor = nd.special === 'nova' ? '#fbbf24' : nd.special === 'chrono' ? '#22d3ee' : '#e879f9';
} else if (state.feverActive && nd.lit) {
glowColor = '#fde047';
}
var aura = ctx.createRadialGradient(nd.x, nd.y, 2, nd.x, nd.y, outerR * 2.4);
aura.addColorStop(0, glowColor);
aura.addColorStop(1, 'rgba(56, 189, 248, 0)');
ctx.globalAlpha = nd.lit || isActive ? 0.8 : 0.35;
ctx.fillStyle = aura;
ctx.beginPath();
ctx.arc(nd.x, nd.y, outerR * 2.4, 0, Math.PI * 2);
ctx.fill();
ctx.globalAlpha = 1;
if (isActive || isHover) {
ctx.strokeStyle = isActive ? '#fde047' : 'rgba(125, 211, 252, 0.7)';
ctx.lineWidth = isActive ? 2.5 : 1.6;
ctx.beginPath();
ctx.arc(nd.x, nd.y, outerR + 7, 0, Math.PI * 2);
ctx.stroke();
}
ctx.fillStyle = nd.lit ? '#ffffff' : '#cbd5e1';
drawStarShape(ctx, nd.x, nd.y, 4, outerR, outerR * 0.42, nd.pulse * 0.15);
ctx.fill();
if (nd.special && !nd.specialClaimed) {
ctx.font = 'bold 13px sans-serif';
ctx.textAlign = 'center';
ctx.fillStyle = glowColor;
var iconTxt = nd.special === 'nova' ? '★' : nd.special === 'chrono' ? '⏳' : '⚡';
ctx.fillText(iconTxt, nd.x, nd.y - outerR - 8);
}
}
}
function drawMeteorsAndEffects() {
// Cursor trail

for (var c = 0; c < state.cursorTrail.length; c++) {
var tr = state.cursorTrail[c];
var tf = clamp(tr.life / tr.maxLife, 0, 1);
ctx.fillStyle = tr.fever
? 'rgba(253, 224, 71, ' + (tf * 0.65).toFixed(2) + ')'
: 'rgba(56, 189, 248, ' + (tf * 0.55).toFixed(2) + ')';
ctx.beginPath();
ctx.arc(tr.x, tr.y, 2 + tf * 5, 0, Math.PI * 2);
ctx.fill();
}
// Meteors

for (var m = 0; m < state.meteors.length; m++) {
var met = state.meteors[m];
ctx.save();
ctx.translate(met.x, met.y);
ctx.rotate(met.rot);
var mg = ctx.createRadialGradient(0, 0, 2, 0, 0, met.r * 1.8);
mg.addColorStop(0, '#fde047');
mg.addColorStop(0.5, '#fb923c');
mg.addColorStop(1, 'rgba(251, 146, 60, 0)');
ctx.fillStyle = mg;
ctx.beginPath();
ctx.arc(0, 0, met.r * 1.8, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = '#fff7ed';
drawStarShape(ctx, 0, 0, 5, met.r, met.r * 0.55, 0);
ctx.fill();
ctx.restore();
}
// Shockwaves

for (var s = 0; s < state.shockwaves.length; s++) {
var sw = state.shockwaves[s];
var sf = clamp(sw.life / sw.maxLife, 0, 1);
ctx.save();
ctx.globalAlpha = sf * 0.85;
ctx.strokeStyle = sw.color;
ctx.lineWidth = 2.5 * sf + 0.8;
ctx.beginPath();
ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
ctx.stroke();
ctx.restore();
}
// Particles

for (var p = 0; p < state.particles.length; p++) {
var pt = state.particles[p];
var pf = clamp(pt.life / pt.maxLife, 0, 1);
ctx.globalAlpha = pf;
ctx.fillStyle = pt.color;
ctx.beginPath();
ctx.arc(pt.x, pt.y, pt.size * pf, 0, Math.PI * 2);
ctx.fill();
}
ctx.globalAlpha = 1;
// Floating texts

for (var f = 0; f < state.floatingTexts.length; f++) {
var ft = state.floatingTexts[f];
var ff = clamp(ft.life / ft.maxLife, 0, 1);
ctx.save();
ctx.globalAlpha = ff;
ctx.font = '800 ' + ft.size + 'px "Pretendard", system-ui, sans-serif';
ctx.textAlign = 'center';
ctx.shadowColor = 'rgba(0, 0, 0, 0.8)';
ctx.shadowBlur = 8;
ctx.fillStyle = ft.color;
ctx.fillText(ft.text, ft.x, ft.y);
ctx.restore();
}
}
function drawHUD() {
// Top HUD panel

ctx.save();
ctx.fillStyle = 'rgba(10, 15, 36, 0.78)';
ctx.fillRect(0, 0, VIRTUAL_W, 126);
ctx.strokeStyle = state.feverActive ? 'rgba(250, 204, 21, 0.55)' : 'rgba(56, 189, 248, 0.25)';
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(0, 126);
ctx.lineTo(VIRTUAL_W, 126);
ctx.stroke();
ctx.textAlign = 'left';
ctx.fillStyle = '#94a3b8';
ctx.font = '700 12px "Pretendard", system-ui, sans-serif';
ctx.fillText('STAGE ' + state.stageNum + (state.isBossStage ? ' · BOSS' : ''), 18, 28);
ctx.fillStyle = '#f8fafc';
ctx.font = '800 26px "Pretendard", system-ui, sans-serif';
ctx.fillText(String(state.score), 18, 58);
if (state.constellation) {
ctx.fillStyle = '#bae6fd';
ctx.font = '700 14px "Pretendard", system-ui, sans-serif';
var doneCount = getConnectedCount();
ctx.fillText(
state.constellation.name + ' (' + doneCount + '/' + state.edges.length + ')',
18,
84
);
}
// Combo & Fever badge

ctx.textAlign = 'right';
if (state.feverActive) {
ctx.fillStyle = '#fde047';
ctx.font = '800 16px "Pretendard", system-ui, sans-serif';
ctx.fillText('🔥 FEVER x2.5 (' + state.feverTimer.toFixed(1) + 's)', VIRTUAL_W - 18, 84);
} else if (state.combo >= 2) {
ctx.fillStyle = '#c084fc';
ctx.font = '800 16px "Pretendard", system-ui, sans-serif';
ctx.fillText(state.combo + ' COMBO', VIRTUAL_W - 18, 84);
}
// Time bar

var barX = 18;
var barY = 98;
var barW = VIRTUAL_W - 36;
var barH = 12;
var ratio = clamp(state.timeLeft / Math.max(1, state.maxTime), 0, 1);
ctx.fillStyle = 'rgba(30, 41, 59, 0.9)';
ctx.fillRect(barX, barY, barW, barH);
var barGrad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
if (ratio < 0.25) {
barGrad.addColorStop(0, '#fb7185');
barGrad.addColorStop(1, '#f43f5e');
} else if (state.feverActive) {
barGrad.addColorStop(0, '#fde047');
barGrad.addColorStop(1, '#fb923c');
} else {
barGrad.addColorStop(0, '#38bdf8');
barGrad.addColorStop(1, '#c084fc');
}
ctx.fillStyle = barGrad;
ctx.fillRect(barX, barY, barW * ratio, barH);
// Bottom status footer

ctx.fillStyle = 'rgba(10, 15, 36, 0.72)';
ctx.fillRect(0, VIRTUAL_H - 56, VIRTUAL_W, 56);
ctx.textAlign = 'left';
ctx.fillStyle = '#cbd5e1';
ctx.font = '600 13px "Pretendard", system-ui, sans-serif';
ctx.fillText('힌트: ' + state.hintsLeft + '회  |  코인: +' + state.coinsEarned, 18, VIRTUAL_H - 24);
ctx.textAlign = 'right';
ctx.fillStyle = '#94a3b8';
ctx.fillText('최고 ' + state.bestScore, VIRTUAL_W - 18, VIRTUAL_H - 24);
// Fever screen border glow

if (state.feverActive) {
var glowA = 0.45 + 0.3 * Math.sin(state.elapsed * 8);
ctx.strokeStyle = 'rgba(250, 204, 21, ' + glowA.toFixed(2) + ')';
ctx.lineWidth = 10;
ctx.strokeRect(5, 5, VIRTUAL_W - 10, VIRTUAL_H - 10);
}
if (state.flashAlpha > 0) {
ctx.globalAlpha = state.flashAlpha;
ctx.fillStyle = state.flashColor;
ctx.fillRect(0, 0, VIRTUAL_W, VIRTUAL_H);
}
ctx.restore();
}
function render() {
ctx.save();
if (state.shakeTime > 0 && state.shakeMag > 0) {
var sx = randRange(-state.shakeMag, state.shakeMag);
var sy = randRange(-state.shakeMag, state.shakeMag);
ctx.translate(sx, sy);
}
drawBackground();
drawConstellation();
drawMeteorsAndEffects();
drawHUD();
ctx.restore();
}
var rafId = 0;
var lastTs = 0;
function loop(ts) {
if (state.destroyed) return;
rafId = window.requestAnimationFrame(loop);
if (!lastTs) lastTs = ts;
var dt = Math.min(0.05, (ts - lastTs) / 1000);
lastTs = ts;
if (!state.paused) {
updateGameplay(dt);
}
render();
}
// Event bindings

function onStartClick() { startNewGame(); }
function onRetryClick() { startNewGame(); }
function onResumeClick() { setPausedState(false); }
function onRestartFromPause() { startNewGame(); }
function onPauseBtnClick() { setPausedState(!state.paused); }
function onHintBtnClick() { useHint(); }
function onUndoBtnClick() { undoLastEdge(); }
startBtn.addEventListener('click', onStartClick);
retryBtn.addEventListener('click', onRetryClick);
resumeBtn.addEventListener('click', onResumeClick);
restartFromPauseBtn.addEventListener('click', onRestartFromPause);
pauseBtn.addEventListener('click', onPauseBtnClick);
hintBtn.addEventListener('click', onHintBtnClick);
undoBtn.addEventListener('click', onUndoBtnClick);
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('resize', resizeCanvas);
initBackground();
loadStage(1);
resizeCanvas();
rafId = window.requestAnimationFrame(loop);
return {
pause: function () {
setPausedState(true);
},
resume: function () {
setPausedState(false);
},
setPaused: function (flag) {
setPausedState(!!flag);
},
destroy: function () {
state.destroyed = true;
if (rafId) window.cancelAnimationFrame(rafId);
startBtn.removeEventListener('click', onStartClick);
retryBtn.removeEventListener('click', onRetryClick);
resumeBtn.removeEventListener('click', onResumeClick);
restartFromPauseBtn.removeEventListener('click', onRestartFromPause);
pauseBtn.removeEventListener('click', onPauseBtnClick);
hintBtn.removeEventListener('click', onHintBtnClick);
undoBtn.removeEventListener('click', onUndoBtnClick);
canvas.removeEventListener('pointerdown', onPointerDown);
window.removeEventListener('pointermove', onPointerMove);
window.removeEventListener('pointerup', onPointerUp);
window.removeEventListener('pointercancel', onPointerUp);
window.removeEventListener('keydown', onKeyDown);
window.removeEventListener('resize', resizeCanvas);
if (styleEl && styleEl.parentNode) {
styleEl.parentNode.removeChild(styleEl);
}
if (container && container.parentNode) {
container.parentNode.removeChild(container);
}
}
};
}
window.GameLand.register({
id: GAME_ID,
name: GAME_NAME,
icon: GAME_ICON,
genre: GAME_GENRE,
desc: GAME_DESC,
accents: ACCENTS,
preview: drawPreview,
create: createGame,
isNew: false
}); })();