/* 파크 브롤 ⚡ — heroes.js
 * 오리지널 캐릭터 10종 정의 + 2D 벡터 드로잉 (스트릿 그래피티 팝아트 톤)
 * 인게임 전투 캐릭터는 코드 벡터 드로잉, 로비 전신(imgFull)·선택 카드 초상화(imgIcon)는 assets/heroes/*.webp (2차 자유컨셉 10종).
 */
(function () {
  'use strict';

  var INK = '#1E2430';
  var NEON = { cyan: '#25e6ff', magenta: '#ff3db8', lime: '#5cffc0', yellow: '#ffe14a', orange: '#ff8a2f' };

  // ---------- 그리기 헬퍼 ----------
  function ink(ctx, lw) {
    ctx.strokeStyle = INK; ctx.lineWidth = lw || 3.2; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
  }
  function fi(ctx, fill, lw) { // fill + ink outline
    ctx.fillStyle = fill; ctx.fill();
    if (lw !== 0) ink(ctx, lw);
  }
  function circ(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, Math.PI * 2); }
  function rr(ctx, x, y, w, h, r) {
    var rad = Math.min(r || 0, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y); ctx.lineTo(x + w - rad, y); ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad); ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad); ctx.quadraticCurveTo(x, y, x + rad, y); ctx.closePath();
  }
  function poly(ctx, pts) {
    ctx.beginPath();
    for (var i = 0; i < pts.length; i++) { if (i) ctx.lineTo(pts[i][0], pts[i][1]); else ctx.moveTo(pts[i][0], pts[i][1]); }
    ctx.closePath();
  }
  function line(ctx, x1, y1, x2, y2, col, lw) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.strokeStyle = col; ctx.lineWidth = lw; ctx.lineCap = 'round'; ctx.stroke();
  }
  function shine(ctx, x, y, rx, ry, rot, a) {
    ell(ctx, x, y, rx, ry, rot); ctx.fillStyle = 'rgba(255,255,255,' + (a == null ? 0.28 : a) + ')'; ctx.fill();
  }
  function eyeGlow(ctx, x, y, r, col) { // 네온 발광 눈
    circ(ctx, x, y, r * 1.9); ctx.fillStyle = 'rgba(37,230,255,.22)'; ctx.fill();
    circ(ctx, x, y, r); fi(ctx, col, 2);
    circ(ctx, x - r * 0.3, y - r * 0.3, r * 0.32); ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fill();
  }
  function flameShape(ctx, x, y, s, colOuter, colInner, t, seed) {
    var j = Math.sin(t * 14 + (seed || 0)) * s * 0.14;
    ctx.beginPath();
    ctx.moveTo(x - s * 0.72, y);
    ctx.quadraticCurveTo(x - s * 1.05, y - s * 0.7, x - s * 0.18 + j, y - s * 1.7);
    ctx.quadraticCurveTo(x + s * 0.05 - j, y - s * 1.05, x + s * 0.42, y - s * 1.25 - j * 0.4);
    ctx.quadraticCurveTo(x + s * 0.7, y - s * 0.6, x + s * 0.72, y);
    ctx.quadraticCurveTo(x, y + s * 0.45, x - s * 0.72, y);
    ctx.closePath();
    fi(ctx, colOuter, 2.6);
    ctx.beginPath();
    ctx.moveTo(x - s * 0.36, y - s * 0.05);
    ctx.quadraticCurveTo(x - s * 0.42, y - s * 0.6, x + j * 0.5, y - s * 1.02);
    ctx.quadraticCurveTo(x + s * 0.36, y - s * 0.5, x + s * 0.36, y - s * 0.05);
    ctx.closePath(); ctx.fillStyle = colInner; ctx.fill();
  }
  // 스니커즈 (스트릿 포인트): 발 위치에 그려줌
  function sneaker(ctx, x, y, col, sole) {
    ell(ctx, x, y, 8.4, 4.8); fi(ctx, col, 2.8);
    ctx.beginPath(); ctx.moveTo(x - 6.5, y + 3.1); ctx.lineTo(x + 6.5, y + 3.1);
    ctx.strokeStyle = sole || NEON.magenta; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
  }
  function bounce(o) { return Math.abs(Math.sin(o.phase)) * 2.4 * o.walk; }

  // ---------- 캐릭터 1: 브릭 ----------
  function drawBrick(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 5 * o.walk, hx = flip * 2;
    // 다리
    rr(ctx, -14, -17, 11, 13, 4); fi(ctx, '#6f93b8');
    rr(ctx, 3, -17, 11, 13, 4); fi(ctx, '#6f93b8');
    rr(ctx, -12, -17, 7, 4, 2); fi(ctx, '#e6bb63', 2.2);
    rr(ctx, 5, -17, 7, 4, 2); fi(ctx, '#e6bb63', 2.2);
    ell(ctx, -8.5 + sw * 0.4, -3, 8.2, 5); fi(ctx, '#d8a64e');
    ell(ctx, 8.5 - sw * 0.4, -3, 8.2, 5); fi(ctx, '#d8a64e');
    // 몸통
    rr(ctx, -17, -40, 34, 27, 10); fi(ctx, '#6f93b8');
    // 배에 네온 시안 스트라이프
    rr(ctx, -15, -20, 30, 3.4, 1.7); ctx.fillStyle = NEON.cyan; ctx.fill();
    // 가슴 황동판
    rr(ctx, -11, -38.5, 22, 15, 5); fi(ctx, '#e6bb63');
    circ(ctx, 0, -31, 3.3); fi(ctx, '#2ff0ff', 2);
    [[-14, -37], [14, -37], [-14, -18.5], [14, -18.5]].forEach(function (p) { circ(ctx, p[0], p[1], 1.3); ctx.fillStyle = '#2c4360'; ctx.fill(); });
    // 어깨
    circ(ctx, -19, -36, 6.2); fi(ctx, '#d8a64e');
    circ(ctx, 19, -36, 6.2); fi(ctx, '#d8a64e');
    // 머리 — 곰 로봇
    circ(ctx, hx - 14, -63, 7); fi(ctx, '#7fa3c7');
    circ(ctx, hx - 14, -63, 3.4); ctx.fillStyle = '#3a5674'; ctx.fill();
    circ(ctx, hx + 14, -63, 7); fi(ctx, '#7fa3c7');
    circ(ctx, hx + 14, -63, 3.4); ctx.fillStyle = '#3a5674'; ctx.fill();
    ell(ctx, hx, -51, 17, 15.5); fi(ctx, '#7fa3c7');
    rr(ctx, hx - 11, -65, 22, 8, 3); fi(ctx, '#e6bb63');
    ell(ctx, hx, -45, 9.5, 6.5); fi(ctx, '#e6bb63');
    ell(ctx, hx, -47.5, 3, 2); fi(ctx, '#2b3a4f', 2);
    // 눈: 시안 발광
    eyeGlow(ctx, hx - 7.6, -53.5, 3.3, '#2ff0ff');
    eyeGlow(ctx, hx + 7.6, -53.5, 3.3, '#2ff0ff');
    shine(ctx, hx - 7, -60.5, 7, 2.8, -0.35, 0.26);
    // 무기: 황동 렌치 (어깨 회전)
    ctx.save();
    ctx.translate(flip * 10, -30);
    ctx.rotate(o.aim + (flip < 0 ? Math.PI : 0) * 0 - o.atk * 0);
    ctx.translate(-o.atk * 5, 0);
    circ(ctx, 0, 0, 6.4); fi(ctx, '#d8a64e');
    rr(ctx, -2, -3.5, 28, 7, 3); fi(ctx, '#d8a64e', 3);
    rr(ctx, 4, -1.5, 12, 3, 1.5); ctx.fillStyle = NEON.cyan; ctx.fill();
    ctx.beginPath(); ctx.arc(34, 0, 11, 0.85, Math.PI * 2 - 0.85);
    ctx.strokeStyle = INK; ctx.lineWidth = 12; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(34, 0, 11, 0.85, Math.PI * 2 - 0.85);
    ctx.strokeStyle = '#e6bb63'; ctx.lineWidth = 6.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  }

  // ---------- 캐릭터 2: 녹스 ----------
  function drawNox(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 5 * o.walk, hx = flip * 2;
    // 스카프 꼬리 (뒤로 펄럭)
    var wy = Math.sin(o.t * 6) * 2.5;
    ctx.beginPath(); ctx.moveTo(-flip * 8, -35); ctx.quadraticCurveTo(-flip * 24, -36 + wy, -flip * 30, -26 + wy);
    ctx.strokeStyle = INK; ctx.lineWidth = 8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = NEON.cyan; ctx.lineWidth = 4.2; ctx.lineCap = 'round'; ctx.stroke();
    // 다리 + 시안 솔 스니커즈
    rr(ctx, -12, -16, 9.5, 12, 4); fi(ctx, '#22325c');
    rr(ctx, 3, -16, 9.5, 12, 4); fi(ctx, '#22325c');
    sneaker(ctx, -8 + sw * 0.4, -3.2, '#111b33', NEON.cyan);
    sneaker(ctx, 8 - sw * 0.4, -3.2, '#111b33', NEON.cyan);
    // 몸통 후디
    rr(ctx, -15, -38, 30, 25, 9); fi(ctx, '#243668');
    // 시안 X 스트랩
    line(ctx, -10, -35, 9, -18, NEON.cyan, 2.6); line(ctx, 10, -35, -9, -18, NEON.cyan, 2.6);
    // 마젠타 그래피티 포인트
    ctx.beginPath(); ctx.moveTo(-13, -21); ctx.lineTo(-9, -25); ctx.lineTo(-6, -21);
    ctx.strokeStyle = NEON.magenta; ctx.lineWidth = 2.2; ctx.lineJoin = 'round'; ctx.stroke();
    // 고양이 귀 후드
    poly(ctx, [[hx - 18, -58], [hx - 20, -76], [hx - 4, -66]]); fi(ctx, '#243668');
    poly(ctx, [[hx + 18, -58], [hx + 20, -76], [hx + 4, -66]]); fi(ctx, '#243668');
    poly(ctx, [[hx - 15, -62], [hx - 16.5, -71], [hx - 9, -66]]); ctx.fillStyle = NEON.cyan; ctx.fill();
    poly(ctx, [[hx + 15, -62], [hx + 16.5, -71], [hx + 9, -66]]); ctx.fillStyle = NEON.cyan; ctx.fill();
    ell(ctx, hx, -52, 16.5, 15); fi(ctx, '#243668');
    // 얼굴 (회색 고양이)
    ell(ctx, hx, -48.5, 12.5, 10.5); fi(ctx, '#aebfd0', 2.8);
    // 시안 마스크
    ell(ctx, hx, -42.5, 10, 5.6); fi(ctx, '#2fd6e8', 2.6);
    line(ctx, hx - 5, -42.5, hx + 5, -42.5, 'rgba(255,255,255,.55)', 1.6);
    // 눈: 시안 반달
    poly(ctx, [[hx - 10.5, -53], [hx - 3, -55.5], [hx - 2.5, -49]]); fi(ctx, '#2ff0ff', 2.2);
    poly(ctx, [[hx + 10.5, -53], [hx + 3, -55.5], [hx + 2.5, -49]]); fi(ctx, '#2ff0ff', 2.2);
    circ(ctx, hx - 6, -52.5, 1.4); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 6, -52.5, 1.4); ctx.fillStyle = INK; ctx.fill();
    // 후드 테두리 하이라이트
    ctx.beginPath(); ctx.arc(hx, -52, 16.5, Math.PI * 1.12, Math.PI * 1.88);
    ctx.strokeStyle = NEON.cyan; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    // 스카프 목
    ell(ctx, 0, -37.5, 13, 4.6); fi(ctx, NEON.cyan, 2.8);
    // 무기: 쌍 부메랑 수리검
    ctx.save();
    ctx.translate(flip * 9, -28); ctx.rotate(o.aim - o.atk * 4 / 30);
    ctx.translate(o.atk * 4, 0);
    circ(ctx, 0, 0, 6.2); fi(ctx, '#22325c');
    for (var k = 0; k < 2; k++) {
      ctx.save(); ctx.translate(k === 0 ? 22 : 12, k === 0 ? 0 : 9); ctx.scale(k === 0 ? 1 : 0.78, k === 0 ? 1 : 0.78);
      ctx.rotate(o.t * 9 + k * 0.8);
      circ(ctx, 0, 0, 17); ctx.fillStyle = 'rgba(37,230,255,.22)'; ctx.fill();
      ctx.beginPath();
      for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, r = i % 2 ? 4.6 : 15; ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
      ctx.closePath(); fi(ctx, k === 0 ? '#7df6ff' : '#35c7e6', 2.8);
      circ(ctx, 0, 0, 3); fi(ctx, '#1b2c4f', 1.8);
      ctx.restore();
    }
    ctx.restore();
  }

  // ---------- 캐릭터 3: 모르타 ----------
  function drawMorta(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 4.5 * o.walk, hx = flip * 2;
    // 줄무늬 너구리 꼬리 (뒤)
    var bx = -flip * 16, by = -20 + Math.sin(o.phase * 2) * 1.5 * o.walk;
    circ(ctx, bx - flip * 10, by + 6, 9); fi(ctx, '#8a5a3a');
    circ(ctx, bx - flip * 4, by - 2, 10); fi(ctx, '#8a5a3a');
    circ(ctx, bx + flip * 6, by - 6, 10.5); fi(ctx, '#c47a45');
    // 줄무늬
    ell(ctx, bx - flip * 12, by + 9, 6, 3, 0.6 * flip); ctx.fillStyle = '#4a2f22'; ctx.fill();
    ell(ctx, bx - flip * 1, by + 3, 7, 3, 0.5 * flip); ctx.fillStyle = '#4a2f22'; ctx.fill();
    // 다리
    rr(ctx, -12, -16, 10, 12, 4); fi(ctx, '#b5713f');
    rr(ctx, 2, -16, 10, 12, 4); fi(ctx, '#b5713f');
    ell(ctx, -7.5 + sw * 0.4, -3, 8, 4.8); fi(ctx, '#5a3722');
    ell(ctx, 8 - sw * 0.4, -3, 8, 4.8); fi(ctx, '#5a3722');
    // 몸통
    ell(ctx, 0, -24, 15.5, 15.5); fi(ctx, '#d98a4f');
    ell(ctx, 0, -22, 9.5, 11); ctx.fillStyle = '#f3c58f'; ctx.fill();
    // 벨트
    rr(ctx, -15.5, -16.5, 31, 5, 2); fi(ctx, '#5a3722', 2.6);
    rr(ctx, -4, -17.4, 8, 6.6, 2); fi(ctx, '#f2cd6f', 2);
    // 머리
    poly(ctx, [[hx - 16, -58], [hx - 19, -70], [hx - 5, -64]]); fi(ctx, '#d98a4f');
    poly(ctx, [[hx + 16, -58], [hx + 19, -70], [hx + 5, -64]]); fi(ctx, '#d98a4f');
    ell(ctx, hx, -50, 17, 15); fi(ctx, '#d98a4f');
    // 너구리 마스크
    ell(ctx, hx - 8, -52, 7.5, 6.5, 0.2); fi(ctx, '#4a2f22', 2.4);
    ell(ctx, hx + 8, -52, 7.5, 6.5, -0.2); fi(ctx, '#4a2f22', 2.4);
    // 볼/주둥이
    ell(ctx, hx, -45, 9.5, 6.5); ctx.fillStyle = '#fbe6c8'; ctx.fill();
    // 눈
    circ(ctx, hx - 8, -52.5, 4.4); fi(ctx, '#fff', 2.4);
    circ(ctx, hx + 8, -52.5, 4.4); fi(ctx, '#fff', 2.4);
    circ(ctx, hx - 7, -52, 2.3); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 7, -52, 2.3); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx - 6.2, -52.8, 0.9); ctx.fillStyle = '#fff'; ctx.fill();
    circ(ctx, hx + 7.8, -52.8, 0.9); ctx.fillStyle = '#fff'; ctx.fill();
    // 코 + 웃는 입
    poly(ctx, [[hx - 3, -46.5], [hx + 3, -46.5], [hx, -43.5]]); fi(ctx, '#2b1a12', 2);
    ctx.beginPath(); ctx.arc(hx, -43, 5, 0.15, Math.PI - 0.15); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    shine(ctx, hx - 8, -61, 7, 2.6, -0.3, 0.26);
    // 무기: 폭탄 대포
    ctx.save();
    ctx.translate(flip * 6, -27); ctx.rotate(o.aim); ctx.translate(-o.atk * 5, 0);
    circ(ctx, 0, 0, 6.4); fi(ctx, '#8a5a3a');
    rr(ctx, -2, -8, 27, 16, 5); fi(ctx, '#6b5136', 3);
    rr(ctx, 2, -2.5, 12, 5, 2); ctx.fillStyle = NEON.orange; ctx.fill();
    rr(ctx, 22, -11.5, 7.5, 23, 3); fi(ctx, '#3f3122', 3);
    ell(ctx, 26, 0, 2.2, 7.5); ctx.fillStyle = '#1b1510'; ctx.fill();
    // 포탄 위 폭탄 + 도화선 스파크
    circ(ctx, 14, -15, 7); fi(ctx, '#2c3340', 2.8);
    ctx.beginPath(); ctx.moveTo(16, -21); ctx.quadraticCurveTo(20, -27, 17, -31);
    ctx.strokeStyle = INK; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    var sp = 1 + Math.sin(o.t * 18) * 0.25;
    circ(ctx, 17, -33, 3.4 * sp); ctx.fillStyle = '#ffb02e'; ctx.fill();
    circ(ctx, 17, -33, 1.7 * sp); ctx.fillStyle = '#fff7c2'; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 4: 제트 ----------
  function drawJet(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 5 * o.walk, hx = flip * 2;
    // 다리 (반바지 + 스니커즈)
    rr(ctx, -11, -16, 9, 10, 4); fi(ctx, '#2f7fe0');
    rr(ctx, 2, -16, 9, 10, 4); fi(ctx, '#2f7fe0');
    sneaker(ctx, -7.5 + sw * 0.4, -3.3, '#f4f8ff', NEON.yellow);
    sneaker(ctx, 7.5 - sw * 0.4, -3.3, '#f4f8ff', NEON.yellow);
    // 몸통: 옐로 후디 + 블루 재킷
    ell(ctx, 0, -25, 15, 15); fi(ctx, '#3d8fe8');
    ell(ctx, 0, -24, 8.5, 12); ctx.fillStyle = '#ffe066'; ctx.fill();
    line(ctx, 0, -36, 0, -14, INK, 2.2);
    rr(ctx, -14, -35, 8, 15, 3); fi(ctx, '#2f6fc4', 2.6);
    rr(ctx, 6, -35, 8, 15, 3); fi(ctx, '#2f6fc4', 2.6);
    // 오리 머리 (파랑)
    ell(ctx, hx, -50, 16, 14.5); fi(ctx, '#46aae6');
    // 흰 눈 패치 + 눈
    ell(ctx, hx - 6.5, -52, 5.4, 6.4); fi(ctx, '#fff', 2.2);
    ell(ctx, hx + 6.5, -52, 5.4, 6.4); fi(ctx, '#fff', 2.2);
    circ(ctx, hx - 5.5, -51.5, 2.4); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 5.5, -51.5, 2.4); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx - 4.6, -52.6, 0.9); ctx.fillStyle = '#fff'; ctx.fill();
    circ(ctx, hx + 6.4, -52.6, 0.9); ctx.fillStyle = '#fff'; ctx.fill();
    // 주황 부리
    ell(ctx, hx, -43, 8.4, 4.2); fi(ctx, '#ffb52e', 2.8);
    line(ctx, hx - 5.5, -42.5, hx + 5.5, -42.5, INK, 1.8);
    // 모자 + 고글
    ctx.beginPath(); ctx.arc(hx, -57, 15.2, Math.PI * 1.04, Math.PI * 1.96); ctx.closePath(); fi(ctx, '#e2b04a', 3);
    rr(ctx, hx - 16, -58.5, 30, 4.4, 2); fi(ctx, '#b0782a', 2.6);
    // 고글 (모자 위)
    rr(ctx, hx - 12, -68.5, 24, 4, 2); ctx.fillStyle = '#6b4a2a'; ctx.fill();
    circ(ctx, hx - 6, -66.5, 5.4); fi(ctx, '#8a6238', 2.6); circ(ctx, hx - 6, -66.5, 3.2); ctx.fillStyle = NEON.cyan; ctx.fill();
    circ(ctx, hx + 6, -66.5, 5.4); fi(ctx, '#8a6238', 2.6); circ(ctx, hx + 6, -66.5, 3.2); ctx.fillStyle = NEON.cyan; ctx.fill();
    circ(ctx, hx - 7.2, -67.6, 1.2); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
    circ(ctx, hx + 4.8, -67.6, 1.2); ctx.fillStyle = 'rgba(255,255,255,.8)'; ctx.fill();
    // 무기: 물총
    ctx.save();
    ctx.translate(flip * 8, -28); ctx.rotate(o.aim); ctx.translate(-o.atk * 5, 0);
    circ(ctx, 0, 0, 6); fi(ctx, '#2f6fc4');
    rr(ctx, -2, -5.5, 28, 11, 4.5); fi(ctx, '#4cc3f2', 3);
    rr(ctx, 4, -12.5, 11, 7.5, 3); fi(ctx, '#ffd84a', 2.6);
    rr(ctx, 17, -3.4, 9, 2.6, 1.3); ctx.fillStyle = NEON.magenta; ctx.fill();
    circ(ctx, 28, 0, 4.6); fi(ctx, '#2a7fc4', 2.8);
    circ(ctx, 29.5, 0, 2); ctx.fillStyle = '#bff3ff'; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 5: 베일 ----------
  function drawVeil(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 4 * o.walk, hx = flip * 2;
    // 은빛 큰 꼬리 (뒤)
    var tw = Math.sin(o.t * 3) * 3;
    ell(ctx, -flip * 17, -22 + tw * 0.4, 10.5, 17, -0.45 * flip); fi(ctx, '#cfd3e2', 3);
    poly(ctx, [[-flip * 24, -37 + tw], [-flip * 29, -44 + tw], [-flip * 17, -40 + tw]]); fi(ctx, '#eef0f8', 2.8);
    // 다리
    rr(ctx, -11, -16, 8.5, 12, 3.5); fi(ctx, '#2a2238');
    rr(ctx, 2.5, -16, 8.5, 12, 3.5); fi(ctx, '#2a2238');
    ell(ctx, -7.5 + sw * 0.4, -3, 7.6, 4.4); fi(ctx, '#1c1626');
    ell(ctx, 7.8 - sw * 0.4, -3, 7.6, 4.4); fi(ctx, '#1c1626');
    // 트렌치코트
    rr(ctx, -15, -39, 30, 30, 8); fi(ctx, '#4a3a66');
    poly(ctx, [[-15, -18], [15, -18], [18, -5], [-18, -5]]); fi(ctx, '#3d2f58', 3);
    line(ctx, 0, -36, 0, -6, '#2b2140', 2.2);
    rr(ctx, -15, -20, 30, 4, 2); fi(ctx, '#c9cde0', 2.4);
    rr(ctx, -3.5, -21, 7, 6, 2); fi(ctx, '#e3e6f2', 2);
    line(ctx, hx + 10, -33, hx + 12, -12, NEON.magenta, 2.2);
    // 여우 머리 (다크 플럼)
    poly(ctx, [[hx - 15, -58], [hx - 19, -78], [hx - 3, -65]]); fi(ctx, '#4a3a66', 3);
    poly(ctx, [[hx + 15, -58], [hx + 19, -78], [hx + 3, -65]]); fi(ctx, '#4a3a66', 3);
    poly(ctx, [[hx - 14, -62], [hx - 16, -73], [hx - 7, -66]]); ctx.fillStyle = '#cfd3e2'; ctx.fill();
    poly(ctx, [[hx + 14, -62], [hx + 16, -73], [hx + 7, -66]]); ctx.fillStyle = '#cfd3e2'; ctx.fill();
    ell(ctx, hx, -50, 15.5, 14); fi(ctx, '#54426f');
    // 실버 앞머리
    poly(ctx, [[hx - 9, -62], [hx - 4, -66], [hx + 1, -61], [hx + 5, -65], [hx + 9, -60], [hx + 2, -57], [hx - 4, -59]]); fi(ctx, '#d6d8e6', 2.6);
    // 무표정 반눈 (노란 눈)
    rr(ctx, hx - 11, -53.5, 9, 4.2, 2); fi(ctx, '#ffd84a', 2.2);
    rr(ctx, hx + 2, -53.5, 9, 4.2, 2); fi(ctx, '#ffd84a', 2.2);
    rr(ctx, hx - 11, -54.6, 9, 2.4, 1.2); ctx.fillStyle = '#3a2c52'; ctx.fill();
    rr(ctx, hx + 2, -54.6, 9, 2.4, 1.2); ctx.fillStyle = '#3a2c52'; ctx.fill();
    circ(ctx, hx - 6, -51, 1.5); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 7, -51, 1.5); ctx.fillStyle = INK; ctx.fill();
    // 코 + 일자 입
    poly(ctx, [[hx - 2.6, -46.5], [hx + 2.6, -46.5], [hx, -43.8]]); fi(ctx, '#1c1626', 2);
    line(ctx, hx - 3.5, -41.5, hx + 3.5, -41.5, INK, 2);
    // 무기: 접은 검은 우산
    ctx.save();
    ctx.translate(flip * 8, -28); ctx.rotate(o.aim); ctx.translate(-o.atk * 4, 0);
    circ(ctx, 0, 0, 5.6); fi(ctx, '#2a2238');
    // 손잡이 훅
    ctx.beginPath(); ctx.arc(-5, 0, 5, Math.PI * 0.5, Math.PI * 1.5); ctx.strokeStyle = INK; ctx.lineWidth = 4.4; ctx.lineCap = 'round'; ctx.stroke();
    rr(ctx, 0, -2.4, 26, 4.8, 2); fi(ctx, '#2a2238', 2.6);
    poly(ctx, [[24, -5.5], [46, 0], [24, 5.5], [19, 2.4], [19, -2.4]]); fi(ctx, '#5a4880', 3);
    rr(ctx, 26, -4.4, 3.2, 8.8, 1.2); ctx.fillStyle = NEON.magenta; ctx.fill();
    poly(ctx, [[45, -1.6], [50, 0], [45, 1.6]]); ctx.fillStyle = '#e3e6f2'; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 6: 미소 ----------
  function drawMiso(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 3.4 * o.walk, hx = flip * 2;
    // 발
    ell(ctx, -8 + sw * 0.5, -2.2, 6.4, 3.6); fi(ctx, '#ff9f3a', 2.8);
    ell(ctx, 8 - sw * 0.5, -2.2, 6.4, 3.6); fi(ctx, '#ff9f3a', 2.8);
    // 병아리 몸통
    ell(ctx, 0, -24, 17, 19); fi(ctx, '#ffe9a8');
    // 민트 앞치마
    ctx.beginPath(); ctx.moveTo(-12, -22); ctx.lineTo(12, -22); ctx.lineTo(14, -6); ctx.lineTo(-14, -6); ctx.closePath(); fi(ctx, '#8fe6c9', 3);
    rr(ctx, -5, -17, 10, 7, 2); ctx.strokeStyle = '#4fb89a'; ctx.lineWidth = 2; ctx.stroke();
    // 날개
    ell(ctx, flip * 15, -24, 5, 8, flip * 0.4); fi(ctx, '#ffe9a8', 2.8);
    // 머리 (몸통과 이어진 병아리)
    ell(ctx, hx, -47, 14.5, 13.5); fi(ctx, '#ffe9a8');
    // 머리 깃털
    ctx.beginPath(); ctx.moveTo(hx - 2, -59); ctx.quadraticCurveTo(hx - 1, -67, hx + 5, -65);
    ctx.quadraticCurveTo(hx + 2, -62, hx + 4, -59); fi(ctx, '#ffe9a8', 2.8);
    // 눈 (초롱초롱) + 볼터치
    circ(ctx, hx - 5.5, -49, 2.7); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 5.5, -49, 2.7); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx - 6.4, -50, 1); ctx.fillStyle = '#fff'; ctx.fill();
    circ(ctx, hx + 4.6, -50, 1); ctx.fillStyle = '#fff'; ctx.fill();
    ell(ctx, hx - 10, -44.5, 3.2, 2.1); ctx.fillStyle = 'rgba(255,140,150,.65)'; ctx.fill();
    ell(ctx, hx + 10, -44.5, 3.2, 2.1); ctx.fillStyle = 'rgba(255,140,150,.65)'; ctx.fill();
    // 부리
    poly(ctx, [[hx - 4.4, -44.6], [hx + 4.4, -44.6], [hx, -39.6]]); fi(ctx, '#ff9f3a', 2.6);
    // 민트 목 스카프
    ell(ctx, 0, -35.5, 12.5, 4.4); fi(ctx, '#7fe0c0', 2.8);
    poly(ctx, [[-3, -34], [3, -34], [5, -27], [-1, -29], [-5, -26]]); fi(ctx, '#7fe0c0', 2.4);
    // 셰프 모자
    ell(ctx, hx - 8, -66, 8.5, 8.5); fi(ctx, '#ffffff', 3);
    ell(ctx, hx + 8, -66, 8.5, 8.5); fi(ctx, '#ffffff', 3);
    ell(ctx, hx, -70, 9.5, 8.5); fi(ctx, '#ffffff', 3);
    rr(ctx, hx - 11, -63, 22, 8, 3); fi(ctx, '#f2f4f8', 3);
    // 방패: 냄비 뚜껑 (왼손)
    ctx.save(); ctx.translate(-flip * 16, -22 + Math.sin(o.phase) * 1.2 * o.walk); ctx.rotate(-flip * 0.12);
    circ(ctx, 0, 0, 14); fi(ctx, '#c9d2dc', 3.2);
    circ(ctx, 0, 0, 9.5); ctx.strokeStyle = '#8b97a8'; ctx.lineWidth = 2.2; ctx.stroke();
    circ(ctx, 0, 0, 4); fi(ctx, NEON.lime, 2.4);
    shine(ctx, -5, -6, 5, 2, -0.6, 0.5);
    ctx.restore();
    // 무기: 나무 국자
    ctx.save();
    ctx.translate(flip * 8, -27); ctx.rotate(o.aim); ctx.translate(-o.atk * 4, 0);
    circ(ctx, 0, 0, 5.4); fi(ctx, '#ffe9a8');
    rr(ctx, 0, -2.6, 24, 5.2, 2.4); fi(ctx, '#c28448', 2.8);
    ell(ctx, 28, 0, 8, 6, 0); fi(ctx, '#d99a5c', 2.8);
    ell(ctx, 27, -1.2, 4.2, 2.6, 0); ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 7: 볼트 ----------
  function drawVolt(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 5 * o.walk, hx = flip * 2;
    // U자 자석 배낭 (뒤)
    ctx.save(); ctx.translate(-flip * 3, 0);
    ctx.beginPath(); ctx.moveTo(-19, -36); ctx.lineTo(-19, -20); ctx.arc(0, -20, 19, Math.PI, 0, true); ctx.lineTo(19, -36);
    ctx.strokeStyle = INK; ctx.lineWidth = 11.5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-19, -36); ctx.lineTo(-19, -20); ctx.arc(0, -20, 19, Math.PI, 0, true); ctx.lineTo(19, -36);
    ctx.strokeStyle = '#c9d2dc'; ctx.lineWidth = 6.5; ctx.lineCap = 'round'; ctx.stroke();
    rr(ctx, -25, -42, 12, 9, 3); fi(ctx, NEON.yellow, 2.8);
    rr(ctx, 13, -42, 12, 9, 3); fi(ctx, NEON.yellow, 2.8);
    // 자석 스파크
    var zz = Math.sin(o.t * 12) * 2;
    line(ctx, -22, -45, -16, -49 + zz, NEON.cyan, 2); line(ctx, 18, -46, 25, -49 - zz, NEON.cyan, 2);
    ctx.restore();
    // 다리 (파란 점프수트 + 노란 무릎패드)
    rr(ctx, -12, -17, 10, 13, 4); fi(ctx, '#2f7fe0');
    rr(ctx, 2, -17, 10, 13, 4); fi(ctx, '#2f7fe0');
    rr(ctx, -12, -11, 10, 4.4, 2); fi(ctx, '#ffd84a', 2.2);
    rr(ctx, 2, -11, 10, 4.4, 2); fi(ctx, '#ffd84a', 2.2);
    sneaker(ctx, -7.5 + sw * 0.4, -3.2, '#3d8fe8', NEON.yellow);
    sneaker(ctx, 7.5 - sw * 0.4, -3.2, '#3d8fe8', NEON.yellow);
    // 몸통 점프수트
    rr(ctx, -15, -38, 30, 24, 8); fi(ctx, '#2f7fe0');
    rr(ctx, -15, -19, 30, 4.4, 2.2); fi(ctx, '#1f5cb0', 2.4);
    rr(ctx, -4, -19.5, 8, 5.4, 2); fi(ctx, NEON.yellow, 2.2);
    // 가슴 번개 마크
    poly(ctx, [[1, -35], [-5, -26.5], [0, -26.5], [-2, -20], [6, -29.5], [1, -29.5], [4, -35]]); fi(ctx, NEON.yellow, 2.2);
    // 머리
    circ(ctx, hx, -49, 14.5); fi(ctx, '#ffd9b0');
    // 스파이키 블루 헤어
    poly(ctx, [[hx - 14, -53], [hx - 17, -62], [hx - 8, -59], [hx - 9, -69], [hx - 2, -62], [hx + 2, -73], [hx + 6, -62], [hx + 13, -69], [hx + 11, -60], [hx + 17, -60], [hx + 14, -53], [hx + 7, -58], [hx, -56], [hx - 7, -58]]);
    fi(ctx, '#3fa0ff', 3);
    poly(ctx, [[hx - 6, -60], [hx - 3, -67], [hx, -60]]); ctx.fillStyle = '#8ce8ff'; ctx.fill();
    poly(ctx, [[hx + 3, -61], [hx + 8, -66], [hx + 9, -59]]); ctx.fillStyle = '#8ce8ff'; ctx.fill();
    // 고글 (이마)
    rr(ctx, hx - 13.5, -58.5, 27, 4.6, 2.3); fi(ctx, '#7a5b3a', 2.4);
    circ(ctx, hx - 6.5, -57.5, 5.6); fi(ctx, '#e6bb63', 2.6); circ(ctx, hx - 6.5, -57.5, 3.4); ctx.fillStyle = NEON.cyan; ctx.fill();
    circ(ctx, hx + 6.5, -57.5, 5.6); fi(ctx, '#e6bb63', 2.6); circ(ctx, hx + 6.5, -57.5, 3.4); ctx.fillStyle = NEON.cyan; ctx.fill();
    // 눈 + 웃는 입
    circ(ctx, hx - 5, -48, 2.9); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 5, -48, 2.9); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx - 5.9, -49, 1.1); ctx.fillStyle = '#fff'; ctx.fill();
    circ(ctx, hx + 4.1, -49, 1.1); ctx.fillStyle = '#fff'; ctx.fill();
    ctx.beginPath(); ctx.arc(hx, -44.5, 4.4, 0.2, Math.PI - 0.2); ctx.strokeStyle = INK; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    // 무기: 손끝 전기 (회전)
    ctx.save();
    ctx.translate(flip * 8, -27); ctx.rotate(o.aim); ctx.translate(-o.atk * 4, 0);
    circ(ctx, 0, 0, 5.8); fi(ctx, '#ffd84a');
    circ(ctx, 12, 0, 6.4); fi(ctx, '#ffd84a', 2.8);
    // 번개 구체
    var j = Math.sin(o.t * 20) * 2.2;
    circ(ctx, 26, 0, 11); ctx.fillStyle = 'rgba(37,230,255,.25)'; ctx.fill();
    circ(ctx, 26, 0, 6.6 + Math.sin(o.t * 26) * 0.8); fi(ctx, NEON.yellow, 2.6);
    circ(ctx, 26, 0, 3.2); ctx.fillStyle = '#fff'; ctx.fill();
    // 지지직 전기 줄기
    ctx.beginPath(); ctx.moveTo(18, -3); ctx.lineTo(21 + j, -8); ctx.lineTo(23, -3); ctx.lineTo(28, -9 + j);
    ctx.strokeStyle = NEON.cyan; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.restore();
  }

  // ---------- 캐릭터 8: 터스크 ----------
  function drawTusk(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 4.4 * o.walk, hx = flip * 2;
    // 꼬리
    line(ctx, -flip * 17, -20, -flip * 24, -27 + Math.sin(o.t * 5) * 2, '#b5492f', 4.4);
    circ(ctx, -flip * 25, -29, 3.4); fi(ctx, '#3a2a28', 2.2);
    // 다리 (브라운 팬츠 + 다크 발굽)
    rr(ctx, -14, -17, 11.5, 13, 4); fi(ctx, '#6e4a3a');
    rr(ctx, 2.5, -17, 11.5, 13, 4); fi(ctx, '#6e4a3a');
    ell(ctx, -8.5 + sw * 0.4, -3, 8.4, 5); fi(ctx, '#2b2625');
    ell(ctx, 8.5 - sw * 0.4, -3, 8.4, 5); fi(ctx, '#2b2625');
    // 몸통 (차콜 조끼)
    rr(ctx, -20, -41, 40, 29, 11); fi(ctx, '#3a3f4a');
    rr(ctx, -20, -25, 40, 5, 2.5); fi(ctx, '#2a2d36', 2.4);
    rr(ctx, -4.5, -26, 9, 7, 2); fi(ctx, NEON.magenta, 2.2); // 스트릿 벨트 포인트
    // 어깨 (러스트 레드 털)
    circ(ctx, -21, -35, 8.4); fi(ctx, '#b5492f');
    circ(ctx, 21, -35, 8.4); fi(ctx, '#b5492f');
    shine(ctx, -23, -38, 4, 2, -0.5, 0.25);
    // 멧돼지 머리
    poly(ctx, [[hx - 16, -58], [hx - 20, -70], [hx - 5, -63]]); fi(ctx, '#b5492f');
    poly(ctx, [[hx + 16, -58], [hx + 20, -70], [hx + 5, -63]]); fi(ctx, '#b5492f');
    // 모히칸 털
    poly(ctx, [[hx - 8, -62], [hx - 5, -76], [hx - 1, -66], [hx + 3, -78], [hx + 6, -65], [hx + 11, -72], [hx + 10, -60]]); fi(ctx, '#8a3a26', 2.8);
    ell(ctx, hx, -51, 18, 16); fi(ctx, '#c2553a');
    // 머리띠 + 스터드
    rr(ctx, hx - 18, -61, 36, 7, 3.5); fi(ctx, '#262a33', 3);
    [[-11, -57.5], [0, -57.5], [11, -57.5]].forEach(function (p) { circ(ctx, hx + p[0], p[1], 2.1); fi(ctx, '#cfd6e2', 1.8); });
    // 눈썹 + 눈
    line(ctx, hx - 12, -54, hx - 3, -51.5, INK, 3.4);
    line(ctx, hx + 12, -54, hx + 3, -51.5, INK, 3.4);
    circ(ctx, hx - 7, -49.5, 3.6); fi(ctx, '#fff', 2.4); circ(ctx, hx - 6.2, -49.3, 1.9); ctx.fillStyle = INK; ctx.fill();
    circ(ctx, hx + 7, -49.5, 3.6); fi(ctx, '#fff', 2.4); circ(ctx, hx + 6.2, -49.3, 1.9); ctx.fillStyle = INK; ctx.fill();
    // 멧돼지 코
    ell(ctx, hx, -42, 10, 7); fi(ctx, '#d9776a', 2.8);
    ell(ctx, hx - 3.4, -42, 1.9, 2.6); ctx.fillStyle = '#5a2a24'; ctx.fill();
    ell(ctx, hx + 3.4, -42, 1.9, 2.6); ctx.fillStyle = '#5a2a24'; ctx.fill();
    // 상아 (엄니)
    poly(ctx, [[hx - 10, -42], [hx - 15, -50], [hx - 5, -44]]); fi(ctx, '#fff7e0', 2.6);
    poly(ctx, [[hx + 10, -42], [hx + 15, -50], [hx + 5, -44]]); fi(ctx, '#fff7e0', 2.6);
    // 무기: 프라이팬
    ctx.save();
    ctx.translate(flip * 10, -30); ctx.rotate(o.aim); ctx.translate(-o.atk * 6, 0);
    circ(ctx, 0, 0, 6.6); fi(ctx, '#b5492f');
    rr(ctx, -2, -3.4, 26, 6.8, 3); fi(ctx, '#2b2f3a', 3);
    circ(ctx, 5, 0, 1.7); ctx.fillStyle = '#cfd6e2'; ctx.fill();
    ell(ctx, 40, 0, 18, 14); fi(ctx, '#454b59', 3.4);
    ell(ctx, 40, 0, 12.5, 9.2); fi(ctx, '#5b6274', 2.2);
    ctx.beginPath(); ctx.arc(40, 0, 14.6, Math.PI * 1.05, Math.PI * 1.55); ctx.strokeStyle = 'rgba(255,255,255,.35)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.restore();
  }

  // ---------- 캐릭터 9: 임프 ----------
  function drawImp(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 4.6 * o.walk, hx = flip * 2;
    // 불꼬리
    var tw = Math.sin(o.t * 7) * 3 + Math.sin(o.phase * 2) * 1.5 * o.walk;
    ctx.beginPath(); ctx.moveTo(-flip * 8, -13); ctx.quadraticCurveTo(-flip * 22, -12 + tw, -flip * 25, -22 + tw);
    ctx.strokeStyle = INK; ctx.lineWidth = 6.4; ctx.lineCap = 'round'; ctx.stroke();
    ctx.strokeStyle = '#ff6a45'; ctx.lineWidth = 3.2; ctx.lineCap = 'round'; ctx.stroke();
    flameShape(ctx, -flip * 25, -21 + tw, 6.5, '#ff9a2e', '#ffe14a', o.t, 1.7);
    // 다리 + 너덜너덜 반바지
    rr(ctx, -9.5, -12, 7.5, 9, 3.2); fi(ctx, '#ff5a3c');
    rr(ctx, 2, -12, 7.5, 9, 3.2); fi(ctx, '#ff5a3c');
    ell(ctx, -6 + sw * 0.4, -2.4, 6.2, 3.6); fi(ctx, '#d93a26', 2.6);
    ell(ctx, 6 - sw * 0.4, -2.4, 6.2, 3.6); fi(ctx, '#d93a26', 2.6);
    poly(ctx, [[-11.5, -16], [11.5, -16], [12.5, -7], [9, -10], [6.5, -6.5], [3, -10], [-1, -6.5], [-5, -10], [-8.5, -6.5], [-12.5, -10]]); fi(ctx, '#3a2430', 2.8);
    // 몸통
    ell(ctx, 0, -22, 12.5, 12.5); fi(ctx, '#ff6a45');
    ell(ctx, 0, -20, 7, 8.4); ctx.fillStyle = '#ffb36b'; ctx.fill();
    // 왼손: 성냥갑
    ctx.save(); ctx.translate(-flip * 17, -22 + Math.sin(o.t * 5) * 1);
    rr(ctx, -5, -6, 11, 13, 2); fi(ctx, '#efe3c8', 2.8);
    rr(ctx, -5, -6, 11, 4, 2); fi(ctx, '#c24a3a', 2.4);
    line(ctx, -2, -6, -3, -12, '#c2a070', 2.2); line(ctx, 2, -6, 3.5, -11, '#c2a070', 2.2);
    circ(ctx, -3, -12.5, 1.7); ctx.fillStyle = '#ff5a3c'; ctx.fill();
    circ(ctx, 3.6, -11.5, 1.7); ctx.fillStyle = '#ff5a3c'; ctx.fill();
    ctx.restore();
    // 머리: 불꽃 도깨비
    ell(ctx, hx, -46, 15.5, 14); fi(ctx, '#ff6a45');
    // 뾰족 귀
    poly(ctx, [[hx - 12, -50], [hx - 24, -54], [hx - 13, -42]]); fi(ctx, '#ff6a45', 3);
    poly(ctx, [[hx + 12, -50], [hx + 24, -54], [hx + 13, -42]]); fi(ctx, '#ff6a45', 3);
    poly(ctx, [[hx - 14, -49], [hx - 20, -52], [hx - 14, -45]]); ctx.fillStyle = '#ffb36b'; ctx.fill();
    poly(ctx, [[hx + 14, -49], [hx + 20, -52], [hx + 14, -45]]); ctx.fillStyle = '#ffb36b'; ctx.fill();
    // 불꽃 머리카락 (레이어)
    var j = Math.sin(o.t * 10) * 1.6;
    poly(ctx, [[hx - 12, -55], [hx - 7, -69], [hx - 2 + j, -60], [hx + 1, -76], [hx + 5 - j, -61], [hx + 10, -70], [hx + 12, -55]]); fi(ctx, '#ff9a2e', 3);
    poly(ctx, [[hx - 6, -57], [hx - 2, -67], [hx + 0.5, -60], [hx + 3.5, -70 + j * 0.4], [hx + 6, -58]]); ctx.fillStyle = '#ffe14a'; ctx.fill();
    // 노란 눈 (사나운)
    poly(ctx, [[hx - 11.5, -49], [hx - 3, -46.5], [hx - 4, -41.5], [hx - 10, -43]]); fi(ctx, '#ffe14a', 2.4);
    poly(ctx, [[hx + 11.5, -49], [hx + 3, -46.5], [hx + 4, -41.5], [hx + 10, -43]]); fi(ctx, '#ffe14a', 2.4);
    ell(ctx, hx - 7, -45.2, 1.2, 2.4, 0.25); ctx.fillStyle = INK; ctx.fill();
    ell(ctx, hx + 7, -45.2, 1.2, 2.4, -0.25); ctx.fillStyle = INK; ctx.fill();
    line(ctx, hx - 12, -52, hx - 3, -50, INK, 2.8); line(ctx, hx + 12, -52, hx + 3, -50, INK, 2.8);
    // 씩 웃는 입 + 뾰족 이
    poly(ctx, [[hx - 8, -40.5], [hx + 8, -40.5], [hx + 5, -36], [hx - 5, -36]]); fi(ctx, '#5a1a14', 2.4);
    poly(ctx, [[hx - 4.5, -40.5], [hx - 2.5, -38], [hx - 0.5, -40.5]]); ctx.fillStyle = '#fff'; ctx.fill();
    poly(ctx, [[hx + 2, -40.5], [hx + 4, -38], [hx + 6, -40.5]]); ctx.fillStyle = '#fff'; ctx.fill();
    // 무기: 손끝 불꽃 공 (회전)
    ctx.save();
    ctx.translate(flip * 9, -26); ctx.rotate(o.aim); ctx.translate(-o.atk * 4, 0);
    circ(ctx, 0, 0, 5.4); fi(ctx, '#ff6a45');
    circ(ctx, 18, 0, 11.5 + Math.sin(o.t * 22) * 1.2); ctx.fillStyle = 'rgba(255,154,46,.32)'; ctx.fill();
    circ(ctx, 18, 0, 7.4 + Math.sin(o.t * 24) * 0.9); fi(ctx, '#ff9a2e', 2.6);
    circ(ctx, 18, 0, 4.2); ctx.fillStyle = '#ffe14a'; ctx.fill();
    circ(ctx, 17, -0.6, 2); ctx.fillStyle = '#fff8d0'; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 10: 베이스 ----------
  function drawBass(ctx, o) {
    var flip = Math.cos(o.aim) < 0 ? -1 : 1, sw = Math.sin(o.phase) * 5 * o.walk, hx = flip * 2;
    // 긴 토끼 귀 (뒤)
    ctx.save(); ctx.rotate(-0.1 * flip);
    ell(ctx, hx - 9, -74, 5.6, 17, -0.14); fi(ctx, '#8a5cd6', 3);
    ell(ctx, hx - 9, -74, 2.6, 11, -0.14); ctx.fillStyle = NEON.lime; ctx.fill();
    ell(ctx, hx + 9, -73, 5.6, 17, 0.16); fi(ctx, '#8a5cd6', 3);
    ell(ctx, hx + 9, -73, 2.6, 11, 0.16); ctx.fillStyle = NEON.lime; ctx.fill();
    ctx.restore();
    // 다리 + 스니커즈
    rr(ctx, -11.5, -16, 9.5, 11, 4); fi(ctx, '#3f2f6b');
    rr(ctx, 2, -16, 9.5, 11, 4); fi(ctx, '#3f2f6b');
    sneaker(ctx, -7.5 + sw * 0.4, -3.3, '#e9e2ff', NEON.lime);
    sneaker(ctx, 7.5 - sw * 0.4, -3.3, '#e9e2ff', NEON.magenta);
    // 후디 몸통
    rr(ctx, -15.5, -39, 31, 26, 9); fi(ctx, '#7a4fd0');
    line(ctx, 0, -37, 0, -15, '#4a2f8a', 2.2);
    // 민트 후디 스트링 + 그래피티
    line(ctx, hx - 4, -36, hx - 5, -28, NEON.lime, 2.2); line(ctx, hx + 4, -36, hx + 5, -28, NEON.lime, 2.2);
    rr(ctx, -15.5, -20, 31, 4, 2); fi(ctx, NEON.magenta, 2.4);
    // 머리
    ell(ctx, hx, -48, 16, 15); fi(ctx, '#8f63dd');
    // 민트/라벤더 주둥이
    ell(ctx, hx, -42, 8.5, 6); ctx.fillStyle = '#d7c4ff'; ctx.fill();
    poly(ctx, [[hx - 2.4, -45.6], [hx + 2.4, -45.6], [hx, -43.2]]); fi(ctx, '#ff7ac2', 2.2);
    // 신난 ^^ 눈
    ctx.beginPath(); ctx.arc(hx - 6.5, -49, 4, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(hx + 6.5, -49, 4, Math.PI * 1.1, Math.PI * 1.9); ctx.strokeStyle = INK; ctx.lineWidth = 2.8; ctx.lineCap = 'round'; ctx.stroke();
    // 앞니 + 입
    line(ctx, hx, -43.4, hx, -41.2, INK, 1.8);
    rr(ctx, hx - 3.4, -41, 3.1, 3.6, 1); fi(ctx, '#fff', 1.6);
    rr(ctx, hx + 0.4, -41, 3.1, 3.6, 1); fi(ctx, '#fff', 1.6);
    // 볼터치
    ell(ctx, hx - 11, -44.5, 2.8, 1.8); ctx.fillStyle = 'rgba(255,90,190,.45)'; ctx.fill();
    ell(ctx, hx + 11, -44.5, 2.8, 1.8); ctx.fillStyle = 'rgba(255,90,190,.45)'; ctx.fill();
    // 헤드폰 밴드 + 컵
    ctx.beginPath(); ctx.arc(hx, -52, 17.5, Math.PI * 1.05, Math.PI * 1.95); ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(hx, -52, 17.5, Math.PI * 1.05, Math.PI * 1.95); ctx.strokeStyle = '#3a2f5a'; ctx.lineWidth = 3.4; ctx.lineCap = 'round'; ctx.stroke();
    // LED 민트 포인트 (밴드 위)
    ctx.beginPath(); ctx.arc(hx, -52, 17.5, Math.PI * 1.32, Math.PI * 1.68); ctx.strokeStyle = NEON.lime; ctx.lineWidth = 2.2; ctx.lineCap = 'round'; ctx.stroke();
    circ(ctx, hx - 17, -49, 8); fi(ctx, '#2b2f3a', 3);
    circ(ctx, hx - 17, -49, 4.6); fi(ctx, NEON.magenta, 2); circ(ctx, hx - 17, -49, 2); ctx.fillStyle = NEON.lime; ctx.fill();
    circ(ctx, hx + 17, -49, 8); fi(ctx, '#2b2f3a', 3);
    circ(ctx, hx + 17, -49, 4.6); fi(ctx, NEON.magenta, 2); circ(ctx, hx + 17, -49, 2); ctx.fillStyle = NEON.lime; ctx.fill();
    // 무기: 붐박스 (앞쪽 어깨에 매고 조준 방향으로 기울임)
    ctx.save();
    ctx.translate(flip * 15, -27); ctx.rotate(o.aim * 0.28 + (flip < 0 ? Math.PI : 0) * 0.0);
    var pulse = 1 + (o.atk > 0 ? Math.sin(o.atk * Math.PI) * 0.14 : Math.sin(o.t * 4) * 0.02);
    ctx.scale(pulse, pulse);
    ctx.translate(-10, -2);
    // 손잡이
    ctx.beginPath(); ctx.arc(0, -9, 9, Math.PI, 0); ctx.strokeStyle = INK; ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.stroke();
    ctx.beginPath(); ctx.arc(0, -9, 9, Math.PI, 0); ctx.strokeStyle = '#5c5f70'; ctx.lineWidth = 2.4; ctx.stroke();
    rr(ctx, -15, -9, 30, 19, 4); fi(ctx, '#5c5f70', 3);
    rr(ctx, -12, -6, 24, 4, 2); ctx.fillStyle = '#2b2f3a'; ctx.fill();
    circ(ctx, -7, 2.5, 5.4); fi(ctx, '#2b2f3a', 2.2); circ(ctx, -7, 2.5, 3.2); fi(ctx, NEON.magenta, 1.8); circ(ctx, -7, 2.5, 1.2); ctx.fillStyle = NEON.lime; ctx.fill();
    circ(ctx, 7, 2.5, 5.4); fi(ctx, '#2b2f3a', 2.2); circ(ctx, 7, 2.5, 3.2); fi(ctx, NEON.magenta, 1.8); circ(ctx, 7, 2.5, 1.2); ctx.fillStyle = NEON.lime; ctx.fill();
    rr(ctx, -11, -8.5, 22, 2, 1); ctx.fillStyle = NEON.lime; ctx.fill();
    ctx.restore();
  }

  // ---------- 캐릭터 데이터 10종 ----------
  var HEROES = [
    {
      id: 'brick', imgFull: 'assets/heroes/brick_full.webp', imgIcon: 'assets/heroes/brick_icon.webp', name: '브릭', en: 'BRICK', role: '탱커', roleColor: '#3d8bff', tag: '정비공 로봇곰',
      hp: 4600, speed: 198, reload: 1.55, range: 155,
      atkName: '렌치 충격파', atk: '근접 부채꼴 렌치 3연타 (광역)',
      ultName: '강철 돌진', ult: '전방 돌진 후 바닥 강타 · 광역 스턴+넉백',
      ui: ['#2c6aa8', '#66b6ef'], projColor: '#ffd27a', draw: drawBrick
    },
    {
      id: 'nox', imgFull: 'assets/heroes/nox_full.webp', imgIcon: 'assets/heroes/nox_icon.webp', name: '녹스', en: 'NOX', role: '암살자', roleColor: '#b45cff', tag: '후드 고양이 닌자',
      hp: 2700, speed: 252, reload: 1.05, range: 300,
      atkName: '부메랑 수리검', atk: '나갔다 돌아오는 수리검 2연발',
      ultName: '그림자 습격', ult: '은신+고속 대시 · 다음 첫 공격 2배 치명타',
      ui: ['#1d2c5c', '#39c7e8'], projColor: '#6ff6ff', draw: drawNox
    },
    {
      id: 'morta', imgFull: 'assets/heroes/morta_full.webp', imgIcon: 'assets/heroes/morta_icon.webp', name: '모르타', en: 'MORTA', role: '투척', roleColor: '#ff8a2a', tag: '폭탄 대포 멘 너구리',
      hp: 3000, speed: 218, reload: 1.9, range: 430,
      atkName: '포물선 폭탄', atk: '벽을 넘는 포물선 폭탄 (착지 표시 링)',
      ultName: '특대 폭탄', ult: '2.5초 뒤 8갈래 파편이 튀는 특대 폭탄',
      ui: ['#8a4a1c', '#ff9d4a'], projColor: '#ff9d3c', draw: drawMorta
    },
    {
      id: 'jet', imgFull: 'assets/heroes/jet_full.webp', imgIcon: 'assets/heroes/jet_icon.webp', name: '제트', en: 'JET', role: '원딜', roleColor: '#ffc832', tag: '고글 쓴 배달 오리',
      hp: 2500, speed: 236, reload: 1.15, range: 380,
      atkName: '물방울 펄스', atk: '탄속 빠른 4점사 물방울',
      ultName: '오버드라이브', ult: '5초간 연사·탄창 회복·이동속도 대폭 업',
      ui: ['#1f5fa8', '#5fd0ff'], projColor: '#7fe4ff', draw: drawJet
    },
    {
      id: 'veil', imgFull: 'assets/heroes/veil_full.webp', imgIcon: 'assets/heroes/veil_icon.webp', name: '베일', en: 'VEIL', role: '저격', roleColor: '#b6c2d8', tag: '우산 든 무표정 여우',
      hp: 2400, speed: 218, reload: 2.0, range: 760,
      atkName: '거리 비례 관통탄', atk: '멀수록 강한 직선 관통탄 (근접 약함)',
      ultName: '레일샷', ult: '0.7초 조준선 뒤 맵 끝까지 뚫는 레일샷',
      ui: ['#3a2c56', '#9a7fd0'], projColor: '#ffe07a', draw: drawVeil
    },
    {
      id: 'miso', imgFull: 'assets/heroes/miso_full.webp', imgIcon: 'assets/heroes/miso_icon.webp', name: '미소', en: 'MISO', role: '힐러', roleColor: '#3ddc97', tag: '냄비뚜껑 병아리 셰프',
      hp: 3000, speed: 230, reload: 1.45, range: 280,
      atkName: '국물 파동', atk: '적에겐 데미지 · 아군에겐 체력 회복',
      ultName: '따끈한 국물', ult: '4초 지속 회복 장판 (+약한 이속 버프)',
      ui: ['#b88a2a', '#7fe6c0'], projColor: '#ffe9a0', draw: drawMiso
    },
    {
      id: 'volt', imgFull: 'assets/heroes/volt_full.webp', imgIcon: 'assets/heroes/volt_icon.webp', name: '볼트', en: 'VOLT', role: '제어', roleColor: '#2fd0ff', tag: '자석 배낭 발명가',
      hp: 2700, speed: 232, reload: 1.25, range: 540,
      atkName: '전기 구슬', atk: '벽에 1회 반사되는 전기 구슬',
      ultName: '자석 블랙홀', ult: '주변 적을 끌어당겨 1초 속박',
      ui: ['#1f62c8', '#ffe14a'], projColor: '#ffe14a', draw: drawVolt
    },
    {
      id: 'tusk', imgFull: 'assets/heroes/tusk_full.webp', imgIcon: 'assets/heroes/tusk_icon.webp', name: '터스크', en: 'TUSK', role: '브루저', roleColor: '#ff5a4e', tag: '프라이팬 멧돼지',
      hp: 4200, speed: 212, reload: 1.55, range: 130,
      atkName: '프라이팬 강타', atk: '묵직한 전방 근접 2연타 (넉백)',
      ultName: '철벽 돌진', ult: '보호막을 켜고 상자를 부수며 돌진',
      ui: ['#7a2a22', '#d9694e'], projColor: '#ffb199', draw: drawTusk
    },
    {
      id: 'imp', imgFull: 'assets/heroes/imp_full.webp', imgIcon: 'assets/heroes/imp_icon.webp', name: '임프', en: 'IMP', role: '소환', roleColor: '#ff7a59', tag: '성냥갑 꼬마 불꽃 도깨비',
      hp: 2500, speed: 240, reload: 1.25, range: 310,
      atkName: '불씨 산탄', atk: '작은 불씨 3갈래 부채꼴 산탄',
      ultName: '불꽃 인형', ult: '적을 추적해 터지는 불꽃 인형 2마리 소환',
      ui: ['#9a2f22', '#ff9a4a'], projColor: '#ff9a2e', draw: drawImp
    },
    {
      id: 'bass', imgFull: 'assets/heroes/bass_full.webp', imgIcon: 'assets/heroes/bass_icon.webp', name: '베이스', en: 'BASS', role: '중거리', roleColor: '#ff4fd8', tag: '헤드셋 DJ 토끼',
      hp: 3200, speed: 222, reload: 1.45, range: 360,
      atkName: '음파 링', atk: '맞으면 인접 적에게 2번 더 튕기는 음파',
      ultName: '저음 폭풍', ult: '넓은 부채꼴 저음으로 강하게 밀어냄',
      ui: ['#5a2f9a', '#ff5ad8'], projColor: '#5cffc0', draw: drawBass
    }
  ];

  // ---------- 포트레이트 래퍼 ----------
  function drawPortrait(ctx, def, size, t) {
    var s = size / 92;
    ctx.save();
    ctx.translate(size / 2, size * 0.93);
    ctx.scale(s, s);
    ctx.rotate(Math.sin((t || 0) * 1.6) * 0.02);
    def.draw(ctx, { t: t || 0, phase: 0, walk: 0, aim: 0.55, atk: 0, ultK: 0, hurt: 0 });
    ctx.restore();
  }

  // 포트레이트 캔버스 캐시 (HUD·그리드용)
  var portraitCache = {};
  function getPortrait(def, size) {
    size = size || 96;
    var key = def.id + '_' + size;
    if (portraitCache[key]) return portraitCache[key];
    var c = document.createElement('canvas');
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(size * dpr); c.height = Math.round(size * dpr);
    var x = c.getContext('2d');
    x.scale(dpr, dpr);
    drawPortrait(x, def, size, 0);
    portraitCache[key] = c;
    return c;
  }

  // ---------- 인게임 스프라이트 캐시 ----------
  // 로비 WebP 아트(512)를 시작 시 한 번만 디코드해 캔버스(외곽선·흰 실루엣 포함)로 보관.
  // 인게임에서는 캐시 캔버스를 drawImage 한 번으로 그려서 프레임 부담이 없다.
  var SPR_RES = 384;
  var SPR_K = SPR_RES / 512;
  var SPR_ANCHOR_X = 256 * SPR_K;
  var SPR_ANCHOR_Y = 504 * SPR_K;
  var SPR_BBOX_H = 496 * SPR_K;
  var spriteTints = {};

  function makeSilhouette(srcCv, color) {
    var c = document.createElement('canvas'); c.width = srcCv.width; c.height = srcCv.height;
    var x = c.getContext('2d');
    x.drawImage(srcCv, 0, 0);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = 'source-over';
    return c;
  }
  function buildHeroSprite(h, img) {
    var c = document.createElement('canvas'); c.width = SPR_RES; c.height = SPR_RES;
    var x = c.getContext('2d');
    x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, SPR_RES, SPR_RES);
    var sil = makeSilhouette(c, '#141b28');
    var out = document.createElement('canvas'); out.width = SPR_RES; out.height = SPR_RES;
    var o = out.getContext('2d');
    var ow = 8;
    for (var i = 0; i < 16; i++) {
      var a = i * Math.PI / 8, dd = (i % 2 === 0) ? ow : ow * 0.72;
      o.drawImage(sil, Math.cos(a) * dd, Math.sin(a) * dd);
    }
    o.drawImage(sil, 0, 0);
    o.drawImage(c, 0, 0);
    h._spr = {
      cv: out, white: makeSilhouette(c, '#ffffff'), alpha: c,
      anchorX: SPR_ANCHOR_X, anchorY: SPR_ANCHOR_Y, bboxH: SPR_BBOX_H, ready: true
    };
  }
  function getSpriteTint(h, color) {
    if (!h._spr || !h._spr.ready) return null;
    var key = h.id + '|' + color;
    if (!spriteTints[key]) spriteTints[key] = makeSilhouette(h._spr.alpha, color);
    return spriteTints[key];
  }
  function preloadSprites() {
    for (var i = 0; i < HEROES.length; i++) {
      (function (h) {
        var img = new Image();
        img.decoding = 'async';
        img.onload = function () {
          try { buildHeroSprite(h, img); } catch (e) { }
          if (window.PB && window.PB.Sprites && window.PB.Sprites.onReady) { try { window.PB.Sprites.onReady(h); } catch (e) { } }
        };
        img.src = h.imgFull;
      })(HEROES[i]);
    }
  }

  window.PB = window.PB || {};
  window.PB.HEROES = HEROES;
  window.PB.HERO_BY_ID = {};
  HEROES.forEach(function (h, i) { h.index = i; window.PB.HERO_BY_ID[h.id] = h; });
  window.PB.INK = INK; window.PB.NEON = NEON;
  window.PB.Art = {
    ink: ink, fi: fi, circ: circ, ell: ell, rr: rr, poly: poly, line: line, shine: shine,
    eyeGlow: eyeGlow, flameShape: flameShape, drawPortrait: drawPortrait, getPortrait: getPortrait
  };
  window.PB.Sprites = { preload: preloadSprites, tint: getSpriteTint, onReady: null };
  preloadSprites();
})();
