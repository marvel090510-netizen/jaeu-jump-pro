/*!  * ============================================================================  *  재우의 게임랜드 · KITE CUTTER  (아이디: kite-cutter)  * ----------------------------------------------------------------------------  *  순수 자바스크립트 모듈 파일. HTML 태그 없이 window.GameLand.register() 로  *  포털에 등록한다. 렌더링은 Canvas 2D, 사운드는 WebAudio(포털 api.sfx 우선,  *  없으면 내부 신스로 폴백) 를 사용한다.  *  *  가상 해상도 : 480 x 854 (세로 9:16 비율), 레터박스 + dpr<=2 대응  *  조작        : 터치 드래그 / 마우스 이동 / 키보드 방향키·WASD, 대시는 버튼·탭·Space  *  구성        : 웨이브 난이도 곡선, 콤보 배수, FEVER TIME, 폭풍 위기 이벤트,  *                5웨이브마다 등장하는 보스 카이트  * ============================================================================  */ (function () {
'use strict';
var GL = window.GameLand;
if (!GL || typeof GL.register !== 'function') {
return;
}
/* ==========================================================================    * 0. 기본 상수    * ========================================================================== */
var VW = 480;
// 가상 폭

var VH = 854;
// 가상 높이

var TAU = Math.PI * 2;
var MAX_DPR = 2;
// 기기 픽셀비 상한

var TRAIL_LIFE = 0.80;
// 플레이어 리본의 수명(초)

var TRAIL_CUT_AGE = 0.42;
// 절단 판정에 쓰이는 리본의 최대 나이(초)

var FEVER_COMBO = 6;
// 이 콤보에 도달하면 FEVER TIME

var FEVER_TIME = 8.5;
// FEVER 지속 시간(초)

var COMBO_WINDOW = 2.4;
// 콤보 유지 시간(초)

var MAX_COINS_PER_RUN = 40;
// 한 판 최대 코인

var DASH_SPEED = 1180;
// 대시 속도(px/s)

var WAVE_TIME = 26;
// 일반 웨이브 길이(초)

var START_LIVES = 3;
var DASH_BTN = { x: VW - 74, y: VH - 92, r: 44 };
/* ==========================================================================    * 1. 수학 · 색상 유틸리티    * ========================================================================== */
function clamp(v, a, b) {
return v < a ? a : (v > b ? b : v);
}
function lerp(a, b, t) {
return a + (b - a) * t;
}
function rand(a, b) {
return a + Math.random() * (b - a);
}
function randInt(a, b) {
return Math.floor(a + Math.random() * (b - a + 1));
}
function pick(list) {
return list[(Math.random() * list.length) | 0];
}
function hyphen(x, y) {
return Math.sqrt(x * x + y * y);
}
function dist(ax, ay, bx, by) {
var dx = ax - bx;
var dy = ay - by;
return Math.sqrt(dx * dx + dy * dy);
}
function easeOutCubic(t) {
var u = 1 - t;
return 1 - u * u * u;
}
function easeOutQuad(t) {
return 1 - (1 - t) * (1 - t);
}
function easeOutBack(t) {
var c = 1.9;
var u = t - 1;
return 1 + (c + 1) * u * u * u + c * u * u;
}
function approach(cur, target, delta) {
if (cur < target) {
return Math.min(cur + delta, target);
}
return Math.max(cur - delta, target);
}
/* 선분과 원의 충돌 판정 — 리본 절단의 핵심 */
function segCircleHit(x1, y1, x2, y2, cx, cy, r) {
var dx = x2 - x1;
var dy = y2 - y1;
var len2 = dx * dx + dy * dy;
var t = 0;
if (len2 > 0.0001) {
t = ((cx - x1) * dx + (cy - y1) * dy) / len2;
t = t < 0 ? 0 : (t > 1 ? 1 : t);
}
var px = x1 + dx * t;
var py = y1 + dy * t;
var ddx = cx - px;
var ddy = cy - py;
return (ddx * ddx + ddy * ddy) <= r * r;
}
/* 16진 색상 파싱 */
function parseHex(hex) {
var h = String(hex === undefined || hex === null ? '#000000' : hex).replace('#', '');
if (h.length === 3) {
h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
}
var n = parseInt(h, 16);
if (!isFinite(n)) {
n = 0;
}
return {
r: (n >> 16) & 255,
g: (n >> 8) & 255,
b: n & 255
};
}
function rgba(hex, alpha) {
var c = parseHex(hex);
var a = alpha === undefined ? 1 : clamp(alpha, 0, 1);
return 'rgba(' + c.r + ',' + c.g + ',' + c.b + ',' + a + ')';
}
function mixHex(a, b, t) {
var ca = parseHex(a);
var cb = parseHex(b);
var k = clamp(t, 0, 1);
var r = Math.round(lerp(ca.r, cb.r, k));
var g = Math.round(lerp(ca.g, cb.g, k));
var bl = Math.round(lerp(ca.b, cb.b, k));
return 'rgb(' + r + ',' + g + ',' + bl + ')';
}
/* 결정론적 난수(배경 생성용) */
function lcg(seed) {
var s = seed >>> 0;
return function () {
s = (s * 1664525 + 1013904223) >>> 0;
return s / 4294967296;
};
}
/* 둥근 사각형 경로 */
function roundRect(ctx, x, y, w, h, r) {
var rr = Math.min(r, w * 0.5, h * 0.5);
ctx.beginPath();
ctx.moveTo(x + rr, y);
ctx.lineTo(x + w - rr, y);
ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
ctx.lineTo(x + w, y + h - rr);
ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
ctx.lineTo(x + rr, y + h);
ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
ctx.lineTo(x, y + rr);
ctx.quadraticCurveTo(x, y, x + rr, y);
ctx.closePath();
}
/* ==========================================================================    * 2. 정적 배경 데이터 (별 · 능선 · 도시 · 안개)    * ========================================================================== */
var SKY = (function () {
var rnd = lcg(0x5EED19);
var i;
var j;
var x;
var stars = [];
for (i = 0; i < 150; i++) {
stars.push({
x: rnd() * VW,
y: rnd() * VH * 0.80,
r: 0.5 + rnd() * 1.7,
tw: rnd() * TAU,
sp: 0.5 + rnd() * 1.9,
c: rnd() < 0.14 ? '#ffd9f2' : (rnd() < 0.34 ? '#bff3ff' : '#ffffff')
});
}
function ridge(baseY, amp) {
var pa = rnd() * TAU;
var pb = rnd() * TAU;
var pc = rnd() * TAU;
var pts = [];
for (var px = -70; px <= VW + 70; px += 18) {
var n = Math.sin(px * 0.0105 + pa) * 0.62 +
Math.sin(px * 0.0262 + pb) * 0.26 +
Math.sin(px * 0.0061 + pc) * 1.0;
pts.push({ x: px, y: baseY - n * amp });
}
return pts;
}
var far = ridge(586, 62);
var mid = ridge(676, 44);
var city = [];
x = -14;
while (x < VW + 26) {
var bw = 16 + rnd() * 26;
var bh = 34 + rnd() * 122;
var wins = [];
for (var wy = 8; wy < bh - 8; wy += 13) {
for (var wx = 4; wx < bw - 6; wx += 11) {
if (rnd() < 0.44) {
wins.push({
x: wx,
y: wy,
c: rnd() < 0.55 ? '#63f0ff' : '#ff86d8',
ph: rnd() * TAU
});
}
}
}
city.push({ x: x, w: bw, h: bh, wins: wins });
x += bw + 4 + rnd() * 10;
}
var fogs = [];
for (j = 0; j < 8; j++) {
fogs.push({
x: rnd() * VW,
y: 540 + rnd() * 290,
rw: 110 + rnd() * 170,
rh: 20 + rnd() * 38,
sp: 5 + rnd() * 15,
ph: rnd() * TAU,
a: 0.028 + rnd() * 0.05
});
}
return {
stars: stars,
far: far,
mid: mid,
city: city,
fogs: fogs
};
})();
/* ==========================================================================    * 3. 배경 렌더러    * ========================================================================== */
function drawStars(ctx, t) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (var i = 0; i < SKY.stars.length; i++) {
var s = SKY.stars[i];
var tw = 0.45 + 0.55 * Math.abs(Math.sin(s.tw + t * s.sp));
ctx.fillStyle = rgba(s.c, 0.22 + tw * 0.65);
ctx.beginPath();
ctx.arc(s.x, s.y, s.r * (0.75 + tw * 0.45), 0, TAU);
ctx.fill();
if (s.r > 1.9) {
ctx.strokeStyle = rgba(s.c, 0.16 + tw * 0.22);
ctx.lineWidth = 0.8;
ctx.beginPath();
ctx.moveTo(s.x - 4, s.y);
ctx.lineTo(s.x + 4, s.y);
ctx.moveTo(s.x, s.y - 4);
ctx.lineTo(s.x, s.y + 4);
ctx.stroke();
}
}
ctx.restore();
}
function drawAurora(ctx, t, fever) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (var i = 0; i < 3; i++) {
var ph = t * (0.13 + i * 0.045) + i * 1.7;
var y = 132 + i * 52 + Math.sin(ph * 1.25) * 18;
var c = i === 1 ? '#ff4fd8' : '#38f2ff';
var grad = ctx.createLinearGradient(0, y - 100, 0, y + 110);
grad.addColorStop(0, rgba(c, 0));
grad.addColorStop(0.5, rgba(c, 0.032 + fever * 0.05));
grad.addColorStop(1, rgba(c, 0));
ctx.fillStyle = grad;
ctx.beginPath();
ctx.moveTo(-30, y);
for (var s = 0; s <= 10; s++) {
var sx = -30 + (VW + 60) * (s / 10);
var sy = y + Math.sin(ph + s * 0.72) * 26;
ctx.lineTo(sx, sy);
}
ctx.lineTo(VW + 30, y + 140);
ctx.lineTo(-30, y + 140);
ctx.closePath();
ctx.fill();
}
ctx.restore();
}
function drawMoon(ctx, t, fever) {
var mx = 372;
var my = 152;
var mr = 44;
var pulse = 0.85 + Math.sin(t * 1.1) * 0.15;
ctx.save();
var halo = ctx.createRadialGradient(mx, my, mr * 0.60, mx, my, mr * 2.7);
halo.addColorStop(0, rgba('#a9e6ff', 0.13 + fever * 0.09));
halo.addColorStop(0.45, 'rgba(120,200,255,0.07)');
halo.addColorStop(1, 'rgba(120,200,255,0)');
ctx.fillStyle = halo;
ctx.beginPath();
ctx.arc(mx, my, mr * 2.7, 0, TAU);
ctx.fill();
var body = ctx.createRadialGradient(mx - 12, my - 12, mr * 0.15, mx, my, mr);
body.addColorStop(0, '#ffffff');
body.addColorStop(0.55, '#dcf3ff');
body.addColorStop(1, '#8fc2dd');
ctx.fillStyle = body;
ctx.beginPath();
ctx.arc(mx, my, mr * pulse, 0, TAU);
ctx.fill();
ctx.globalAlpha = 0.18;
ctx.fillStyle = '#4f7c96';
ctx.beginPath();
ctx.arc(mx - 13, my - 7, 8, 0, TAU);
ctx.fill();
ctx.beginPath();
ctx.arc(mx + 11, my + 12, 6, 0, TAU);
ctx.fill();
ctx.beginPath();
ctx.arc(mx + 4, my - 18, 4.5, 0, TAU);
ctx.fill();
ctx.restore();
}
function drawRidge(ctx, pts, offsetX, fill, stroke, glow) {
if (!pts || pts.length < 2) {
return;
}
ctx.save();
ctx.beginPath();
ctx.moveTo(pts[0].x + offsetX, pts[0].y);
for (var i = 1; i < pts.length; i++) {
ctx.lineTo(pts[i].x + offsetX, pts[i].y);
}
ctx.lineTo(VW + 90, VH + 40);
ctx.lineTo(-90, VH + 40);
ctx.closePath();
ctx.fillStyle = fill;
ctx.fill();
if (stroke) {
ctx.beginPath();
ctx.moveTo(pts[0].x + offsetX, pts[0].y);
for (var j = 1; j < pts.length; j++) {
ctx.lineTo(pts[j].x + offsetX, pts[j].y);
}
ctx.lineWidth = 1.5;
ctx.strokeStyle = stroke;
if (glow) {
ctx.shadowColor = stroke;
ctx.shadowBlur = glow;
}
ctx.stroke();
}
ctx.restore();
}
function drawCity(ctx, t, fever, offsetX) {
ctx.save();
ctx.translate(offsetX, 0);
for (var i = 0; i < SKY.city.length; i++) {
var b = SKY.city[i];
var by = VH - b.h;
ctx.fillStyle = '#0a0618';
ctx.fillRect(b.x, by, b.w, b.h);
ctx.strokeStyle = rgba('#38f2ff', 0.14 + fever * 0.12);
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(b.x, by);
ctx.lineTo(b.x + b.w, by);
ctx.stroke();
for (var w = 0; w < b.wins.length; w++) {
var win = b.wins[w];
var tw = 0.45 + 0.55 * Math.abs(Math.sin(win.ph + t * 0.9));
ctx.fillStyle = rgba(win.c, 0.16 + tw * 0.4);
ctx.fillRect(b.x + win.x, by + win.y, 3.4, 5);
}
}
ctx.restore();
}
function drawFog(ctx, t, fever) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (var i = 0; i < SKY.fogs.length; i++) {
var f = SKY.fogs[i];
var fx = f.x + Math.sin(t * 0.12 + f.ph) * 40 + (i % 2 === 0 ? t * f.sp : -t * f.sp);
fx = ((fx + 240) % (VW + 480)) - 240;
var grad = ctx.createRadialGradient(fx, f.y, 0, fx, f.y, f.rw);
grad.addColorStop(0, rgba('#7ad8ff', f.a * (1 + fever * 0.5)));
grad.addColorStop(1, rgba('#7ad8ff', 0));
ctx.fillStyle = grad;
ctx.beginPath();
ctx.ellipse(fx, f.y, f.rw, f.rh, 0, 0, TAU);
ctx.fill();
}
ctx.restore();
}
function drawHorizonGlow(ctx, fever) {
var grad = ctx.createLinearGradient(0, VH * 0.52, 0, VH);
grad.addColorStop(0, rgba('#ff4fd8', 0.0));
grad.addColorStop(0.55, rgba('#ff4fd8', 0.038 + fever * 0.085));
grad.addColorStop(1, rgba('#38f2ff', 0.07 + fever * 0.06));
ctx.fillStyle = grad;
ctx.fillRect(0, VH * 0.52, VW, VH * 0.48);
}
/* 배경 전체 (프리뷰와 본 게임이 공유) */
function drawSkyLayers(ctx, t, fever, px) {
var g = ctx.createLinearGradient(0, 0, 0, VH);
g.addColorStop(0.0, mixHex('#050310', '#25041f', fever));
g.addColorStop(0.34, mixHex('#120a2c', '#4a0733', fever));
g.addColorStop(0.60, mixHex('#25103f', '#670d34', fever));
g.addColorStop(0.82, mixHex('#120a24', '#330a20', fever));
g.addColorStop(1.0, '#05030d');
ctx.fillStyle = g;
ctx.fillRect(0, 0, VW, VH);
drawAurora(ctx, t, fever);
drawStars(ctx, t);
drawMoon(ctx, t, fever);
drawHorizonGlow(ctx, fever);
drawRidge(ctx, SKY.far, px * 0.10, '#0d0820', rgba('#38f2ff', 0.16 + fever * 0.1), 10);
drawRidge(ctx, SKY.mid, px * 0.22, '#0a0618', rgba('#ff4fd8', 0.14 + fever * 0.1), 8);
drawCity(ctx, t, fever, px * 0.34);
drawFog(ctx, t, fever);
}
/* ==========================================================================    * 4. 카이트(연) 도형 렌더러    * ========================================================================== */
function drawKiteShape(ctx, x, y, r, ang, color, glow, alpha) {
var a = alpha === undefined ? 1 : clamp(alpha, 0, 1);
ctx.save();
ctx.translate(x, y);
ctx.rotate(ang);
if (glow > 0) {
ctx.shadowColor = color;
ctx.shadowBlur = glow;
}
ctx.beginPath();
ctx.moveTo(0, -r * 1.32);
ctx.lineTo(r * 0.82, -r * 0.08);
ctx.lineTo(0, r * 1.12);
ctx.lineTo(-r * 0.82, -r * 0.08);
ctx.closePath();
ctx.lineWidth = 5.4;
ctx.strokeStyle = 'rgba(4,2,12,0.88)';
ctx.stroke();
ctx.fillStyle = rgba(color, 0.17 * a);
ctx.fill();
ctx.lineWidth = 2.1;
ctx.strokeStyle = rgba(color, 0.94 * a);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(0, -r * 1.32);
ctx.lineTo(0, r * 1.12);
ctx.lineWidth = 1.2;
ctx.strokeStyle = rgba('#ffffff', 0.34 * a);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-r * 0.82, -r * 0.08);
ctx.lineTo(r * 0.82, -r * 0.08);
ctx.lineWidth = 1.1;
ctx.strokeStyle = rgba('#ffffff', 0.22 * a);
ctx.stroke();
ctx.beginPath();
ctx.arc(0, -r * 0.16, r * 0.24, 0, TAU);
ctx.fillStyle = rgba('#ffffff', 0.55 * a);
ctx.fill();
ctx.restore();
}
/* ==========================================================================    * 5. 포털 허브 카드용 실시간 프리뷰    * ========================================================================== */
/* 프리뷰용 별 (정규화 좌표) */
var PV_STARS = (function () {
var rnd = lcg(0x77A1B3);
var list = [];
for (var i = 0; i < 72; i++) {
list.push({
x: rnd(),
y: rnd() * 0.86,
r: 0.5 + rnd() * 1.5,
tw: rnd() * TAU,
sp: 0.5 + rnd() * 1.6
});
}
return list;
})();
function preview(ctx, w, h, t) {
if (!ctx || !(w > 0) || !(h > 0)) {
return;
}
var time = (typeof t === 'number' && isFinite(t)) ? t : 0;
var i;
var k;
var minSide = Math.min(w, h);
ctx.save();
ctx.beginPath();
ctx.rect(0, 0, w, h);
ctx.clip();
/* 하늘 */
var g = ctx.createLinearGradient(0, 0, 0, h);
g.addColorStop(0.0, '#070417');
g.addColorStop(0.42, '#1c0b38');
g.addColorStop(0.72, '#3a1044');
g.addColorStop(1.0, '#0a0618');
ctx.fillStyle = g;
ctx.fillRect(0, 0, w, h);
/* 오로라 */
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (i = 0; i < 2; i++) {
var ay = h * (0.18 + i * 0.13);
var ag = ctx.createLinearGradient(0, ay - h * 0.2, 0, ay + h * 0.24);
var ac = i === 0 ? '#38f2ff' : '#ff4fd8';
ag.addColorStop(0, rgba(ac, 0));
ag.addColorStop(0.5, rgba(ac, 0.10));
ag.addColorStop(1, rgba(ac, 0));
ctx.fillStyle = ag;
ctx.beginPath();
ctx.moveTo(-10, ay);
for (var sX = 0; sX <= 8; sX++) {
ctx.lineTo((w + 20) * (sX / 8) - 10, ay + Math.sin(time * 0.9 + i * 2 + sX * 0.8) * h * 0.05);
}
ctx.lineTo(w + 10, ay + h * 0.26);
ctx.lineTo(-10, ay + h * 0.26);
ctx.closePath();
ctx.fill();
}
ctx.restore();
/* 별 */
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (i = 0; i < PV_STARS.length; i++) {
var st = PV_STARS[i];
var tw = 0.4 + 0.6 * Math.abs(Math.sin(st.tw + time * st.sp));
ctx.fillStyle = rgba('#dff3ff', 0.18 + tw * 0.62);
ctx.beginPath();
ctx.arc(st.x * w, st.y * h, st.r * (0.8 + tw * 0.4), 0, TAU);
ctx.fill();
}
ctx.restore();
/* 달 */
var mx = w * 0.80;
var my = h * 0.20;
var mr = Math.max(3, minSide * 0.10);
ctx.save();
var halo = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 2.6);
halo.addColorStop(0, 'rgba(170,225,255,0.20)');
halo.addColorStop(1, 'rgba(170,225,255,0)');
ctx.fillStyle = halo;
ctx.beginPath();
ctx.arc(mx, my, mr * 2.6, 0, TAU);
ctx.fill();
ctx.fillStyle = '#e6f6ff';
ctx.beginPath();
ctx.arc(mx, my, mr, 0, TAU);
ctx.fill();
ctx.restore();
/* 능선 */
var ridgeY = h * 0.80;
ctx.save();
ctx.beginPath();
ctx.moveTo(-10, ridgeY);
for (var rx = 0; rx <= 12; rx++) {
var px = -10 + (w + 20) * (rx / 12);
ctx.lineTo(px, ridgeY - Math.sin(rx * 0.9 + 1.4) * h * 0.055);
}
ctx.lineTo(w + 10, h + 10);
ctx.lineTo(-10, h + 10);
ctx.closePath();
ctx.fillStyle = '#0b0620';
ctx.fill();
ctx.strokeStyle = rgba('#38f2ff', 0.28);
ctx.lineWidth = 1.4;
ctx.stroke();
ctx.restore();
/* 도시 불빛 */
for (i = 0; i < 26; i++) {
var lx = ((i * 37) % 100) / 100 * w;
var ly = h * (0.86 + ((i * 53) % 20) / 100);
ctx.fillStyle = rgba(i % 3 === 0 ? '#ff86d8' : '#66f2ff', 0.3 + 0.25 * Math.abs(Math.sin(time + i)));
ctx.fillRect(lx, ly, 2, 3);
}
/* 카이트 3기 + 잔상 리본 */
var palette = ['#38f2ff', '#ff4fd8', '#ffd23f'];
var baseX = [0.30, 0.68, 0.48];
var baseY = [0.40, 0.55, 0.72];
var ampX = [0.16, 0.14, 0.20];
var ampY = [0.12, 0.10, 0.08];
var spd = [1.05, 0.82, 1.32];
var kiteR = clamp(minSide * 0.085, 8, 22);
for (k = 0; k < 3; k++) {
var seed = k * 2.1 + 0.6;
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (i = 16; i >= 1; i--) {
var tt = time - i * 0.032;
var tx = w * baseX[k] + Math.sin(tt * spd[k] + seed) * w * ampX[k];
var ty = h * baseY[k] + Math.cos(tt * spd[k] * 0.8 + seed * 1.4) * h * ampY[k];
var f = 1 - i / 17;
ctx.fillStyle = rgba(palette[k], 0.06 + f * 0.30);
ctx.beginPath();
ctx.arc(tx, ty, kiteR * (0.10 + f * 0.22), 0, TAU);
ctx.fill();
}
ctx.restore();
var cx = w * baseX[k] + Math.sin(time * spd[k] + seed) * w * ampX[k];
var cy = h * baseY[k] + Math.cos(time * spd[k] * 0.8 + seed * 1.4) * h * ampY[k];
var vx = Math.cos(time * spd[k] + seed) * w * ampX[k] * spd[k];
var vy = -Math.sin(time * spd[k] * 0.8 + seed * 1.4) * h * ampY[k] * spd[k] * 0.8;
var ang = Math.atan2(vy, vx);
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rgba(palette[k], 0.16);
ctx.beginPath();
ctx.arc(cx, cy, kiteR * 1.7, 0, TAU);
ctx.fill();
ctx.restore();
drawKiteShape(ctx, cx, cy, kiteR, ang + Math.PI * 0.5, palette[k], Math.max(8, kiteR), 1);
}
/* 떠다니는 불씨 */
for (i = 0; i < 18; i++) {
var eSp = time * (0.4 + (i % 4) * 0.14) + i * 1.37;
var ex = (Math.sin(eSp * 0.8 + i) * 0.5 + 0.5) * w;
var ey = h - ((eSp * 40 + i * 31) % (h * 0.9));
ctx.fillStyle = rgba(i % 3 === 0 ? '#ffd23f' : '#8ef4ff', 0.35);
ctx.beginPath();
ctx.arc(ex, ey, 1 + (i % 3) * 0.5, 0, TAU);
ctx.fill();
}
/* 하단 어둡게 + 네온 테두리 */
var shade = ctx.createLinearGradient(0, h * 0.6, 0, h);
shade.addColorStop(0, 'rgba(5,3,15,0)');
shade.addColorStop(1, 'rgba(5,3,15,0.55)');
ctx.fillStyle = shade;
ctx.fillRect(0, 0, w, h);
var glow = 0.32 + 0.28 * Math.abs(Math.sin(time * 1.5));
ctx.strokeStyle = rgba('#38f2ff', glow * 0.55);
ctx.lineWidth = Math.max(2, minSide * 0.02);
ctx.strokeRect(2, 2, w - 4, h - 4);
ctx.strokeStyle = rgba('#ff4fd8', glow * 0.32);
ctx.lineWidth = Math.max(1, minSide * 0.008);
ctx.strokeRect(6, 6, w - 12, h - 12);
ctx.restore();
}
/* ==========================================================================    * 6. 적 정의    * ========================================================================== */
var ENEMY_DEFS = {
drone: {
hp: 1, r: 16, speed: 78, score: 100,
color: '#5cf0c4', coin: 0.45, armored: false
},
diver: {
hp: 1, r: 15, speed: 132, score: 140,
color: '#ffd23f', coin: 0.50, armored: false
},
orbiter: {
hp: 2, r: 18, speed: 104, score: 220,
color: '#ff4fd8', coin: 0.70, armored: false
},
shield: {
hp: 3, r: 22, speed: 58, score: 320,
color: '#9d7bff', coin: 0.85, armored: true
}
};
/* ==========================================================================    * 7. 주입 스타일시트 (destroy 시 통째로 제거)    * ========================================================================== */
var CSS_TEXT = [
'.kcut-host{position:absolute;inset:0;overflow:hidden;touch-action:none;',
'user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;',
'background:#05030f;font-family:"Pretendard","Apple SD Gothic Neo","Malgun Gothic",',
'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;}',
'.kcut-host [hidden]{display:none !important;}',
'.kcut-canvas{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);',
'display:block;touch-action:none;}',
'.kcut-veil{position:absolute;inset:0;z-index:6;display:flex;align-items:center;',
'justify-content:center;padding:16px;',
'background:radial-gradient(120% 90% at 50% 0%,rgba(56,242,255,0.12),',
'rgba(5,3,15,0.86) 55%,rgba(5,3,15,0.96));}',
'.kcut-card{width:min(430px,100%);max-height:94%;overflow:auto;box-sizing:border-box;',
'padding:22px 20px 18px;border-radius:22px;text-align:center;color:#e9f7ff;',
'background:linear-gradient(165deg,rgba(24,12,52,0.97),rgba(7,4,18,0.98));',
'border:1.5px solid rgba(56,242,255,0.50);',
'box-shadow:0 0 32px rgba(56,242,255,0.26),0 0 60px rgba(255,79,216,0.16),',
'inset 0 0 40px rgba(56,242,255,0.07);}',
'.kcut-icon{font-size:46px;line-height:1.1;',
'filter:drop-shadow(0 0 14px rgba(56,242,255,0.7));}',
'.kcut-title{margin-top:6px;font-size:26px;font-weight:800;letter-spacing:0.5px;',
'background:linear-gradient(90deg,#38f2ff,#ff4fd8);-webkit-background-clip:text;',
'background-clip:text;color:transparent;}',
'.kcut-genre{margin-top:4px;font-size:10.5px;letter-spacing:2.4px;color:#8ee9ff;',
'opacity:0.85;}',
'.kcut-desc{margin-top:12px;font-size:13px;line-height:1.66;color:#c8d8ea;}',
'.kcut-rules{margin:14px 0 0;padding:0;list-style:none;text-align:left;',
'font-size:12.5px;line-height:1.8;color:#a9c2d8;}',
'.kcut-rules li{display:flex;gap:8px;margin-bottom:2px;}',
'.kcut-rules b{color:#38f2ff;font-weight:700;flex:0 0 auto;}',
'.kcut-btn{margin-top:18px;display:inline-flex;align-items:center;justify-content:center;',
'width:100%;padding:14px 18px;border:0;border-radius:14px;font-size:16px;',
'font-weight:800;letter-spacing:0.4px;color:#04121a;cursor:pointer;',
'background:linear-gradient(90deg,#38f2ff,#7af1ff 40%,#ff4fd8);',
'box-shadow:0 6px 24px rgba(56,242,255,0.35);',
'transition:transform 0.1s ease,box-shadow 0.1s ease;}',
'.kcut-btn:active{transform:scale(0.965);box-shadow:0 2px 12px rgba(56,242,255,0.3);}',
'.kcut-note{margin-top:10px;font-size:11px;line-height:1.6;color:#7f96ad;}',
'.kcut-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;}',
'.kcut-stat{padding:10px 8px;border-radius:12px;background:rgba(56,242,255,0.07);',
'border:1px solid rgba(56,242,255,0.18);}',
'.kcut-stat span{display:block;font-size:10px;letter-spacing:1.4px;color:#7fd6ea;}',
'.kcut-stat strong{display:block;margin-top:3px;font-size:19px;font-weight:800;',
'color:#eaf7ff;font-variant-numeric:tabular-nums;}',
'.kcut-over-title{margin-top:4px;font-size:24px;font-weight:800;letter-spacing:2px;',
'color:#ff6b8a;text-shadow:0 0 18px rgba(255,59,92,0.6);}'
].join('');
/* ==========================================================================    * 8. 게임 인스턴스 생성    * ========================================================================== */
function create(root, api) {
var A = (api && typeof api === 'object') ? api : {};
/* ---------------- 8-1. DOM 구성 ---------------- */
var styleEl = document.createElement('style');
styleEl.setAttribute('data-kcut-style', '1');
styleEl.textContent = CSS_TEXT;
document.head.appendChild(styleEl);
/* 포털 컨테이너가 static 이면 오버레이 기준점을 만들어 준다 */
try {
var rootPos = window.getComputedStyle ? window.getComputedStyle(root).position : 'relative';
if (!rootPos || rootPos === 'static') {
root.style.position = 'relative';
}
} catch (e) {
/* 무시 */
}
var host = document.createElement('div');
host.className = 'kcut-host';
root.appendChild(host);
var canvas = document.createElement('canvas');
canvas.className = 'kcut-canvas';
host.appendChild(canvas);
var ctx = canvas.getContext('2d', { alpha: false });
function el(tag, className, text) {
var node = document.createElement(tag);
if (className) {
node.className = className;
}
if (text !== undefined && text !== null) {
node.textContent = text;
}
return node;
}
/* ---------------- 8-2. 시작 카드 ---------------- */
var startVeil = el('div', 'kcut-veil');
var startCard = el('div', 'kcut-card');
startCard.appendChild(el('div', 'kcut-icon', '🪁'));
startCard.appendChild(el('div', 'kcut-title', '카이트 커터'));
startCard.appendChild(el('div', 'kcut-genre', 'NEON KITE ARCADE'));
startCard.appendChild(el(
'div',
'kcut-desc',
'네온 하늘을 가르며 몰려오는 카이트를 베어라. ' +
'리본이 스치는 순간 적의 실체가 갈라진다. ' +
'콤보를 쌓아 FEVER에 돌입하고, 5웨이브마다 나타나는 ' +
'거대 카이트를 격추하세요.'
));
var ruleList = el('ul', 'kcut-rules');
var ruleData = [
['이동', '터치 드래그 / 마우스 / 방향키·WASD'],
['절단', '카이트의 리본을 적에게 스치게 하면 베인다'],
['대시', '우하단 버튼 · 탭 · Space — 무적 관통 돌진'],
['FEVER', '6콤보 달성 시 점수 2~3배 · 탄막 소거']
];
for (var ri = 0; ri < ruleData.length; ri++) {
var li = el('li');
li.appendChild(el('b', '', ruleData[ri][0]));
li.appendChild(el('span', '', ruleData[ri][1]));
ruleList.appendChild(li);
}
startCard.appendChild(ruleList);
var startBtn = el('button', 'kcut-btn', '탭하여 시작');
startBtn.type = 'button';
startCard.appendChild(startBtn);
startCard.appendChild(el('div', 'kcut-note', '한 판 최대 40코인 · ESC 로 일시정지'));
startVeil.appendChild(startCard);
host.appendChild(startVeil);
/* ---------------- 8-3. 결과 카드 ---------------- */
var overVeil = el('div', 'kcut-veil');
overVeil.hidden = true;
var overCard = el('div', 'kcut-card');
overCard.appendChild(el('div', 'kcut-over-title', 'GAME OVER'));
overCard.appendChild(el('div', 'kcut-genre', 'KITE CUTTER'));
var stats = el('div', 'kcut-stats');
var statScore = el('div', 'kcut-stat');
statScore.appendChild(el('span', '', 'SCORE'));
var overScore = el('strong', '', '0');
statScore.appendChild(overScore);
stats.appendChild(statScore);
var statBest = el('div', 'kcut-stat');
statBest.appendChild(el('span', '', 'BEST'));
var overBest = el('strong', '', '0');
statBest.appendChild(overBest);
stats.appendChild(statBest);
var statWave = el('div', 'kcut-stat');
statWave.appendChild(el('span', '', 'WAVE'));
var overWave = el('strong', '', '1');
statWave.appendChild(overWave);
stats.appendChild(statWave);
var statCoin = el('div', 'kcut-stat');
statCoin.appendChild(el('span', '', 'COINS'));
var overCoin = el('strong', '', '0 / 40');
statCoin.appendChild(overCoin);
stats.appendChild(statCoin);
overCard.appendChild(stats);
var overMsg = el('div', 'kcut-desc', '');
overCard.appendChild(overMsg);
var restartBtn = el('button', 'kcut-btn', '다시 도전');
restartBtn.type = 'button';
overCard.appendChild(restartBtn);
overCard.appendChild(el('div', 'kcut-note', '탭한 자리에서 바로 이어집니다'));
overVeil.appendChild(overCard);
host.appendChild(overVeil);
/* ---------------- 8-4. 상태 변수 ---------------- */
var started = false;
var playing = false;
var paused = false;
var gameOver = false;
var animT = 0;
var score = 0;
var best = (typeof A.best === 'number' && isFinite(A.best)) ? A.best : 0;
var combo = 0;
var mult = 1;
var comboTimer = 0;
var fever = false;
var feverTimer = 0;
var feverPulse = 0;
var lives = START_LIVES;
var runCoins = 0;
var wave = 1;
var waveT = 0;
var waveBanner = 0;
var bannerText = '';
var pendingBoss = false;
var spawnTimer = 1.0;
var shake = 0;
var shakeX = 0;
var shakeY = 0;
var hitFlash = 0;
var flashWhite = 0;
var boss = null;
var dpr = 1;
var enemies = [];
var bullets = [];
var coins = [];
var particles = [];
var rings = [];
var texts = [];
var player = {
x: VW * 0.5,
y: VH * 0.66,
tx: VW * 0.5,
ty: VH * 0.66,
vx: 0,
vy: 0,
r: 17,
trail: [],
trailTimer: 0,
dashT: 0,
dashCd: 0,
dashDirX: 0,
dashDirY: -1,
invuln: 0
};
var keys = {
left: false,
right: false,
up: false,
down: false
};
var drag = {
active: false
};
var storm = {
active: false,
t: 0,
next: 15,
nextBolt: 0,
bolts: []
};
/* ---------------- 8-5. 오디오 ---------------- */
var audioCtx = null;
function ensureAudio() {
if (audioCtx) {
return audioCtx;
}
try {
var Ctor = window.AudioContext || window.webkitAudioContext;
if (Ctor) {
audioCtx = new Ctor();
}
} catch (err) {
audioCtx = null;
}
return audioCtx;
}
function blip(freq, dur, type, gain) {
var ac = ensureAudio();
if (!ac) {
return;
}
try {
var osc = ac.createOscillator();
var g = ac.createGain();
osc.type = type || 'sine';
osc.frequency.setValueAtTime(freq, ac.currentTime);
g.gain.setValueAtTime(0.0001, ac.currentTime);
g.gain.exponentialRampToValueAtTime(gain || 0.06, ac.currentTime + 0.012);
g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + dur);
osc.connect(g);
g.connect(ac.destination);
osc.start();
osc.stop(ac.currentTime + dur + 0.03);
} catch (e) {
/* 무음 실패는 무시 */
}
}
/*      * 포털 사운드는 반드시 "객체의 메서드" 로 호출한다.      * api.sfx() 처럼 함수 자체를 호출하지 않는다.      */
function sfx(name) {
var bag = A.sfx;
var used = false;
try {
if (bag && typeof bag[name] === 'function') {
bag[name]();
used = true;
}
} catch (e) {
used = false;
}
if (used) {
return;
}
switch (name) {
case 'tap':
blip(520, 0.07, 'triangle', 0.05);
break;
case 'hit':
blip(150, 0.16, 'sawtooth', 0.06);
break;
case 'score':
blip(760, 0.08, 'square', 0.035);
break;
case 'combo':
blip(960, 0.11, 'triangle', 0.05);
break;
case 'fever':
blip(300, 0.55, 'sine', 0.07);
break;
case 'over':
blip(110, 0.7, 'sine', 0.08);
break;
default:
blip(440, 0.06, 'sine', 0.04);
break;
}
}
/* ---------------- 8-6. 크기 / 레터박스 ---------------- */
function resize() {
var w = host.clientWidth || root.clientWidth || VW;
var h = host.clientHeight || root.clientHeight || VH;
var s = Math.min(w / VW, h / VH);
if (!isFinite(s) || s <= 0) {
s = 1;
}
canvas.style.width = Math.round(VW * s) + 'px';
canvas.style.height = Math.round(VH * s) + 'px';
dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
if (dpr < 1) {
dpr = 1;
}
var bw = Math.round(VW * dpr);
var bh = Math.round(VH * dpr);
if (canvas.width !== bw || canvas.height !== bh) {
canvas.width = bw;
canvas.height = bh;
}
}
/* ---------------- 8-7. 입력 ---------------- */
function isTypingTarget(node) {
if (!node || !node.tagName) {
return false;
}
var tag = node.tagName.toUpperCase();
if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
return true;
}
return node.isContentEditable === true;
}
function toVirtual(ev) {
var rect = canvas.getBoundingClientRect();
if (!rect.width || !rect.height) {
return { x: VW * 0.5, y: VH * 0.5 };
}
return {
x: clamp((ev.clientX - rect.left) / rect.width * VW, 0, VW),
y: clamp((ev.clientY - rect.top) / rect.height * VH, 0, VH)
};
}
function inDashButton(p) {
return dist(p.x, p.y, DASH_BTN.x, DASH_BTN.y) < DASH_BTN.r + 12;
}
function onPointerDown(ev) {
if (playing && paused && !gameOver) {
paused = false;
lastTs = 0;
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (!playing || paused || gameOver) {
return;
}
if (ev.pointerType === 'mouse' && ev.button !== 0) {
return;
}
ensureAudio();
var p = toVirtual(ev);
player.tx = p.x;
player.ty = p.y;
if (inDashButton(p)) {
tryDash();
drag.active = false;
return;
}
if (ev.pointerType === 'mouse') {
tryDash();
drag.active = false;
} else {
drag.active = true;
try {
canvas.setPointerCapture(ev.pointerId);
} catch (e) {
/* ignore */
}
}
if (ev.cancelable) {
ev.preventDefault();
}
}
function onPointerMove(ev) {
if (!playing || paused || gameOver) {
return;
}
if (ev.pointerType !== 'mouse' && !drag.active) {
return;
}
var p = toVirtual(ev);
player.tx = p.x;
player.ty = p.y;
}
function onPointerUp() {
drag.active = false;
}
function onKeyDown(ev) {
if (isTypingTarget(document.activeElement)) {
return;
}
var k = ev.key;
if (k === ' ' || k === 'Spacebar' || k === 'Shift' || k === 'z' || k === 'Z' ||
k === 'j' || k === 'J') {
if (playing && !paused && !gameOver) {
ensureAudio();
tryDash();
if (ev.cancelable) {
ev.preventDefault();
}
}
return;
}
if (k === 'Enter' && (!started || gameOver)) {
startGame();
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
keys.left = true;
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (k === 'ArrowRight' || k === 'd' || k === 'D') {
keys.right = true;
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (k === 'ArrowUp' || k === 'w' || k === 'W') {
keys.up = true;
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (k === 'ArrowDown' || k === 's' || k === 'S') {
keys.down = true;
if (ev.cancelable) {
ev.preventDefault();
}
return;
}
if (k === 'Escape' || k === 'p' || k === 'P') {
if (playing && !gameOver) {
paused = !paused;
drag.active = false;
}
if (ev.cancelable) {
ev.preventDefault();
}
}
}
function onKeyUp(ev) {
var k = ev.key;
if (k === 'ArrowLeft' || k === 'a' || k === 'A') {
keys.left = false;
} else if (k === 'ArrowRight' || k === 'd' || k === 'D') {
keys.right = false;
} else if (k === 'ArrowUp' || k === 'w' || k === 'W') {
keys.up = false;
} else if (k === 'ArrowDown' || k === 's' || k === 'S') {
keys.down = false;
}
}
function onVisibility() {
if (document.hidden && playing && !gameOver) {
paused = true;
drag.active = false;
}
}
function onStartClick() {
ensureAudio();
startGame();
}
function onRestartClick() {
ensureAudio();
startGame();
}
/* ---------------- 8-8. 파티클 / 이펙트 ---------------- */
function makeParticle(x, y, vx, vy, life, size, color, kind) {
return {
x: x,
y: y,
vx: vx,
vy: vy,
life: life,
max: life,
size: size,
color: color,
kind: kind || 'spark'
};
}
function sparkBurst(x, y, color, n) {
for (var i = 0; i < n; i++) {
var a = rand(0, TAU);
var sp = rand(40, 320);
particles.push(makeParticle(
x, y,
Math.cos(a) * sp,
Math.sin(a) * sp,
rand(0.25, 0.72),
rand(1.4, 4),
color,
'spark'
));
}
if (particles.length > 560) {
particles.splice(0, particles.length - 560);
}
}
function shockRing(x, y, r0, color, strength) {
var st = strength || 1;
rings.push({
x: x,
y: y,
r: r0,
rMax: r0 + 130 * st,
cur: r0,
life: 0.52,
max: 0.52,
color: color,
w: 3.4
});
}
function addText(x, y, text, color, size, life) {
texts.push({
x: x,
y: y,
text: text,
color: color,
size: size || 15,
life: life || 0.8,
max: life || 0.8,
vy: -48
});
}
function updateFx(dt) {
var i;
for (i = particles.length - 1; i >= 0; i--) {
var p = particles[i];
p.life -= dt;
if (p.life <= 0) {
particles.splice(i, 1);
continue;
}
p.x += p.vx * dt;
p.y += p.vy * dt;
p.vx *= (1 - 2.1 * dt);
p.vy *= (1 - 2.1 * dt);
p.vy += 70 * dt;
}
for (i = rings.length - 1; i >= 0; i--) {
var r = rings[i];
r.life -= dt;
if (r.life <= 0) {
rings.splice(i, 1);
continue;
}
var k = 1 - r.life / r.max;
r.cur = lerp(r.r, r.rMax, easeOutCubic(k));
}
for (i = texts.length - 1; i >= 0; i--) {
var tx = texts[i];
tx.life -= dt;
if (tx.life <= 0) {
texts.splice(i, 1);
continue;
}
tx.y += tx.vy * dt;
tx.vy *= (1 - 1.5 * dt);
}
}
function updateShake(dt) {
if (shake > 0) {
shake *= Math.pow(0.0025, dt);
if (shake < 0.25) {
shake = 0;
}
}
shakeX = (Math.random() * 2 - 1) * shake;
shakeY = (Math.random() * 2 - 1) * shake;
hitFlash = Math.max(0, hitFlash - dt * 2.1);
flashWhite = Math.max(0, flashWhite - dt * 3.4);
}
/* ---------------- 8-9. 점수 / 콤보 ---------------- */
function addScoreRaw(n) {
score += Math.round(n);
}
function scoreGain(base) {
return base * mult * (fever ? 1.8 : 1);
}
function startFever() {
fever = true;
feverTimer = FEVER_TIME;
feverPulse = 0;
comboTimer = COMBO_WINDOW;
shake = Math.max(shake, 15);
flashWhite = 0.55;
sfx('fever');
shockRing(player.x, player.y, 26, '#ff4fd8', 1.0);
shockRing(player.x, player.y, 16, '#38f2ff', 0.8);
for (var i = bullets.length - 1; i >= 0; i--) {
sparkBurst(bullets[i].x, bullets[i].y, bullets[i].color, 3);
bullets.splice(i, 1);
}
for (var j = enemies.length - 1; j >= 0; j--) {
var e = enemies[j];
if (e.alive && dist(e.x, e.y, player.x, player.y) < 230) {
hitEnemy(e, 1, true, false);
}
}
addText(VW * 0.5, VH * 0.40, '🔥 FEVER TIME', '#ffd23f', 32, 1.5);
}
function comboAdd(n) {
combo += n;
comboTimer = COMBO_WINDOW;
mult = 1 + Math.min(combo, 15) * 0.05;
if (!fever && combo >= FEVER_COMBO) {
startFever();
}
if (combo > 0 && combo % 5 === 0) {
sfx('combo');
addText(player.x, player.y - 44, 'COMBO x' + combo, '#8ef4ff', 18, 0.9);
}
}
function updateCombo(dt) {
if (fever) {
feverTimer -= dt;
feverPulse += dt;
comboTimer = COMBO_WINDOW;
if (feverTimer <= 0) {
fever = false;
feverTimer = 0;
combo = 0;
mult = 1;
comboTimer = 0;
flashWhite = 0.42;
addText(VW * 0.5, VH * 0.44, 'FEVER END', '#8ef4ff', 24, 1.0);
}
return;
}
if (comboTimer > 0) {
comboTimer -= dt;
if (comboTimer <= 0) {
comboTimer = 0;
combo = 0;
mult = 1;
}
}
}
/* ---------------- 8-10. 코인 ---------------- */
function dropCoins(x, y, n) {
var count = Math.max(0, Math.round(n));
for (var i = 0; i < count; i++) {
coins.push({
x: x + rand(-12, 12),
y: y + rand(-12, 12),
vx: rand(-70, 70),
vy: rand(-150, -40),
r: 8,
life: 9.5,
ph: rand(0, TAU)
});
}
}
function collectCoin() {
if (runCoins >= MAX_COINS_PER_RUN) {
addScoreRaw(30);
return;
}
runCoins += 1;
try {
if (typeof A.addCoins === 'function') {
A.addCoins(1);
}
} catch (e) {
/* 무시 */
}
sfx('score');
sparkBurst(player.x, player.y, '#ffd23f', 4);
}
function updateCoins(dt) {
for (var i = coins.length - 1; i >= 0; i--) {
var c = coins[i];
if (!c) {
continue;
}
c.life -= dt;
c.ph += dt;
var d = dist(c.x, c.y, player.x, player.y);
var magnet = fever ? 9999 : 98;
if (d < magnet) {
var ang = Math.atan2(player.y - c.y, player.x - c.x);
var pull = fever ? 1150 : 560;
c.vx += Math.cos(ang) * pull * dt;
c.vy += Math.sin(ang) * pull * dt;
}
c.vx *= (1 - 2.6 * dt);
c.vy *= (1 - 2.6 * dt);
c.vy += 42 * dt;
c.x += c.vx * dt;
c.y += c.vy * dt;
if (d < 27) {
coins.splice(i, 1);
collectCoin();
continue;
}
if (c.life <= 0) {
coins.splice(i, 1);
}
}
}
/* ---------------- 8-11. 탄환 ---------------- */
function pushBullet(x, y, ang, speed, color, r) {
bullets.push({
x: x,
y: y,
vx: Math.cos(ang) * speed,
vy: Math.sin(ang) * speed,
r: r || 7,
life: 6,
ph: rand(0, TAU),
color: color || '#ff9ec4'
});
}
function shootAt(from, tx, ty, speed, spread) {
var base = Math.atan2(ty - from.y, tx - from.x);
var n = spread || 1;
for (var i = 0; i < n; i++) {
var off = (i - (n - 1) / 2) * 0.24;
pushBullet(from.x, from.y, base + off, speed, from.color, from.r > 20 ? 9 : 7);
}
}
function updateBullets(dt) {
for (var i = bullets.length - 1; i >= 0; i--) {
var b = bullets[i];
if (!b) {
continue;
}
b.x += b.vx * dt;
b.y += b.vy * dt;
b.life -= dt;
b.ph += dt;
if (b.x < -50 || b.x > VW + 50 || b.y < -70 || b.y > VH + 50 || b.life <= 0) {
bullets.splice(i, 1);
continue;
}
if (player.invuln <= 0 && !gameOver &&
dist(b.x, b.y, player.x, player.y) < b.r + player.r - 4) {
bullets.splice(i, 1);
hurtPlayer(b.x, b.y);
}
}
}
/* ---------------- 8-12. 플레이어 ---------------- */
function tryDash() {
if (!playing || paused || gameOver) {
return;
}
if (player.dashCd > 0) {
return;
}
var dx = player.tx - player.x;
var dy = player.ty - player.y;
var len = hyphen(dx, dy);
if (len < 10) {
dx = player.vx;
dy = player.vy;
len = hyphen(dx, dy);
}
if (len < 1) {
dx = 0;
dy = -1;
len = 1;
}
player.dashDirX = dx / len;
player.dashDirY = dy / len;
player.dashT = 0.2;
player.dashCd = fever ? 0.66 : 1.12;
player.invuln = Math.max(player.invuln, 0.34);
shake = Math.max(shake, 5);
shockRing(player.x, player.y, 10, '#8ef4ff', 0.45);
sparkBurst(player.x, player.y, '#8ef4ff', 7);
sfx('tap');
}
function hurtPlayer(fromX, fromY) {
if (player.invuln > 0 || gameOver) {
return;
}
lives -= 1;
player.invuln = 1.7;
shake = Math.max(shake, 17);
hitFlash = 1;
combo = 0;
mult = 1;
comboTimer = 0;
fever = false;
feverTimer = 0;
sfx('hit');
sparkBurst(player.x, player.y, '#ff5b7a', 20);
shockRing(player.x, player.y, 14, '#ff3b5c', 0.7);
var ang = Math.atan2(player.y - fromY, player.x - fromX);
player.vx = Math.cos(ang) * 460;
player.vy = Math.sin(ang) * 460;
player.tx = clamp(player.x + Math.cos(ang) * 30, 26, VW - 26);
player.ty = clamp(player.y + Math.sin(ang) * 30, 60, VH - 60);
for (var i = bullets.length - 1; i >= 0; i--) {
if (dist(bullets[i].x, bullets[i].y, player.x, player.y) < 130) {
sparkBurst(bullets[i].x, bullets[i].y, bullets[i].color, 2);
bullets.splice(i, 1);
}
}
if (lives <= 0) {
endGame();
}
}
function updatePlayer(dt) {
var kx = 0;
var ky = 0;
if (keys.left) {
kx -= 1;
}
if (keys.right) {
kx += 1;
}
if (keys.up) {
ky -= 1;
}
if (keys.down) {
ky += 1;
}
if (kx !== 0 || ky !== 0) {
var kl = Math.sqrt(kx * kx + ky * ky) || 1;
player.tx += (kx / kl) * 660 * dt;
player.ty += (ky / kl) * 660 * dt;
}
player.tx = clamp(player.tx, 24, VW - 24);
player.ty = clamp(player.ty, 58, VH - 54);
player.dashCd = Math.max(0, player.dashCd - dt);
player.invuln = Math.max(0, player.invuln - dt);
if (player.dashT > 0) {
player.dashT -= dt;
player.vx = player.dashDirX * DASH_SPEED;
player.vy = player.dashDirY * DASH_SPEED;
if (Math.random() < 0.9) {
particles.push(makeParticle(
player.x + rand(-6, 6),
player.y + rand(-6, 6),
0, 0, 0.3, 9, '#8ef4ff', 'ghost'
));
}
} else {
var stiff = 155;
var damp = 25;
var ax = (player.tx - player.x) * stiff - player.vx * damp;
var ay = (player.ty - player.y) * stiff - player.vy * damp;
player.vx += ax * dt;
player.vy += ay * dt;
var vlen = hyphen(player.vx, player.vy);
var vmax = 980;
if (vlen > vmax) {
player.vx = (player.vx / vlen) * vmax;
player.vy = (player.vy / vlen) * vmax;
}
}
player.x += player.vx * dt;
player.y += player.vy * dt;
if (player.x < 20) {
player.x = 20;
player.vx = Math.abs(player.vx) * 0.32;
} else if (player.x > VW - 20) {
player.x = VW - 20;
player.vx = -Math.abs(player.vx) * 0.32;
}
if (player.y < 76) {
player.y = 76;
player.vy = Math.abs(player.vy) * 0.32;
} else if (player.y > VH - 40) {
player.y = VH - 40;
player.vy = -Math.abs(player.vy) * 0.32;
}
var speed = hyphen(player.vx, player.vy);
player.trailTimer += dt;
var interval = speed > 640 ? 0.0062 : 0.0125;
var guard = 0;
while (player.trailTimer >= interval && guard < 14) {
player.trailTimer -= interval;
guard += 1;
player.trail.push({
x: player.x,
y: player.y,
age: 0,
hot: player.dashT > 0 ? 1 : 0
});
}
for (var i = player.trail.length - 1; i >= 0; i--) {
var pt = player.trail[i];
pt.age += dt;
if (pt.age > TRAIL_LIFE) {
player.trail.splice(i, 1);
}
}
if (player.trail.length > 160) {
player.trail.splice(0, player.trail.length - 160);
}
}
/* ---------------- 8-13. 절단 판정 ---------------- */
function cutScan() {
var tr = player.trail;
if (tr.length < 3) {
return;
}
var dashing = player.dashT > 0;
for (var i = 1; i < tr.length; i++) {
var a = tr[i - 1];
var b = tr[i];
if (a.age > TRAIL_CUT_AGE || b.age > TRAIL_CUT_AGE) {
continue;
}
var j;
for (j = 0; j < enemies.length; j++) {
var e = enemies[j];
if (!e.alive || e.cutCd > 0) {
continue;
}
if (segCircleHit(a.x, a.y, b.x, b.y, e.x, e.y, e.r + 5)) {
hitEnemy(e, dashing ? 3 : 1, dashing, true);
}
}
if (boss && !boss.entering && boss.cutCd <= 0) {
if (segCircleHit(a.x, a.y, b.x, b.y, boss.x, boss.y, boss.r + 4)) {
hitBoss(dashing);
}
}
for (var k = bullets.length - 1; k >= 0; k--) {
var bl = bullets[k];
if (segCircleHit(a.x, a.y, b.x, b.y, bl.x, bl.y, bl.r + 4)) {
bullets.splice(k, 1);
addScoreRaw(scoreGain(20));
sparkBurst(bl.x, bl.y, bl.color, 5);
sfx('tap');
}
}
}
}
/* ---------------- 8-14. 적 ---------------- */
function spawnAt(kind, x, y) {
var def = ENEMY_DEFS[kind];
if (!def) {
return;
}
var bonus = Math.floor((wave - 1) / 3);
enemies.push({
kind: kind,
x: x,
y: y,
vx: 0,
vy: 0,
r: def.r,
hp: def.hp + (kind === 'shield' || kind === 'orbiter' ? bonus : 0),
maxHp: def.hp + (kind === 'shield' || kind === 'orbiter' ? bonus : 0),
speed: def.speed * (1 + Math.min(wave, 14) * 0.035),
color: def.color,
score: def.score,
armored: def.armored,
coin: def.coin,
seed: rand(0, TAU),
ph: rand(0, TAU),
fireCd: rand(1.4, 3.0),
cutCd: 0,
sparkCd: 0,
flash: 0,
state: 'aim',
stateT: rand(0.6, 1.4),
alive: true
});
}
function spawnOne() {
var kind = pickKind();
var side = randInt(0, 3);
var x = 0;
var y = 0;
if (side === 0) {
x = rand(46, VW - 46);
y = -46;
} else if (side === 1) {
x = VW + 46;
y = rand(90, VH * 0.62);
} else if (side === 2) {
x = rand(46, VW - 46);
y = VH + 46;
} else {
x = -46;
y = rand(90, VH * 0.62);
}
spawnAt(kind, x, y);
}
function pickKind() {
var r = Math.random();
if (wave >= 3 && r < 0.14) {
return 'shield';
}
if (wave >= 2 && r < 0.40) {
return 'orbiter';
}
if (r < 0.66) {
return 'diver';
}
return 'drone';
}
function spawnInterval() {
var base = 1.42 - wave * 0.085;
if (fever) {
base *= 0.62;
}
return clamp(base, 0.32, 1.6);
}
function hitEnemy(e, dmg, fromDash, doCombo) {
if (!e || !e.alive) {
return;
}
if (e.armored && !fromDash) {
if (e.sparkCd <= 0) {
e.sparkCd = 0.35;
sparkBurst(e.x, e.y, '#c9b8ff', 4);
sfx('tap');
}
return;
}
if (e.cutCd > 0) {
return;
}
e.cutCd = fromDash ? 0.12 : 0.2;
e.hp -= dmg;
e.flash = 0.18;
if (e.hp <= 0) {
killEnemy(e, fromDash);
return;
}
sparkBurst(e.x, e.y, e.color, 6);
sfx('hit');
if (doCombo) {
comboAdd(1);
}
}
function killEnemy(e, byDash) {
if (!e.alive) {
return;
}
e.alive = false;
var gain = scoreGain(e.score) * (byDash ? 1.25 : 1);
addScoreRaw(gain);
comboAdd(1);
shake = Math.max(shake, byDash ? 9 : 5);
sparkBurst(e.x, e.y, e.color, byDash ? 22 : 14);
sparkBurst(e.x, e.y, '#ffffff', 6);
shockRing(e.x, e.y, e.r + 6, e.color, 0.55);
addText(e.x, e.y - 12, '+' + Math.round(gain),
fever ? '#ffd23f' : '#eaf7ff', 15, 0.75);
if (Math.random() < e.coin) {
dropCoins(e.x, e.y, 1);
}
if (fever && Math.random() < 0.45) {
dropCoins(e.x, e.y, 1);
}
sfx('score');
}
function updateEnemies(dt) {
for (var i = enemies.length - 1; i >= 0; i--) {
var e = enemies[i];
if (!e) {
continue;
}
if (!e.alive) {
enemies.splice(i, 1);
continue;
}
e.cutCd = Math.max(0, e.cutCd - dt);
e.sparkCd = Math.max(0, e.sparkCd - dt);
e.flash = Math.max(0, e.flash - dt);
e.ph += dt;
if (e.kind === 'drone') {
var dx = player.x + Math.sin(e.ph * 0.9 + e.seed) * 72 - e.x;
var dy = player.y + Math.cos(e.ph * 0.7 + e.seed) * 52 - e.y;
var dd = hyphen(dx, dy) || 1;
var ease = 1 - Math.pow(0.03, dt);
e.vx = lerp(e.vx, (dx / dd) * e.speed, ease);
e.vy = lerp(e.vy, (dy / dd) * e.speed, ease);
e.fireCd -= dt;
if (e.fireCd <= 0 && dist(e.x, e.y, player.x, player.y) < 430) {
shootAt(e, player.x, player.y, 158, 1);
e.fireCd = rand(2.4, 3.6);
}
} else if (e.kind === 'diver') {
e.stateT -= dt;
if (e.state === 'aim') {
var adx = player.x - e.x;
var ady = player.y - e.y;
var ad = hyphen(adx, ady) || 1;
e.vx = lerp(e.vx, (adx / ad) * e.speed * 0.6, 1 - Math.pow(0.06, dt));
e.vy = lerp(e.vy, (ady / ad) * e.speed * 0.6, 1 - Math.pow(0.06, dt));
if (e.stateT <= 0) {
e.state = 'dive';
e.stateT = 1.05;
var ldx = player.x - e.x;
var ldy = player.y - e.y;
var ld = hyphen(ldx, ldy) || 1;
e.vx = (ldx / ld) * 520;
e.vy = (ldy / ld) * 520;
sparkBurst(e.x, e.y, e.color, 4);
}
} else {
if (Math.random() < 0.45) {
particles.push(makeParticle(e.x, e.y, 0, 0, 0.28, 5, e.color, 'ghost'));
}
if (e.stateT <= 0) {
e.state = 'aim';
e.stateT = rand(0.7, 1.3);
}
}
} else if (e.kind === 'orbiter') {
var want = 148 + Math.sin(e.ph * 0.6 + e.seed) * 42;
var ang = Math.atan2(e.y - player.y, e.x - player.x) +
dt * 1.55 * (e.seed > Math.PI ? 1 : -1);
var gx = player.x + Math.cos(ang) * want;
var gy = player.y + Math.sin(ang) * want;
e.vx = lerp(e.vx, (gx - e.x) * 2.6, 1 - Math.pow(0.05, dt));
e.vy = lerp(e.vy, (gy - e.y) * 2.6, 1 - Math.pow(0.05, dt));
e.fireCd -= dt;
if (e.fireCd <= 0) {
shootAt(e, player.x, player.y, 176, 3);
e.fireCd = rand(2.2, 3.2);
}
} else if (e.kind === 'shield') {
var sdx = player.x - e.x;
var sdy = player.y - e.y;
var sd = hyphen(sdx, sdy) || 1;
e.vx = lerp(e.vx, (sdx / sd) * e.speed, 1 - Math.pow(0.2, dt));
e.vy = lerp(e.vy, (sdy / sd) * e.speed, 1 - Math.pow(0.2, dt));
}
e.x += e.vx * dt;
e.y += e.vy * dt;
if (e.x < -90 || e.x > VW + 90 || e.y < -140 || e.y > VH + 140) {
if (e.ph > 1.2) {
enemies.splice(i, 1);
continue;
}
}
var pd = dist(e.x, e.y, player.x, player.y);
if (pd < e.r + player.r - 2 && !gameOver) {
if (player.dashT > 0) {
hitEnemy(e, 3, true, true);
} else {
hurtPlayer(e.x, e.y);
}
}
}
}
/* ---------------- 8-15. 보스 ---------------- */
function spawnBoss() {
var hp = 54 + wave * 9;
boss = {
x: VW * 0.5,
y: -120,
r: 50,
hp: hp,
maxHp: hp,
ph: 0,
flash: 0,
cutCd: 0,
fireCd: 2.2,
minionCd: 2.6,
entering: true,
angry: false,
color: '#ff3b5c'
};
bannerText = 'BOSS · 네온 드래곤 카이트';
waveBanner = 2.0;
shake = Math.max(shake, 10);
sfx('fever');
}
function hitBoss(fromDash) {
if (!boss || boss.entering || boss.cutCd > 0) {
return;
}
boss.cutCd = fromDash ? 0.15 : 0.27;
boss.hp -= fromDash ? 4.5 : 1.2;
boss.flash = 0.2;
comboAdd(1);
addScoreRaw(scoreGain(30));
sparkBurst(boss.x + rand(-28, 28), boss.y + rand(-28, 28), '#ff8ea3', 5);
sfx('hit');
if (boss.hp <= 0) {
killBoss();
}
}
function killBoss() {
if (!boss) {
return;
}
var bx = boss.x;
var by = boss.y;
boss = null;
shake = Math.max(shake, 22);
flashWhite = 0.9;
addScoreRaw(scoreGain(4000));
dropCoins(bx, by, 8);
sparkBurst(bx, by, '#ffd23f', 46);
sparkBurst(bx, by, '#ff3b5c', 34);
sparkBurst(bx, by, '#38f2ff', 24);
shockRing(bx, by, 40, '#ff3b5c', 1.2);
shockRing(bx, by, 24, '#ffd23f', 1.0);
shockRing(bx, by, 14, '#38f2ff', 0.8);
comboAdd(4);
addText(bx, by - 24, 'BOSS DOWN', '#ffd23f', 30, 1.6);
sfx('fever');
advanceWave();
}
function updateBoss(dt) {
if (!boss) {
return;
}
boss.ph += dt;
boss.flash = Math.max(0, boss.flash - dt);
boss.cutCd = Math.max(0, boss.cutCd - dt);
if (boss.entering) {
boss.y = lerp(boss.y, 208, 1 - Math.pow(0.05, dt));
if (boss.y > 194) {
boss.entering = false;
}
return;
}
if (!boss.angry && boss.hp < boss.maxHp * 0.45) {
boss.angry = true;
bannerText = '보스 격노!';
waveBanner = 1.2;
flashWhite = 0.6;
sfx('fever');
}
var sp = boss.angry ? 1.85 : 1.0;
var tx = VW * 0.5 + Math.sin(boss.ph * 0.55 * sp) * 148;
var ty = 200 + Math.cos(boss.ph * 0.8 * sp) * 54;
boss.x = lerp(boss.x, tx, 1 - Math.pow(0.09, dt));
boss.y = lerp(boss.y, ty, 1 - Math.pow(0.09, dt));
boss.fireCd -= dt;
if (boss.fireCd <= 0) {
boss.fireCd = boss.angry ? 1.55 : 2.45;
var n = boss.angry ? 12 : 9;
var start = boss.ph * 0.6;
for (var i = 0; i < n; i++) {
pushBullet(boss.x, boss.y, start + (i / n) * TAU, 168, '#ff9ec4', 8);
}
shockRing(boss.x, boss.y, 18, '#ff3b5c', 0.6);
sfx('combo');
}
boss.minionCd -= dt;
if (boss.minionCd <= 0) {
boss.minionCd = boss.angry ? 2.4 : 3.2;
spawnAt('drone', boss.x + rand(-46, 46), boss.y + 42);
}
if (dist(boss.x, boss.y, player.x, player.y) < boss.r + player.r - 6 && !gameOver) {
if (player.dashT > 0) {
hitBoss(true);
} else {
hurtPlayer(boss.x, boss.y);
}
}
}
/* ---------------- 8-16. 웨이브 ---------------- */
function advanceWave() {
wave += 1;
waveT = 0;
waveBanner = 2.1;
pendingBoss = (wave % 5 === 0);
bannerText = pendingBoss ? ('WAVE ' + wave + ' · BOSS') : ('WAVE ' + wave);
if (!pendingBoss && wave % 3 === 0 && lives < START_LIVES) {
lives += 1;
addText(VW * 0.5, VH * 0.34, '❤ +1', '#ff8ea3', 22, 1.2);
}
sfx('combo');
}
function updateWave(dt) {
if (waveBanner > 0) {
waveBanner -= dt;
if (waveBanner <= 0 && pendingBoss && !boss) {
pendingBoss = false;
spawnBoss();
}
return;
}
if (!boss) {
waveT += dt;
spawnTimer -= dt;
if (spawnTimer <= 0) {
spawnOne();
spawnTimer = spawnInterval();
}
if (waveT >= WAVE_TIME) {
advanceWave();
}
} else {
spawnTimer -= dt;
if (spawnTimer <= 0) {
spawnOne();
spawnTimer = spawnInterval() * 1.9;
}
}
}
/* ---------------- 8-17. 폭풍 위기 이벤트 ---------------- */
function strikeBolt(b) {
flashWhite = Math.max(flashWhite, 0.7);
shake = Math.max(shake, 11);
shockRing(b.x, b.y, 10, '#bfeaff', 1.1);
sparkBurst(b.x, b.y, '#dff6ff', 18);
sfx('hit');
if (player.invuln <= 0 && dist(b.x, b.y, player.x, player.y) < b.r) {
hurtPlayer(b.x, b.y);
}
for (var j = enemies.length - 1; j >= 0; j--) {
var e = enemies[j];
if (e.alive && dist(e.x, e.y, b.x, b.y) < b.r) {
hitEnemy(e, 3, true, false);
}
}
if (boss && !boss.entering && dist(boss.x, boss.y, b.x, b.y) < b.r + 30) {
boss.hp -= 4;
boss.flash = 0.22;
if (boss.hp <= 0) {
killBoss();
}
}
}
function updateStorm(dt) {
if (!storm.active) {
if (wave >= 3 && !boss && waveBanner <= 0 && !gameOver) {
storm.next -= dt;
if (storm.next <= 0) {
storm.active = true;
storm.t = 6.4;
storm.nextBolt = 0.55;
bannerText = '⚡ 폭풍 접근';
waveBanner = 1.3;
}
}
} else {
storm.t -= dt;
storm.nextBolt -= dt;
if (storm.nextBolt <= 0) {
storm.nextBolt = rand(0.85, 1.45);
storm.bolts.push({
x: rand(54, VW - 54),
y: rand(150, VH - 110),
life: 0.95,
r: 62,
struck: false,
seed: rand(0, TAU)
});
}
if (storm.t <= 0) {
storm.active = false;
storm.next = rand(16, 26);
}
}
for (var i = storm.bolts.length - 1; i >= 0; i--) {
var b = storm.bolts[i];
b.life -= dt;
if (!b.struck && b.life <= 0.42) {
b.struck = true;
strikeBolt(b);
}
if (b.life <= 0) {
storm.bolts.splice(i, 1);
}
}
}
/* ---------------- 8-18. 진행 / 종료 ---------------- */
function resetRun() {
score = 0;
combo = 0;
mult = 1;
comboTimer = 0;
fever = false;
feverTimer = 0;
feverPulse = 0;
lives = START_LIVES;
runCoins = 0;
wave = 1;
waveT = 0;
waveBanner = 1.4;
bannerText = 'WAVE 1';
pendingBoss = false;
spawnTimer = 1.0;
shake = 0;
shakeX = 0;
shakeY = 0;
hitFlash = 0;
flashWhite = 0;
boss = null;
gameOver = false;
paused = false;
enemies.length = 0;
bullets.length = 0;
coins.length = 0;
particles.length = 0;
rings.length = 0;
texts.length = 0;
player.x = VW * 0.5;
player.y = VH * 0.68;
player.tx = player.x;
player.ty = player.y;
player.vx = 0;
player.vy = 0;
player.r = 17;
player.trail.length = 0;
player.trailTimer = 0;
player.dashT = 0;
player.dashCd = 0;
player.invuln = 1.0;
storm.active = false;
storm.t = 0;
storm.next = 15;
storm.nextBolt = 0;
storm.bolts.length = 0;
}
function startGame() {
ensureAudio();
resetRun();
started = true;
playing = true;
startVeil.hidden = true;
overVeil.hidden = true;
try {
if (typeof A.addPlay === 'function') {
A.addPlay();
}
} catch (e) {
/* 무시 */
}
sfx('tap');
}
function endGame() {
gameOver = true;
playing = false;
paused = false;
drag.active = false;
if (score > best) {
best = score;
try {
if (typeof A.setBest === 'function') {
A.setBest(score);
}
} catch (e) {
/* 무시 */
}
}
sfx('over');
overScore.textContent = String(score);
overBest.textContent = String(best);
overWave.textContent = String(wave);
overCoin.textContent = runCoins + ' / ' + MAX_COINS_PER_RUN;
overMsg.textContent = score >= best && score > 0
? '최고 기록 갱신! 하늘을 다시 갈라볼까요?'
: '다시 한 번, 더 길게 이어보세요.';
overVeil.hidden = false;
flashWhite = 0.5;
}
/* ---------------- 8-19. 업데이트 루트 ---------------- */
function update(dt) {
animT += dt;
if (paused) {
return;
}
if (!started) {
updateFx(dt);
updateShake(dt);
return;
}
if (gameOver) {
updateFx(dt);
updateShake(dt);
return;
}
updatePlayer(dt);
updateWave(dt);
updateEnemies(dt);
updateBoss(dt);
updateBullets(dt);
updateCoins(dt);
updateStorm(dt);
cutScan();
updateCombo(dt);
updateFx(dt);
updateShake(dt);
}
/* ---------------- 8-20. 그리기 : 원경 ---------------- */
function drawStormLayer() {
var i;
var s;
if (storm.active) {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (i = 0; i < 64; i++) {
var rx = ((i * 97 + animT * 460 * (0.7 + (i % 5) * 0.09)) % (VW + 80)) - 40;
var ry = ((i * 173 + animT * 820) % (VH + 90)) - 45;
ctx.strokeStyle = rgba('#9fe6ff', 0.12 + (i % 3) * 0.05);
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(rx, ry);
ctx.lineTo(rx - 4, ry + 17);
ctx.stroke();
}
ctx.restore();
}
for (i = 0; i < storm.bolts.length; i++) {
var b = storm.bolts[i];
if (b.struck) {
continue;
}
var k = 1 - b.life / 0.95;
ctx.save();
ctx.strokeStyle = rgba('#bfeaff', 0.22 + k * 0.55);
ctx.lineWidth = 2;
ctx.beginPath();
ctx.arc(b.x, b.y, b.r, 0, TAU);
ctx.stroke();
ctx.fillStyle = rgba('#9fe6ff', 0.05 + k * 0.16);
ctx.beginPath();
ctx.arc(b.x, b.y, b.r * (0.35 + k * 0.65), 0, TAU);
ctx.fill();
ctx.restore();
}
for (i = 0; i < storm.bolts.length; i++) {
var bolt = storm.bolts[i];
if (!bolt.struck) {
continue;
}
var a = clamp(bolt.life / 0.42, 0, 1);
ctx.save();
ctx.shadowColor = '#9fe6ff';
ctx.shadowBlur = 20;
ctx.strokeStyle = rgba('#e8fbff', 0.9 * a);
ctx.lineWidth = 3;
ctx.beginPath();
ctx.moveTo(bolt.x, -20);
for (s = 1; s <= 7; s++) {
var yy = bolt.y * (s / 7);
var xx = bolt.x + Math.sin(bolt.seed + s * 2.3) * 16 * a;
ctx.lineTo(xx, yy);
}
ctx.stroke();
ctx.strokeStyle = rgba('#bfeaff', 0.5 * a);
ctx.lineWidth = 8;
ctx.stroke();
ctx.restore();
}
}
function drawRings() {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (var i = 0; i < rings.length; i++) {
var r = rings[i];
var k = 1 - r.life / r.max;
ctx.strokeStyle = rgba(r.color, (1 - k) * 0.72);
ctx.lineWidth = Math.max(0.6, r.w * (1 - k));
ctx.beginPath();
ctx.arc(r.x, r.y, r.cur, 0, TAU);
ctx.stroke();
}
ctx.restore();
}
/* ---------------- 8-21. 그리기 : 오브젝트 ---------------- */
function drawCoins() {
for (var i = 0; i < coins.length; i++) {
var c = coins[i];
var bob = Math.sin(c.ph * 5) * 1.6;
var blink = c.life < 1.6 && Math.floor(c.life * 12) % 2 === 0;
if (blink) {
continue;
}
ctx.save();
ctx.translate(c.x, c.y + bob);
ctx.shadowColor = '#ffd23f';
ctx.shadowBlur = 14;
ctx.strokeStyle = '#ffe98a';
ctx.lineWidth = 2.2;
ctx.beginPath();
ctx.arc(0, 0, c.r, 0, TAU);
ctx.stroke();
ctx.fillStyle = rgba('#ffd23f', 0.32);
ctx.beginPath();
ctx.arc(0, 0, c.r - 2, 0, TAU);
ctx.fill();
ctx.fillStyle = rgba('#fff6c2', 0.9);
ctx.beginPath();
ctx.arc(Math.cos(c.ph * 3) * 2, -1, 2.2, 0, TAU);
ctx.fill();
ctx.restore();
}
}
function drawBullets() {
var i;
ctx.save();
ctx.lineCap = 'round';
for (i = 0; i < bullets.length; i++) {
var b = bullets[i];
var sp = hyphen(b.vx, b.vy) || 1;
var tx = b.x - (b.vx / sp) * 15;
var ty = b.y - (b.vy / sp) * 15;
var grad = ctx.createLinearGradient(tx, ty, b.x, b.y);
grad.addColorStop(0, rgba(b.color, 0));
grad.addColorStop(1, rgba(b.color, 0.7));
ctx.strokeStyle = grad;
ctx.lineWidth = b.r * 0.95;
ctx.beginPath();
ctx.moveTo(tx, ty);
ctx.lineTo(b.x, b.y);
ctx.stroke();
}
ctx.globalCompositeOperation = 'lighter';
for (i = 0; i < bullets.length; i++) {
var bb = bullets[i];
ctx.fillStyle = rgba(bb.color, 0.16);
ctx.beginPath();
ctx.arc(bb.x, bb.y, bb.r * 1.9 + Math.sin(bb.ph * 6) * 2, 0, TAU);
ctx.fill();
ctx.fillStyle = rgba(bb.color, 0.95);
ctx.beginPath();
ctx.arc(bb.x, bb.y, bb.r * 0.55, 0, TAU);
ctx.fill();
}
ctx.restore();
}
function drawEnemies() {
for (var i = 0; i < enemies.length; i++) {
var e = enemies[i];
var ang = Math.atan2(e.vy, e.vx);
var flash = e.flash > 0;
var col = flash ? '#ffffff' : e.color;
if (e.kind === 'shield') {
ctx.save();
ctx.translate(e.x, e.y);
ctx.rotate(e.ph * 0.7);
ctx.shadowColor = col;
ctx.shadowBlur = 18;
ctx.strokeStyle = rgba(col, 0.95);
ctx.lineWidth = 2.2;
ctx.beginPath();
for (var s = 0; s < 6; s++) {
var a2 = (s / 6) * TAU;
var hx = Math.cos(a2) * e.r;
var hy = Math.sin(a2) * e.r;
if (s === 0) {
ctx.moveTo(hx, hy);
} else {
ctx.lineTo(hx, hy);
}
}
ctx.closePath();
ctx.fillStyle = rgba(col, flash ? 0.4 : 0.14);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.arc(0, 0, e.r * 0.42, 0, TAU);
ctx.strokeStyle = rgba(col, 0.8);
ctx.lineWidth = 1.6;
ctx.stroke();
ctx.restore();
} else if (e.kind === 'orbiter') {
ctx.save();
ctx.strokeStyle = rgba(col, 0.32);
ctx.lineWidth = 1.2;
ctx.beginPath();
ctx.arc(e.x, e.y, e.r * 1.75, 0, TAU);
ctx.stroke();
ctx.restore();
drawKiteShape(ctx, e.x, e.y, e.r, ang + Math.PI * 0.5, col, 15, 1);
var oa = e.ph * 2.2;
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rgba(col, 0.9);
ctx.beginPath();
ctx.arc(e.x + Math.cos(oa) * e.r * 1.75, e.y + Math.sin(oa) * e.r * 1.75, 3, 0, TAU);
ctx.fill();
ctx.restore();
} else if (e.kind === 'diver') {
ctx.save();
ctx.translate(e.x, e.y);
ctx.rotate(ang);
ctx.shadowColor = col;
ctx.shadowBlur = 16;
ctx.fillStyle = rgba(col, flash ? 0.7 : 0.24);
ctx.strokeStyle = rgba(col, 0.95);
ctx.lineWidth = 2;
ctx.beginPath();
ctx.moveTo(e.r * 1.35, 0);
ctx.lineTo(-e.r * 0.55, e.r * 0.72);
ctx.lineTo(-e.r * 0.15, 0);
ctx.lineTo(-e.r * 0.55, -e.r * 0.72);
ctx.closePath();
ctx.fill();
ctx.stroke();
if (e.state === 'dive') {
ctx.strokeStyle = rgba('#ffffff', 0.35);
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(-e.r * 1.2, 0);
ctx.lineTo(-e.r * 3.2, 0);
ctx.stroke();
}
ctx.restore();
} else {
drawKiteShape(ctx, e.x, e.y, e.r, ang + Math.PI * 0.5, col, 15, 1);
ctx.save();
ctx.strokeStyle = rgba(col, 0.3);
ctx.lineWidth = 1.1;
ctx.beginPath();
ctx.moveTo(e.x, e.y + e.r);
ctx.quadraticCurveTo(
e.x + Math.sin(e.ph * 3 + e.seed) * 14,
e.y + e.r * 2.4,
e.x + Math.sin(e.ph * 2 + e.seed) * 6,
e.y + e.r * 3.6
);
ctx.stroke();
ctx.restore();
}
if (e.maxHp > 1) {
var pips = Math.max(0, e.hp);
for (var p = 0; p < e.maxHp; p++) {
ctx.fillStyle = p < pips ? rgba(e.color, 0.9) : 'rgba(255,255,255,0.16)';
ctx.beginPath();
ctx.arc(e.x - (e.maxHp - 1) * 3.4 + p * 6.8, e.y - e.r - 10, 2.1, 0, TAU);
ctx.fill();
}
}
}
}
function drawBoss() {
if (!boss) {
return;
}
var b = boss;
var col = b.flash > 0 ? '#ffffff' : b.color;
ctx.save();
ctx.translate(b.x, b.y);
ctx.rotate(Math.sin(b.ph * 0.9) * 0.12);
ctx.save();
ctx.strokeStyle = rgba(col, 0.8);
ctx.lineWidth = 2.4;
ctx.shadowColor = col;
ctx.shadowBlur = 20;
for (var side = -1; side <= 1; side += 2) {
ctx.beginPath();
ctx.moveTo(0, 0);
ctx.quadraticCurveTo(
side * 62, -28 + Math.sin(b.ph * 3) * 12,
side * 98, 6
);
ctx.quadraticCurveTo(side * 62, 22, 0, 14);
ctx.stroke();
}
ctx.restore();
drawKiteShape(ctx, 0, 0, b.r, 0, col, 26, 1);
ctx.save();
ctx.globalCompositeOperation = 'lighter';
var pulse = 0.6 + 0.4 * Math.abs(Math.sin(b.ph * 4));
ctx.fillStyle = rgba('#ffd23f', 0.22 * pulse);
ctx.beginPath();
ctx.arc(0, -4, b.r * 0.55, 0, TAU);
ctx.fill();
ctx.fillStyle = rgba('#ffe98a', 0.9);
ctx.beginPath();
ctx.arc(-10, -14, 3.2, 0, TAU);
ctx.fill();
ctx.beginPath();
ctx.arc(10, -14, 3.2, 0, TAU);
ctx.fill();
ctx.restore();
ctx.restore();
}
function drawTrail() {
var tr = player.trail;
if (tr.length < 2) {
return;
}
var hot = player.dashT > 0;
var col = hot ? '#ff9ef0' : (fever ? '#ffd23f' : '#8ef4ff');
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.lineCap = 'round';
for (var pass = 0; pass < 2; pass++) {
for (var i = 1; i < tr.length; i++) {
var p0 = tr[i - 1];
var p1 = tr[i];
var f = i / tr.length;
var ageK = clamp(1 - p1.age / TRAIL_LIFE, 0, 1);
if (ageK <= 0.02) {
continue;
}
var w = pass === 0 ? (17 * f * ageK + 2) : (5.2 * f * ageK + 0.8);
var al = pass === 0 ? 0.15 * ageK : 0.72 * ageK * f;
ctx.strokeStyle = rgba(col, al);
ctx.lineWidth = w;
ctx.beginPath();
ctx.moveTo(p0.x, p0.y);
ctx.lineTo(p1.x, p1.y);
ctx.stroke();
}
}
ctx.restore();
}
function drawPlayer() {
var speed = hyphen(player.vx, player.vy);
var blink = player.invuln > 0 && Math.floor(animT * 18) % 2 === 0;
var ang = speed > 12 ? Math.atan2(player.vy, player.vx) : -Math.PI * 0.5;
ctx.save();
var aura = ctx.createRadialGradient(
player.x, player.y, 2,
player.x, player.y, 46
);
aura.addColorStop(0, rgba('#bff7ff', 0.42));
aura.addColorStop(0.5, rgba('#38f2ff', 0.14));
aura.addColorStop(1, rgba('#38f2ff', 0));
ctx.fillStyle = aura;
ctx.beginPath();
ctx.arc(player.x, player.y, 46, 0, TAU);
ctx.fill();
ctx.restore();
if (!blink) {
drawKiteShape(
ctx,
player.x,
player.y,
player.r,
ang + Math.PI * 0.5,
player.dashT > 0 ? '#ffffff' : '#38f2ff',
22,
1
);
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.fillStyle = rgba('#eafcff', 0.9);
ctx.beginPath();
ctx.arc(player.x, player.y - 2, 2.6, 0, TAU);
ctx.fill();
/* 플레이어 식별용 링 */
ctx.strokeStyle = rgba('#ffffff', 0.34);
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.arc(player.x, player.y, player.r * 1.95, 0, TAU);
ctx.stroke();
ctx.strokeStyle = rgba('#ff4fd8', 0.55);
ctx.lineWidth = 2.4;
ctx.beginPath();
ctx.arc(player.x, player.y, player.r * 1.35, animT * 2.2, animT * 2.2 + Math.PI * 1.3);
ctx.stroke();
ctx.restore();
}
}
function drawParticles() {
ctx.save();
ctx.globalCompositeOperation = 'lighter';
for (var i = 0; i < particles.length; i++) {
var p = particles[i];
var k = clamp(p.life / p.max, 0, 1);
if (p.kind === 'ghost') {
ctx.strokeStyle = rgba(p.color, 0.2 * k);
ctx.lineWidth = Math.max(0.6, p.size * 0.28 * k);
ctx.beginPath();
ctx.arc(p.x, p.y, p.size * (1.25 - k * 0.45), 0, TAU);
ctx.stroke();
continue;
}
ctx.strokeStyle = rgba(p.color, 0.42 * k);
ctx.lineWidth = 1;
ctx.beginPath();
ctx.moveTo(p.x, p.y);
ctx.lineTo(p.x - p.vx * 0.022, p.y - p.vy * 0.022);
ctx.stroke();
ctx.fillStyle = rgba(p.color, 0.88 * k);
ctx.beginPath();
ctx.arc(p.x, p.y, p.size * (0.35 + k * 0.65), 0, TAU);
ctx.fill();
}
ctx.restore();
}
function drawTexts() {
for (var i = 0; i < texts.length; i++) {
var t2 = texts[i];
var k = clamp(t2.life / t2.max, 0, 1);
var pop = 1 + (1 - k) * 0.22;
ctx.save();
ctx.globalAlpha = k;
ctx.font = '800 ' + Math.round(t2.size * pop) + 'px system-ui,sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.shadowColor = t2.color;
ctx.shadowBlur = 12;
ctx.fillStyle = t2.color;
ctx.fillText(t2.text, t2.x, t2.y);
ctx.restore();
}
}
function drawWorld() {
ctx.fillStyle = '#05030d';
ctx.fillRect(-50, -50, VW + 100, VH + 100);
var px = (player.x - VW * 0.5) * -0.55;
var feverMix = fever ? 0.52 + 0.14 * Math.sin(feverPulse * 3) : 0;
drawSkyLayers(ctx, animT, feverMix, px);
drawStormLayer();
drawRings();
drawCoins();
drawBullets();
drawEnemies();
drawBoss();
drawTrail();
drawPlayer();
drawParticles();
drawTexts();
}
/* ---------------- 8-22. 그리기 : HUD ---------------- */
function drawDashButton() {
var btn = DASH_BTN;
var ready = player.dashCd <= 0;
var denom = fever ? 0.66 : 1.12;
ctx.save();
ctx.translate(btn.x, btn.y);
ctx.fillStyle = ready ? rgba('#38f2ff', 0.15) : rgba('#38f2ff', 0.04);
ctx.beginPath();
ctx.arc(0, 0, btn.r, 0, TAU);
ctx.fill();
ctx.strokeStyle = ready ? rgba('#8ef4ff', 0.85) : rgba('#8ef4ff', 0.22);
ctx.lineWidth = 2;
ctx.beginPath();
ctx.arc(0, 0, btn.r, 0, TAU);
ctx.stroke();
if (!ready) {
var k = clamp(1 - player.dashCd / denom, 0, 1);
ctx.strokeStyle = rgba('#ffd23f', 0.9);
ctx.lineWidth = 3.4;
ctx.beginPath();
ctx.arc(0, 0, btn.r - 2, -Math.PI * 0.5, -Math.PI * 0.5 + TAU * k);
ctx.stroke();
}
ctx.fillStyle = ready ? '#eaf7ff' : rgba('#eaf7ff', 0.38);
ctx.font = '800 13px system-ui,sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.fillText('DASH', 0, 0);
ctx.restore();
}
function drawBossBar() {
if (!boss || boss.entering) {
return;
}
var bw = VW - 120;
var bx = 60;
var by = 140;
var k = clamp(boss.hp / boss.maxHp, 0, 1);
ctx.fillStyle = 'rgba(255,255,255,0.10)';
roundRect(ctx, bx, by, bw, 9, 4.5);
ctx.fill();
if (k > 0.004) {
var grad = ctx.createLinearGradient(bx, 0, bx + bw, 0);
grad.addColorStop(0, '#ff3b5c');
grad.addColorStop(1, '#ffd23f');
ctx.fillStyle = grad;
roundRect(ctx, bx, by, Math.max(3, bw * k), 9, 4.5);
ctx.fill();
}
ctx.font = '700 10px system-ui,sans-serif';
ctx.textAlign = 'center';
ctx.textBaseline = 'alphabetic';
ctx.fillStyle = rgba('#ffd9e2', 0.9);
ctx.fillText('BOSS · 네온 드래곤 카이트', VW * 0.5, by - 6);
}
function drawBanner() {
if (waveBanner <= 0 || !bannerText) {
return;
}
var alpha = Math.min(1, waveBanner * 1.6);
var grow = 1 + Math.max(0, waveBanner - 1.9) * 0.12;
ctx.save();
ctx.globalAlpha = clamp(alpha, 0, 1);
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.font = '900 ' + Math.round(30 * grow) + 'px system-ui,sans-serif';
ctx.fillStyle = '#eaf7ff';
ctx.shadowColor = '#38f2ff';
ctx.shadowBlur = 22;
ctx.fillText(bannerText, VW * 0.5, VH * 0.30);
ctx.restore();
}
function drawHud() {
if (!started) {
return;
}
ctx.save();
ctx.textBaseline = 'alphabetic';
ctx.textAlign = 'left';
ctx.font = '600 10px system-ui,sans-serif';
ctx.fillStyle = rgba('#8ee9ff', 0.82);
ctx.fillText('SCORE', 18, 26);
ctx.font = '800 28px ui-monospace,Menlo,monospace';
ctx.fillStyle = '#eaf7ff';
ctx.shadowColor = rgba('#38f2ff', 0.75);
ctx.shadowBlur = 12;
ctx.fillText(String(score), 18, 54);
ctx.shadowBlur = 0;
ctx.textAlign = 'right';
ctx.font = '600 10px system-ui,sans-serif';
ctx.fillStyle = rgba('#ffb3e3', 0.82);
ctx.fillText('BEST', VW - 18, 26);
ctx.font = '700 15px ui-monospace,Menlo,monospace';
ctx.fillStyle = rgba('#ffd9f2', 0.92);
ctx.fillText(String(best), VW - 18, 46);
for (var i = 0; i < START_LIVES; i++) {
var hx = 24 + i * 22;
var hy = 76;
var on = i < lives;
ctx.save();
ctx.translate(hx, hy);
ctx.rotate(Math.PI * 0.25);
ctx.fillStyle = on ? rgba('#ff3b5c', 0.45) : 'rgba(255,255,255,0.05)';
ctx.strokeStyle = on ? '#ff6b8a' : 'rgba(255,255,255,0.18)';
ctx.lineWidth = 1.8;
ctx.beginPath();
ctx.rect(-5, -5, 10, 10);
ctx.fill();
ctx.stroke();
ctx.restore();
}
ctx.save();
ctx.strokeStyle = '#ffe98a';
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.arc(27, 100, 6, 0, TAU);
ctx.stroke();
ctx.fillStyle = rgba('#ffd23f', 0.4);
ctx.beginPath();
ctx.arc(27, 100, 4.2, 0, TAU);
ctx.fill();
ctx.restore();
ctx.textAlign = 'left';
ctx.font = '700 13px ui-monospace,Menlo,monospace';
ctx.fillStyle = '#ffd23f';
ctx.fillText(runCoins + '/' + MAX_COINS_PER_RUN, 40, 105);
ctx.textAlign = 'center';
ctx.font = '700 11px system-ui,sans-serif';
ctx.fillStyle = rgba('#8ee9ff', 0.9);
ctx.fillText('WAVE ' + wave, VW * 0.5, 27);
if (combo > 0) {
var ck = clamp(comboTimer / COMBO_WINDOW, 0, 1);
var sizeBoost = fever ? 1 + Math.sin(feverPulse * 8) * 0.08 : 1;
ctx.save();
ctx.textAlign = 'center';
ctx.font = '900 ' + Math.round(34 * sizeBoost) + 'px system-ui,sans-serif';
ctx.fillStyle = fever ? '#ffd23f' : '#8ef4ff';
ctx.shadowColor = fever ? '#ff4fd8' : '#38f2ff';
ctx.shadowBlur = 18;
ctx.fillText('x' + combo, VW * 0.5, 68);
ctx.shadowBlur = 0;
ctx.font = '700 10px system-ui,sans-serif';
ctx.fillStyle = rgba('#eaf7ff', 0.8);
ctx.fillText('MULTI ' + mult.toFixed(2), VW * 0.5, 86);
ctx.restore();
ctx.fillStyle = rgba('#38f2ff', 0.16);
ctx.fillRect(VW * 0.5 - 60, 94, 120, 3);
ctx.fillStyle = fever ? rgba('#ffd23f', 0.85) : rgba('#38f2ff', 0.75);
ctx.fillRect(VW * 0.5 - 60, 94, 120 * ck, 3);
}
if (fever) {
var fk = clamp(feverTimer / FEVER_TIME, 0, 1);
ctx.fillStyle = rgba('#ff4fd8', 0.18);
ctx.fillRect(VW * 0.5 - 70, 104, 140, 4);
var fg = ctx.createLinearGradient(VW * 0.5 - 70, 0, VW * 0.5 + 70, 0);
fg.addColorStop(0, '#ff4fd8');
fg.addColorStop(1, '#ffd23f');
ctx.fillStyle = fg;
ctx.fillRect(VW * 0.5 - 70, 104, 140 * fk, 4);
ctx.textAlign = 'center';
ctx.font = '800 10px system-ui,sans-serif';
ctx.fillStyle = '#ffd23f';
ctx.fillText('FEVER TIME', VW * 0.5, 120);
}
drawBossBar();
drawBanner();
drawDashButton();
ctx.restore();
}
function drawFeverBorder() {
if (!fever) {
return;
}
var pulse = 0.5 + 0.5 * Math.abs(Math.sin(feverPulse * 4.6));
ctx.save();
ctx.globalCompositeOperation = 'lighter';
ctx.strokeStyle = rgba('#ff4fd8', 0.32 + pulse * 0.38);
ctx.lineWidth = 10;
ctx.shadowColor = '#ff4fd8';
ctx.shadowBlur = 26;
roundRect(ctx, 5, 5, VW - 10, VH - 10, 18);
ctx.stroke();
ctx.strokeStyle = rgba('#38f2ff', 0.18 + pulse * 0.28);
ctx.lineWidth = 3;
ctx.shadowColor = '#38f2ff';
roundRect(ctx, 12, 12, VW - 24, VH - 24, 14);
ctx.stroke();
ctx.restore();
}
function drawOverlays() {
if (hitFlash > 0.001) {
var g = ctx.createRadialGradient(VW * 0.5, VH * 0.5, VH * 0.22, VW * 0.5, VH * 0.5, VH * 0.78);
g.addColorStop(0, 'rgba(255,45,85,0)');
g.addColorStop(1, rgba('#ff2d55', 0.52 * hitFlash));
ctx.fillStyle = g;
ctx.fillRect(0, 0, VW, VH);
}
if (flashWhite > 0.001) {
ctx.fillStyle = rgba('#ffffff', flashWhite * 0.5);
ctx.fillRect(0, 0, VW, VH);
}
var vg = ctx.createRadialGradient(VW * 0.5, VH * 0.5, VH * 0.34, VW * 0.5, VH * 0.5, VH * 0.8);
vg.addColorStop(0, 'rgba(0,0,0,0)');
vg.addColorStop(1, 'rgba(0,0,0,0.60)');
ctx.fillStyle = vg;
ctx.fillRect(0, 0, VW, VH);
}
function drawPauseOverlay() {
if (!paused || !started || gameOver) {
return;
}
ctx.save();
ctx.fillStyle = 'rgba(5,3,15,0.62)';
ctx.fillRect(0, 0, VW, VH);
ctx.textAlign = 'center';
ctx.textBaseline = 'middle';
ctx.font = '900 30px system-ui,sans-serif';
ctx.fillStyle = '#eaf7ff';
ctx.shadowColor = '#38f2ff';
ctx.shadowBlur = 20;
ctx.fillText('PAUSED', VW * 0.5, VH * 0.5 - 10);
ctx.shadowBlur = 0;
ctx.font = '600 13px system-ui,sans-serif';
ctx.fillStyle = rgba('#c8d8ea', 0.85);
ctx.fillText('화면을 탭하면 계속됩니다', VW * 0.5, VH * 0.5 + 26);
ctx.restore();
}
function draw() {
ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
if (shake > 0.05) {
ctx.save();
ctx.translate(shakeX, shakeY);
drawWorld();
ctx.restore();
} else {
drawWorld();
}
drawHud();
drawFeverBorder();
drawOverlays();
drawPauseOverlay();
}
/* ---------------- 8-23. 메인 루프 ---------------- */
var lastTs = 0;
var rafId = 0;
function loop(ts) {
rafId = window.requestAnimationFrame(loop);
if (!lastTs) {
lastTs = ts;
}
var dt = (ts - lastTs) / 1000;
lastTs = ts;
if (!isFinite(dt) || dt <= 0) {
dt = 0;
}
if (dt > 0.05) {
dt = 0.05;
}
if (!paused) {
update(dt);
}
draw();
}
/* ---------------- 8-24. 정리 ---------------- */
function destroy() {
if (rafId) {
window.cancelAnimationFrame(rafId);
rafId = 0;
}
canvas.removeEventListener('pointerdown', onPointerDown);
window.removeEventListener('pointermove', onPointerMove);
window.removeEventListener('pointerup', onPointerUp);
window.removeEventListener('pointercancel', onPointerUp);
window.removeEventListener('keydown', onKeyDown);
window.removeEventListener('keyup', onKeyUp);
window.removeEventListener('resize', resize);
window.removeEventListener('orientationchange', resize);
document.removeEventListener('visibilitychange', onVisibility);
startBtn.removeEventListener('click', onStartClick);
restartBtn.removeEventListener('click', onRestartClick);
if (styleEl && styleEl.parentNode) {
styleEl.parentNode.removeChild(styleEl);
}
if (host && host.parentNode) {
host.parentNode.removeChild(host);
}
if (audioCtx) {
try {
audioCtx.close();
} catch (e) {
/* 무시 */
}
audioCtx = null;
}
enemies.length = 0;
bullets.length = 0;
coins.length = 0;
particles.length = 0;
rings.length = 0;
texts.length = 0;
player.trail.length = 0;
boss = null;
}
/* ---------------- 8-25. 초기화 ---------------- */
canvas.addEventListener('pointerdown', onPointerDown);
window.addEventListener('pointermove', onPointerMove);
window.addEventListener('pointerup', onPointerUp);
window.addEventListener('pointercancel', onPointerUp);
window.addEventListener('keydown', onKeyDown);
window.addEventListener('keyup', onKeyUp);
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', resize);
document.addEventListener('visibilitychange', onVisibility);
startBtn.addEventListener('click', onStartClick);
restartBtn.addEventListener('click', onRestartClick);
resize();
startVeil.hidden = false;
overVeil.hidden = true;
rafId = window.requestAnimationFrame(loop);
return {
destroy: destroy,
pause: function () {
paused = true;
drag.active = false;
},
resume: function () {
paused = false;
lastTs = 0;
},
restart: function () {
startGame();
}
};
}
/* ==========================================================================    * 9. 포털 등록    * ========================================================================== */
GL.register({
id: 'kite-cutter',
name: '카이트 커터',
icon: '🪁',
genre: '액션 아케이드',
desc: '네온 하늘을 가르며 몰려오는 카이트를 리본으로 베어낸다. 콤보를 쌓아 FEVER에 돌입하고, 5웨이브마다 나타나는 거대 카이트 보스까지 격추하세요.',
accents: ['#38f2ff', '#ff4fd8'],
preview: preview,
create: create,
isNew: false
}); })();