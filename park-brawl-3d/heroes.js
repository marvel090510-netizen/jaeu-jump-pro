/* 파크 브롤 3D ⚡ — heroes.js
 * HeroModelFactory: 3D 저폴리 토이 스타일 플레이어블 4종(brick / nox / morta / veil)을
 * 전부 코드로 절차 조형한다. (AI 이미지 0장, 외부 모델 파일 0개)
 *
 * 추후 Hyper3D / Blender 로 만든 .glb 로 1:1 교체하기 쉽도록
 *   HeroModelFactory.build(id) → rig { group, muzzle, setFlash(k), setOpacity(o), update(dt, st) }
 * 인터페이스 하나만 game.js 가 의존한다.
 */
(function () {
  'use strict';
  var T = window.THREE;
  var WHITE = new T.Color(0xffffff);

  // ---------- 팔레트 ----------
  var C = {
    sand: 0xf0c488, sandDark: 0xd99a5c,
    steelBlue: 0x3f7fd6, steelDark: 0x27478c, steelLight: 0xc4d8f0,
    brass: 0xe8a83a, brassDark: 0xb97822, navy: 0x233068,
    cyan: 0x45e2ff, cyanGlow: 0x7af0ff,
    plum: 0x56307e, plumDark: 0x3a1f58, silver: 0xd9e0ee,
    orange: 0xf2892e, orangeDark: 0xcc6a1c, brown: 0x7a4a2a, cream: 0xffe3bb,
    ink: 0x232228, wood: 0xc98a4e, woodDark: 0x8a5a2e
  };

  // ---------- 메타 (UI·HUD 공용) ----------
  var HERO_META = {
    brick: { name: '브릭', en: 'BRICK', role: '탱커', emoji: '🤖', color: '#3f8cff', accent: '#ffbf3a',
      tag: '강철 블루 로봇곰', atk: '거대 렌치 충격파', ult: '돌진 강타 · 스턴', hp: 1250 },
    nox:   { name: '녹스', en: 'NOX', role: '암살자', emoji: '🐱', color: '#3b4cc0', accent: '#45e2ff',
      tag: '네이비 고양이 닌자', atk: '부메랑 수리검 2연발', ult: '은신 고속 대시', hp: 760 },
    morta: { name: '모르타', en: 'MORTA', role: '투척', emoji: '🦝', color: '#f2892e', accent: '#ffd24a',
      tag: '오렌지 너구리 폭탄포수', atk: '포물선 3D 폭탄', ult: '특대 폭탄 8분열', hp: 920 },
    veil:  { name: '베일', en: 'VEIL', role: '저격', emoji: '🦊', color: '#6b3fa0', accent: '#d9e0ee',
      tag: '다크 플럼 여우 저격수', atk: '거리 비례 저격탄', ult: '관통 레일샷', hp: 680 },
    jet:   { name: '제트', en: 'JET', role: '원딜', emoji: '🦆', color: '#2f8fe0', accent: '#ffd84a',
      tag: '고글 쓴 배달 오리', atk: '초고속 물방울 4점사', ult: '오버드라이브 폭주', hp: 820 },
    miso:  { name: '미소', en: 'MISO', role: '힐러', emoji: '🐤', color: '#3ddc97', accent: '#ffe9a0',
      tag: '냄비뚜껑 병아리 셰프', atk: '국물 파동 (피해+회복)', ult: '따끈한 국물 힐 장판', hp: 1050 },
    volt:  { name: '볼트', en: 'VOLT', role: '제어', emoji: '🧲', color: '#2fd0ff', accent: '#ffe14a',
      tag: '자석 배낭 발명가', atk: '벽 반사 전기 구슬', ult: '자석 블랙홀 속박', hp: 900 },
    imp:   { name: '임프', en: 'IMP', role: '소환', emoji: '👹', color: '#ff7a59', accent: '#ffe14a',
      tag: '성냥갑 꼬마 불꽃 도깨비', atk: '불씨 3갈래 산탄', ult: '불꽃 인형 2마리 소환', hp: 780 }
  };

  // ---------- 재질/메시 헬퍼 ----------
  function mkMat(color, o) {
    o = o || {};
    var p = { color: color };
    if (o.emissive !== undefined) { p.emissive = o.emissive; p.emissiveIntensity = o.ei !== undefined ? o.ei : 1; }
    if (o.flat) p.flatShading = true;
    if (o.opacity !== undefined) { p.transparent = true; p.opacity = o.opacity; }
    var m = new T.MeshLambertMaterial(p);
    m.userData.baseEmissive = new T.Color(o.emissive !== undefined ? o.emissive : 0x000000);
    m.userData.baseEi = o.ei !== undefined ? o.ei : 1;
    m.userData.baseOpacity = o.opacity !== undefined ? o.opacity : 1;
    return m;
  }
  function P(parent, geo, mat, x, y, z) {
    var m = new T.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    parent.add(m);
    return m;
  }
  function SPH(r, ws, hs) { return new T.SphereGeometry(r, ws || 12, hs || 9); }
  function BOX(w, h, d) { return new T.BoxGeometry(w, h, d); }
  function CYL(rt, rb, h, seg) { return new T.CylinderGeometry(rt, rb, h, seg || 12); }
  function CONE(r, h, seg) { return new T.ConeGeometry(r, h, seg || 10); }
  function TOR(R, tube, rs, ts, arc) { return new T.TorusGeometry(R, tube, rs || 8, ts || 16, arc || Math.PI * 2); }

  function Rig(id) {
    this.id = id;
    this.group = new T.Group();
    this.vis = new T.Group();      // 상하 바운스/기울기
    this.group.add(this.vis);
    this.mats = [];
    this.muzzle = new T.Object3D();
    this.flash = 0;
    this.opacity = 1;
    this._t = 0;
  }
  Rig.prototype.track = function (m) { this.mats.push(m); return m; };
  Rig.prototype.setFlash = function (k) {
    this.flash = k;
    for (var i = 0; i < this.mats.length; i++) {
      var m = this.mats[i], u = m.userData;
      m.emissive.copy(u.baseEmissive).lerp(WHITE, k * 0.4);
      m.emissiveIntensity = u.baseEi + k * 0.24;
    }
  };
  Rig.prototype.setOpacity = function (o) {
    if (Math.abs(o - this.opacity) < 0.01) return;
    this.opacity = o;
    for (var i = 0; i < this.mats.length; i++) {
      var m = this.mats[i], u = m.userData;
      m.transparent = o < 0.995 || u.baseOpacity < 1;
      m.opacity = u.baseOpacity * o;
      m.depthWrite = o > 0.55;
    }
  };

  // ============================================================
  //  BRICK — 로봇곰 (강철 블루 + 황동) + 거대 3D 렌치
  // ============================================================
  function buildBrick() {
    var r = new Rig('brick');
    var v = r.vis;
    var mBlue = r.track(mkMat(C.steelBlue));
    var mBlueD = r.track(mkMat(C.steelDark));
    var mLight = r.track(mkMat(C.steelLight));
    var mBrass = r.track(mkMat(C.brass));
    var mBrassD = r.track(mkMat(C.brassDark));
    var mGlow = r.track(mkMat(0x2fd0ff, { emissive: 0x46e4ff, ei: 1.0 }));
    var mEye = r.track(mkMat(0xffe27a, { emissive: 0xffd44a, ei: 0.95 }));
    var mInk = r.track(mkMat(C.ink));

    // --- 하체 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.24, 0.42, 0); legR.position.set(0.24, 0.42, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.17, 0.19, 0.3, 10), mBlueD, 0, -0.16, 0);
      var foot = P(g, BOX(0.38, 0.18, 0.5), mBrass, 0, -0.32, 0.07);
      foot.geometry = new T.BoxGeometry(0.38, 0.18, 0.5);
      P(g, BOX(0.4, 0.05, 0.52), mBrassD, 0, -0.4, 0.07);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.82, 0); v.add(body);
    var torso = P(body, SPH(0.5, 14, 11), mBlue, 0, 0, 0); torso.scale.set(1.0, 1.02, 0.86);
    var belly = P(body, SPH(0.4, 12, 9), mLight, 0, -0.04, 0.18); belly.scale.set(0.86, 0.9, 0.55);
    // 가슴 황동 원판 + 발광 코어
    var plate = P(body, CYL(0.24, 0.24, 0.08, 16), mBrass, 0, 0.1, 0.4); plate.rotation.x = Math.PI / 2;
    var ring = P(body, TOR(0.21, 0.045, 8, 18), mBrassD, 0, 0.1, 0.46);
    var core = P(body, CYL(0.14, 0.14, 0.06, 14), mGlow, 0, 0.1, 0.45); core.rotation.x = Math.PI / 2;
    // 등 뒤 보일러 탱크 + 굴뚝
    var tank = P(body, CYL(0.19, 0.19, 0.5, 12), mBrassD, 0, 0.02, -0.4); tank.rotation.z = Math.PI / 2;
    P(body, SPH(0.2, 10, 8), mBrass, 0.22, 0.02, -0.4);
    P(body, SPH(0.2, 10, 8), mBrass, -0.22, 0.02, -0.4);
    var pipe = P(body, CYL(0.055, 0.055, 0.34, 8), mLight, -0.14, 0.3, -0.42); pipe.rotation.z = 0.3;
    var pipeTop = P(body, CYL(0.08, 0.08, 0.07, 8), mBrass, -0.2, 0.46, -0.42);
    // 리벳
    for (var i = 0; i < 4; i++) {
      P(body, SPH(0.035, 6, 5), mBrassD, -0.3 + i * 0.2, -0.24, 0.36);
    }

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.42, 0.02); v.add(head);
    var skull = P(head, SPH(0.43, 14, 11), mBlue, 0, 0, 0); skull.scale.set(1.02, 0.92, 0.95);
    // 곰 귀 (원판)
    [-1, 1].forEach(function (s) {
      var ear = P(head, SPH(0.17, 10, 8), mBlue, s * 0.31, 0.34, -0.03); ear.scale.set(1, 1, 0.55);
      var earIn = P(head, SPH(0.1, 8, 6), mBrass, s * 0.31, 0.34, 0.04); earIn.scale.set(1, 1, 0.5);
    });
    // 얼굴판 + 주둥이
    var face = P(head, SPH(0.34, 12, 9), mLight, 0, -0.06, 0.2); face.scale.set(1.0, 0.8, 0.62);
    var snout = P(head, BOX(0.34, 0.2, 0.2), mLight, 0, -0.11, 0.38);
    P(head, SPH(0.08, 8, 6), mInk, 0, -0.05, 0.48);
    // 눈 (노란 발광)
    [-1, 1].forEach(function (s) {
      P(head, SPH(0.085, 10, 8), mEye, s * 0.165, 0.1, 0.37);
      var brow = P(head, BOX(0.2, 0.055, 0.07), mBrassD, s * 0.17, 0.245, 0.36); brow.rotation.z = s * -0.16;
    });
    // 이마 볼트 + 뺨 리벳
    P(head, CYL(0.06, 0.06, 0.06, 8), mBrass, 0, 0.36, 0.2);
    // 안테나
    var ant = P(head, CYL(0.025, 0.025, 0.24, 6), mLight, 0.18, 0.47, -0.08); ant.rotation.z = -0.25;
    P(head, SPH(0.06, 8, 6), mGlow, 0.23, 0.6, -0.08);

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.56, 1.02, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.56, 1.02, 0); v.add(armR);
    [armL, armR].forEach(function (g, idx) {
      P(g, SPH(0.21, 10, 8), mBrass, 0, 0.02, 0);              // 어깨 황동 캡
      P(g, CYL(0.14, 0.15, 0.38, 10), mBlue, 0, -0.22, 0);
      P(g, SPH(0.19, 10, 8), mBlueD, 0, -0.46, 0.02);           // 주먹
      P(g, TOR(0.16, 0.04, 6, 12), mBrassD, 0, -0.36, 0);
    });

    // --- 거대 렌치 (오른팔) ---
    var wrench = new T.Group(); wrench.position.set(0, -0.48, 0.08); armR.add(wrench);
    var grip = P(wrench, CYL(0.075, 0.075, 0.34, 10), mBrassD, 0, 0, 0); grip.rotation.x = Math.PI / 2;
    var shaft = P(wrench, CYL(0.065, 0.08, 0.86, 10), mLight, 0, 0, 0.52); shaft.rotation.x = Math.PI / 2;
    var collar = P(wrench, TOR(0.1, 0.045, 6, 12), mBrass, 0, 0, 0.26); collar.rotation.y = 0;
    // 머리: 양쪽 집게 + 베이스
    P(wrench, BOX(0.42, 0.16, 0.2), mBrass, 0, 0, 0.98);
    var jawA = P(wrench, BOX(0.17, 0.15, 0.36), mBrass, 0.2, 0, 1.19); jawA.rotation.y = -0.32;
    var jawB = P(wrench, BOX(0.17, 0.15, 0.36), mBrass, -0.2, 0, 1.19); jawB.rotation.y = 0.32;
    var nut = P(wrench, CYL(0.1, 0.1, 0.18, 6), mGlow, 0, 0, 1.0);

    // muzzle (렌치 머리 끝)
    r.muzzle.position.set(0, -0.48, 1.2); armR.add(r.muzzle);

    // --- 애니메이션 ---
    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.4), atk = st.atk, ult = st.ult;
      var sweep = Math.sin(t * 8.5) * sp;
      v.position.y = Math.abs(Math.sin(t * 8.5)) * 0.07 * sp + Math.sin(t * 2.1) * 0.022;
      v.rotation.x = sp * 0.10;
      v.rotation.z = sweep * 0.055;
      v.rotation.y = 0;
      legL.rotation.x = sweep * 0.7; legR.rotation.x = -sweep * 0.7;
      armL.rotation.x = -sweep * 0.55; armL.rotation.z = -0.12;
      armL.rotation.z = 0;
      armR.rotation.x = sweep * 0.25; armR.rotation.z = 0;
      head.rotation.x = Math.sin(t * 2.1 + 0.5) * 0.03 - sp * 0.05;
      head.rotation.y = Math.sin(t * 1.3) * 0.06;
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.18; }
      else head.rotation.z = 0;

      if (atk >= 0) {
        var a;
        if (atk < 0.3) a = easeOut(atk / 0.3) * 1.85;
        else if (atk < 0.56) a = 1.85 - easeIn((atk - 0.3) / 0.26) * 3.7;
        else a = -1.85 + easeOut((atk - 0.56) / 0.44) * 1.85;
        armR.rotation.x = a;
        armR.rotation.z = -0.25 * Math.sin(Math.min(1, atk / 0.5) * Math.PI);
        v.rotation.y = Math.sin(atk * Math.PI) * -0.42;
        v.rotation.x = sp * 0.1 + 0.08 * Math.sin(atk * Math.PI);
        legL.rotation.x = 0.25; legR.rotation.x = -0.25;
      }
      if (ult >= 0) {
        if (ult < 0.42) { // 돌진 자세
          var k = ult / 0.42;
          v.rotation.x = 0.42; armR.rotation.x = 1.4; armL.rotation.x = 1.4;
          v.position.y = Math.abs(Math.sin(k * Math.PI * 2)) * 0.12;
        } else if (ult < 0.62) { // 강타
          var k2 = (ult - 0.42) / 0.2;
          v.rotation.x = 0.42 - k2 * 0.42;
          var arms = -2.6 + easeIn(k2) * 2.2;
          armR.rotation.x = arms; armL.rotation.x = arms;
          v.position.y = -0.1 * Math.sin(k2 * Math.PI);
        } else {
          var k3 = (ult - 0.62) / 0.38;
          armR.rotation.x = -0.4 + k3 * 0.4; armL.rotation.x = -0.4 + k3 * 0.4;
          v.rotation.x = 0.1 * (1 - k3);
          v.position.y = -0.1 * (1 - k3);
        }
      }
    };
    return compactRig(r);
  }

  // ============================================================
  //  NOX — 고양이 닌자 (네이비 + 시안) + 부메랑 수리검
  // ============================================================
  function buildNox() {
    var r = new Rig('nox');
    var v = r.vis;
    var mNavy = r.track(mkMat(C.navy));
    var mNavyD = r.track(mkMat(0x141b42));
    var mNavyL = r.track(mkMat(0x35479c));
    var mCyan = r.track(mkMat(C.cyan, { emissive: 0x2fd8ff, ei: 0.45 }));
    var mCyanHot = r.track(mkMat(0xa8fbff, { emissive: 0x66f2ff, ei: 1.0 }));
    var mSilver = r.track(mkMat(C.silver));
    var mInk = r.track(mkMat(C.ink));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.18, 0.36, 0); legR.position.set(0.18, 0.36, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.115, 0.13, 0.3, 10), mNavyD, 0, -0.15, 0);
      P(g, BOX(0.25, 0.13, 0.36), mCyan, 0, -0.3, 0.06);
      P(g, BOX(0.26, 0.04, 0.38), mNavyD, 0, -0.37, 0.06);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.78, 0); v.add(body);
    var torso = P(body, SPH(0.37, 12, 10), mNavy, 0, 0, 0); torso.scale.set(0.95, 1.12, 0.82);
    var belt = P(body, TOR(0.3, 0.055, 8, 16), mCyan, 0, -0.24, 0); belt.rotation.x = Math.PI / 2;
    P(body, BOX(0.16, 0.16, 0.06), mSilver, 0, -0.24, 0.29);
    // 등 뒤 표창 주머니
    var bag = P(body, CYL(0.16, 0.18, 0.3, 10), mNavyD, 0, 0.02, -0.34); bag.rotation.z = Math.PI / 2;

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.24, 0.02); v.add(head);
    var skull = P(head, SPH(0.38, 14, 11), mNavy, 0, 0, 0); skull.scale.set(1.03, 0.9, 0.95);
    // 고양이 귀 (시안 안쪽)
    [-1, 1].forEach(function (s) {
      var ear = P(head, CONE(0.17, 0.36, 8), mNavy, s * 0.25, 0.4, -0.02); ear.rotation.z = -s * 0.26;
      var earIn = P(head, CONE(0.1, 0.24, 8), mCyan, s * 0.245, 0.38, 0.04); earIn.rotation.z = -s * 0.26;
      // 시안 귀 끝
      var tip = P(head, CONE(0.07, 0.14, 8), mCyanHot, s * 0.31, 0.56, -0.02); tip.rotation.z = -s * 0.26;
    });
    // 닌자 마스크 밴드
    P(head, BOX(0.5, 0.15, 0.09), mCyan, 0, 0.04, 0.315);
    [-1, 1].forEach(function (s) {
      var side = P(head, BOX(0.16, 0.14, 0.2), mCyan, s * 0.3, 0.04, 0.17); side.rotation.y = s * 0.72;
    });
    // 고양이 눈 (발광 시안 고양이눈)
    [-1, 1].forEach(function (s) {
      var eye = P(head, SPH(0.095, 10, 8), mCyanHot, s * 0.155, 0.045, 0.36); eye.scale.set(0.78, 1.22, 0.42);
      var pupil = P(head, SPH(0.045, 8, 6), mInk, s * 0.155, 0.045, 0.398); pupil.scale.set(0.42, 1.1, 0.3);
    });
    // 입 주둥이 + 코 + 수염
    var muz = P(head, SPH(0.14, 10, 8), mNavyL, 0, -0.13, 0.31); muz.scale.set(1.25, 0.8, 0.7);
    P(head, SPH(0.04, 6, 5), mCyanHot, 0, -0.09, 0.42);
    [-1, 1].forEach(function (s) {
      for (var i = 0; i < 2; i++) {
        var w = P(head, BOX(0.26, 0.016, 0.016), mSilver, s * 0.32, -0.11 - i * 0.055, 0.3);
        w.rotation.z = s * (i ? -0.2 : 0.12); w.rotation.y = s * -0.35;
      }
    });

    // --- 시안 머플러 + 나부끼는 끝자락 ---
    var scarf = P(body, TOR(0.31, 0.095, 8, 18), mCyan, 0, 0.35, 0); scarf.rotation.x = Math.PI / 2;
    var rib1 = new T.Group(); rib1.position.set(-0.16, 0.36, -0.28); body.add(rib1);
    P(rib1, BOX(0.17, 0.05, 0.62), mCyan, 0, 0, -0.3);
    P(rib1, BOX(0.13, 0.05, 0.2), mCyanHot, 0, 0, -0.68);
    var rib2 = new T.Group(); rib2.position.set(0.1, 0.36, -0.28); body.add(rib2);
    P(rib2, BOX(0.14, 0.05, 0.48), mCyan, 0, 0, -0.22);

    // --- 꼬리 ---
    var tail = new T.Group(); tail.position.set(0.02, 0.62, -0.3); v.add(tail);
    var t1 = P(tail, SPH(0.1, 8, 7), mNavy, 0, 0, -0.12);
    var t2 = P(tail, SPH(0.095, 8, 7), mNavy, 0, 0.12, -0.3);
    var t3 = P(tail, SPH(0.085, 8, 7), mNavyL, 0, 0.3, -0.4);
    var t4 = P(tail, SPH(0.075, 8, 7), mCyan, 0, 0.46, -0.42);

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.42, 0.94, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.42, 0.94, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, CYL(0.1, 0.11, 0.32, 10), mNavy, 0, -0.16, 0);
      P(g, TOR(0.105, 0.035, 6, 12), mCyan, 0, -0.26, 0);
      P(g, SPH(0.135, 10, 8), mNavyL, 0, -0.4, 0.02);
    });

    // --- 부메랑 수리검 (오른손) ---
    var shu = new T.Group(); shu.position.set(0, -0.42, 0.14); armR.add(shu);
    var bladeGeo = BOX(0.12, 0.4, 0.045);
    for (var i = 0; i < 4; i++) {
      var bl = P(shu, bladeGeo, i % 2 ? mCyanHot : mSilver, 0, 0.2, 0);
      var arm = new T.Group(); arm.add(bl); arm.rotation.z = i * Math.PI / 2;
      // pointy tip
      var tip = P(arm, CONE(0.075, 0.2, 4), mCyanHot, 0, 0.46, 0); tip.rotation.y = Math.PI / 4;
      shu.add(arm);
    }
    P(shu, CYL(0.09, 0.09, 0.07, 10), mCyan, 0, 0, 0).rotation.x = Math.PI / 2;
    P(shu, SPH(0.055, 8, 6), mSilver, 0, 0, 0.03);
    r.muzzle.position.set(0, 0.9, 0.55);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 4.2), atk = st.atk, ult = st.ult;
      var cyc = t * 12;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.06 * sp + Math.sin(t * 2.6) * 0.018 - 0.03;
      v.rotation.x = sp * 0.16 + 0.03;
      v.rotation.z = sweep * 0.05;
      v.rotation.y = Math.sin(atk * Math.PI) * 0.5;
      legL.rotation.x = sweep * 0.9; legR.rotation.x = -sweep * 0.9;
      armL.rotation.x = -sweep * 0.8; armL.rotation.z = 0.1 + Math.sin(t * 2) * 0.04;
      armR.rotation.x = sweep * 0.3; armR.rotation.z = 0;
      tail.rotation.z = Math.sin(t * 3.2) * 0.25;
      tail.rotation.x = Math.sin(t * 2.1) * 0.12;
      rib1.rotation.x = -0.35 + Math.sin(t * 6.5) * 0.22 + sp * 0.4;
      rib1.rotation.y = Math.sin(t * 5.1) * 0.25;
      rib2.rotation.x = -0.25 + Math.sin(t * 7.3 + 1) * 0.2 + sp * 0.4;
      rib2.rotation.y = Math.sin(t * 4.3 + 1) * 0.22;
      head.rotation.x = -sp * 0.06 + Math.sin(t * 2.6) * 0.025;
      head.rotation.y = Math.sin(t * 1.7) * 0.08;
      shu.rotation.z += dt * (4 + sp * 6);
      shu.scale.setScalar(1);
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.12; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;

      if (atk >= 0) {
        var a;
        if (atk < 0.28) a = easeOut(atk / 0.28) * 1.35;
        else if (atk < 0.46) a = 1.35 - easeIn((atk - 0.28) / 0.18) * 2.85;
        else a = -1.5 + easeOut((atk - 0.46) / 0.54) * 1.5;
        armR.rotation.x = a;
        armR.rotation.z = 0.2 * Math.sin(atk * Math.PI);
        shu.rotation.z += dt * 30;
        // 던지는 순간 손의 표창이 잠깐 사라졌다 다시 돈다
        var s = atk > 0.3 && atk < 0.62 ? 0.001 : 1;
        shu.scale.setScalar(s);
        v.rotation.z = sp * 0.05;
      }
      if (ult >= 0) {
        v.rotation.x = 0.42; v.rotation.z = 0;
        var k = ult < 0.3 ? ult / 0.3 : 1 - (ult - 0.3) / 0.7 * 0.4;
        v.scale.set(1 + 0.08 * k, 1 - 0.08 * k, 1 + 0.08 * k);
        armL.rotation.x = 1.2 * k; armR.rotation.x = 1.0 * k;
        rib1.rotation.x = -0.9 - k * 0.5; rib2.rotation.x = -0.8 - k * 0.5;
      } else {
        v.scale.set(1, 1, 1);
      }
    };
    return compactRig(r);
  }

  // ============================================================
  //  MORTA — 너구리 (오렌지 + 갈색) + 대형 폭탄 발사포
  // ============================================================
  function buildMorta() {
    var r = new Rig('morta');
    var v = r.vis;
    var mOrg = r.track(mkMat(C.orange));
    var mOrgD = r.track(mkMat(C.orangeDark));
    var mBrn = r.track(mkMat(C.brown));
    var mBrnD = r.track(mkMat(0x53301a));
    var mCream = r.track(mkMat(C.cream));
    var mInk = r.track(mkMat(C.ink));
    var mBand = r.track(mkMat(0xffc23d, { emissive: 0xc97a00, ei: 0.35 }));
    var mFuse = r.track(mkMat(0xfff0a0, { emissive: 0xffd84a, ei: 1.0 }));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.21, 0.36, 0); legR.position.set(0.21, 0.36, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.145, 0.16, 0.28, 10), mBrn, 0, -0.14, 0);
      P(g, BOX(0.29, 0.14, 0.4), mBrnD, 0, -0.29, 0.07);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.8, 0); v.add(body);
    var torso = P(body, SPH(0.48, 14, 11), mOrg, 0, 0, 0); torso.scale.set(1.0, 1.0, 0.88);
    var bellyPatch = P(body, SPH(0.36, 12, 9), mCream, 0, -0.06, 0.22); bellyPatch.scale.set(0.86, 0.92, 0.55);
    // 등 뒤 폭탄 가방
    var pack = P(body, BOX(0.46, 0.44, 0.24), mBrn, 0, 0.05, -0.44);
    P(body, BOX(0.48, 0.1, 0.26), mBrnD, 0, 0.2, -0.44);
    [-0.12, 0.13].forEach(function (x) {
      var b = P(body, SPH(0.13, 8, 7), mInk, x, 0.33, -0.44);
      var st = P(body, TOR(0.135, 0.035, 6, 12), mBand, x, 0.33, -0.44); st.rotation.x = Math.PI / 2;
      P(body, SPH(0.045, 6, 5), mFuse, x + 0.04, 0.47, -0.44);
    });

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.36, 0.02); v.add(head);
    var skull = P(head, SPH(0.42, 14, 11), mOrg, 0, 0, 0); skull.scale.set(1.04, 0.9, 0.95);
    // 귀
    [-1, 1].forEach(function (s) {
      var ear = P(head, SPH(0.155, 10, 8), mOrg, s * 0.31, 0.33, -0.03); ear.scale.set(1, 1, 0.6);
      var earIn = P(head, SPH(0.09, 8, 6), mBrnD, s * 0.31, 0.33, 0.04); earIn.scale.set(1, 1, 0.5);
    });
    // 너구리 눈가면 (짙은 갈색 띠)
    P(head, BOX(0.56, 0.17, 0.1), mBrnD, 0, 0.05, 0.3);
    [-1, 1].forEach(function (s) {
      var side = P(head, BOX(0.18, 0.16, 0.22), mBrnD, s * 0.32, 0.05, 0.16); side.rotation.y = s * 0.72;
      // 크림 눈썹 점
      var brow = P(head, SPH(0.1, 8, 7), mCream, s * 0.18, 0.2, 0.29); brow.scale.set(1.15, 0.62, 0.5);
      // 눈
      P(head, SPH(0.068, 8, 7), mInk, s * 0.155, 0.045, 0.37);
      P(head, SPH(0.022, 6, 5), mCream, s * 0.135, 0.07, 0.42);
      // 심술 난 눈썹
      var b2 = P(head, BOX(0.18, 0.045, 0.05), mBrnD, s * 0.16, 0.155, 0.37); b2.rotation.z = s * 0.26;
    });
    // 주둥이 + 코
    var snout = P(head, SPH(0.2, 10, 8), mCream, 0, -0.1, 0.35); snout.scale.set(1.15, 0.78, 0.8);
    P(head, SPH(0.08, 8, 6), mInk, 0, -0.055, 0.5);
    P(head, BOX(0.24, 0.03, 0.05), mBrnD, 0.06, -0.2, 0.42);
    // 머리 앞머리 털
    P(head, SPH(0.12, 8, 6), mOrgD, 0.08, 0.3, 0.2);

    // --- 꼬리 (줄무늬) ---
    var tail = new T.Group(); tail.position.set(0, 0.7, -0.42); v.add(tail);
    var seg = [[0, 0.02, -0.1, 0.13, 0], [0, 0.12, -0.3, 0.155, 1], [0, 0.27, -0.46, 0.16, 0], [0, 0.45, -0.54, 0.14, 1], [0, 0.6, -0.53, 0.11, 0]];
    seg.forEach(function (s) { P(tail, SPH(s[3], 9, 7), s[4] ? mBrnD : mOrgD, s[0], s[1], s[2]); });

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.5, 0.96, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.5, 0.96, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, CYL(0.13, 0.14, 0.3, 10), mOrg, 0, -0.15, 0);
      P(g, SPH(0.16, 10, 8), mBrn, 0, -0.36, 0.05);
    });

    // --- 폭탄 발사포 (오른손, +Z로 뻗음) ---
    var cannon = new T.Group(); cannon.position.set(-0.04, -0.38, 0.1); armR.add(cannon);
    var barrel = P(cannon, CYL(0.2, 0.17, 0.68, 12), mBrnD, 0, 0, 0.34); barrel.rotation.x = Math.PI / 2;
    var ring1 = P(cannon, TOR(0.21, 0.055, 8, 16), mBand, 0, 0, 0.56);
    var ring2 = P(cannon, TOR(0.19, 0.045, 8, 16), mOrg, 0, 0, 0.14);
    var bore = P(cannon, CYL(0.155, 0.155, 0.05, 12), mInk, 0, 0, 0.675); bore.rotation.x = Math.PI / 2;
    P(cannon, BOX(0.1, 0.22, 0.1), mBrn, 0, 0.16, 0.22); // 가늠쇠
    r.muzzle.position.set(0, 0, 0.78); cannon.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.5), atk = st.atk, ult = st.ult;
      var cyc = t * 10.5;
      var sweep = Math.sin(cyc) * sp;
      var bounce = Math.abs(Math.sin(cyc)) * 0.08 * sp;
      v.position.y = bounce + Math.sin(t * 2.2) * 0.02;
      v.rotation.x = sp * 0.09;
      v.rotation.z = sweep * 0.075;
      v.rotation.y = Math.sin(atk * Math.PI) * -0.22;
      legL.rotation.x = sweep * 0.8; legR.rotation.x = -sweep * 0.8;
      armL.rotation.x = -0.95 - sweep * 0.3; armL.rotation.z = 0.45 - sweep * 0.1;
      armR.rotation.x = -0.62 - sp * 0.12; armR.rotation.z = -0.12;
      cannon.rotation.x = 0.22;
      tail.rotation.y = Math.sin(t * 3.4) * 0.3;
      tail.rotation.x = Math.sin(t * 2.3) * 0.1;
      head.rotation.x = -0.04 + Math.sin(t * 2.2) * 0.03 - sp * 0.04;
      head.rotation.y = Math.sin(t * 1.5) * 0.09;
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;

      if (atk >= 0) {
        // lift → kickback → return
        var env = atk < 0.22 ? -easeOut(atk / 0.22) : atk < 0.42 ? -1 + easeOut((atk - 0.22) / 0.2) * 2.1 : 1.1 - easeOut((atk - 0.42) / 0.58) * 1.1;
        armR.rotation.x = -0.62 + env * 0.62;
        armL.rotation.x = -0.95 + env * 0.5;
        v.rotation.x = sp * 0.09 - env * 0.1;
        var sq = 1 - 0.07 * Math.max(0, env);
        v.scale.set(1 + 0.05 * Math.max(0, env), sq, 1 + 0.05 * Math.max(0, env));
      } else if (ult >= 0) {
        var k = ult < 0.25 ? -easeOut(ult / 0.25) : ult < 0.5 ? 1.4 - easeOut((ult - 0.25) / 0.25) * 2.4 : -1 + easeOut((ult - 0.5) / 0.5);
        armR.rotation.x = -0.62 + k * 0.8; armL.rotation.x = -0.95 + k * 0.7;
        cannon.rotation.x = 0.22 - k * 0.25;
        v.position.y -= Math.max(0, k) * 0.12;
      } else v.scale.set(1, 1, 1);
    };
    return compactRig(r);
  }

  // ============================================================
  //  VEIL — 여우 (다크 플럼 + 실버) + 장거리 레이저 저격총
  // ============================================================
  function buildVeil() {
    var r = new Rig('veil');
    var v = r.vis;
    var mPlum = r.track(mkMat(C.plum));
    var mPlumD = r.track(mkMat(C.plumDark));
    var mPlumL = r.track(mkMat(0x7b4bb0));
    var mSilver = r.track(mkMat(C.silver));
    var mSilverD = r.track(mkMat(0x9aa4bd));
    var mGlow = r.track(mkMat(0xbdf3ff, { emissive: 0x7ee4ff, ei: 0.9 }));
    var mEye = r.track(mkMat(0xdcf6ff, { emissive: 0x9fe8ff, ei: 0.95 }));
    var mInk = r.track(mkMat(C.ink));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.17, 0.4, 0); legR.position.set(0.17, 0.4, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.095, 0.11, 0.3, 10), mPlumD, 0, -0.16, 0);
      P(g, BOX(0.21, 0.12, 0.34), mSilverD, 0, -0.34, 0.06);
    });

    // --- 몸통 + 롱코트 ---
    var body = new T.Group(); body.position.set(0, 0.84, 0); v.add(body);
    var torso = P(body, SPH(0.34, 12, 10), mPlum, 0, 0, 0); torso.scale.set(0.9, 1.12, 0.78);
    var coat = P(body, CYL(0.3, 0.46, 0.52, 12), mPlumD, 0, -0.34, -0.02);
    var chestFur = P(body, SPH(0.2, 10, 8), mSilver, 0, 0.1, 0.24); chestFur.scale.set(0.85, 1.15, 0.5);
    P(body, SPH(0.05, 6, 5), mGlow, 0, 0.12, 0.34);
    // 망토깃 (실버)
    var collar = P(body, TOR(0.28, 0.075, 8, 16), mSilver, 0, 0.33, 0); collar.rotation.x = Math.PI / 2 + 0.15;
    var cape = P(body, BOX(0.56, 0.55, 0.05), mPlumD, 0, 0.0, -0.34); cape.rotation.x = -0.2;
    P(body, BOX(0.58, 0.07, 0.06), mSilver, 0, -0.26, -0.4);

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.3, 0.02); v.add(head);
    var skull = P(head, SPH(0.35, 14, 11), mPlum, 0, 0, 0); skull.scale.set(1.0, 0.9, 0.95);
    // 여우 귀 (실버 끝)
    [-1, 1].forEach(function (s) {
      var ear = P(head, CONE(0.16, 0.42, 8), mPlum, s * 0.23, 0.42, -0.02); ear.rotation.z = -s * 0.2;
      var earIn = P(head, CONE(0.09, 0.28, 8), mPlumL, s * 0.225, 0.4, 0.04); earIn.rotation.z = -s * 0.2;
      var earTip = P(head, CONE(0.085, 0.18, 8), mSilver, s * 0.285, 0.6, -0.02); earTip.rotation.z = -s * 0.2;
      // 볼 털 (실버)
      var cheek = P(head, SPH(0.15, 9, 7), mSilver, s * 0.25, -0.1, 0.16); cheek.scale.set(0.9, 0.75, 0.7);
    });
    // 뾰족한 주둥이
    var snout = P(head, CONE(0.17, 0.42, 9), mPlumL, 0, -0.07, 0.36); snout.rotation.x = Math.PI / 2;
    var snoutTip = P(head, CONE(0.085, 0.2, 9), mSilver, 0, -0.08, 0.6); snoutTip.rotation.x = Math.PI / 2;
    P(head, SPH(0.05, 6, 5), mInk, 0, -0.075, 0.63);
    // 무표정 반쯤 감긴 눈
    [-1, 1].forEach(function (s) {
      var eye = P(head, SPH(0.1, 10, 8), mEye, s * 0.15, 0.06, 0.31); eye.scale.set(1.05, 0.46, 0.5);
      var pupil = P(head, SPH(0.035, 6, 5), mPlumD, s * 0.15, 0.06, 0.36); pupil.scale.set(0.45, 1.1, 0.4);
      var lid = P(head, BOX(0.22, 0.06, 0.07), mPlumD, s * 0.15, 0.135, 0.32); lid.rotation.z = s * -0.12;
      // 실버 속눈썹 라인
      var lash = P(head, BOX(0.2, 0.025, 0.03), mSilver, s * 0.16, 0.1, 0.35); lash.rotation.z = s * -0.16;
    });
    // 이마 실버 문양
    P(head, CONE(0.055, 0.16, 4), mSilver, 0, 0.2, 0.31).rotation.x = -0.4;

    // --- 큰 복슬꼬리 ---
    var tail = new T.Group(); tail.position.set(0.02, 0.62, -0.32); v.add(tail);
    var tailSegs = [[0, 0.0, -0.14, 0.16], [0, 0.16, -0.32, 0.185], [0, 0.36, -0.42, 0.165], [0, 0.54, -0.42, 0.13], [0, 0.68, -0.36, 0.095]];
    tailSegs.forEach(function (s, i) {
      P(tail, SPH(s[3], 10, 8), i === 4 ? mSilver : (i % 2 ? mPlum : mPlumL), s[0], s[1], s[2]);
    });

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.38, 0.98, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.38, 0.98, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, CYL(0.09, 0.1, 0.32, 10), mPlum, 0, -0.16, 0);
      P(g, TOR(0.1, 0.035, 6, 12), mSilver, 0, -0.27, 0);
      P(g, SPH(0.12, 10, 8), mSilverD, 0, -0.4, 0.02);
    });

    // --- 레이저 저격총 (오른손, +Z 방향) ---
    var rifle = new T.Group(); rifle.position.set(0, -0.4, 0.06); armR.add(rifle);
    P(rifle, BOX(0.11, 0.15, 1.0), mSilver, 0, 0.02, 0.36);              // 총신 바디
    P(rifle, BOX(0.13, 0.09, 0.34), mPlumD, 0, -0.03, -0.22);            // 개머리판
    P(rifle, BOX(0.075, 0.1, 0.7), mSilverD, 0, 0.035, 1.08);            // 배럴
    var barTip = P(rifle, CYL(0.06, 0.045, 0.2, 10), mInk, 0, 0.035, 1.48); barTip.rotation.x = Math.PI / 2;
    var barGlow = P(rifle, CYL(0.035, 0.035, 0.06, 8), mGlow, 0, 0.035, 1.58); barGlow.rotation.x = Math.PI / 2;
    // 스코프
    var scope = P(rifle, CYL(0.055, 0.055, 0.36, 10), mInk, 0, 0.17, 0.5); scope.rotation.x = Math.PI / 2;
    var lens = P(rifle, CYL(0.048, 0.048, 0.04, 10), mGlow, 0, 0.17, 0.69); lens.rotation.x = Math.PI / 2;
    P(rifle, BOX(0.04, 0.07, 0.05), mSilverD, 0, 0.11, 0.36);
    P(rifle, BOX(0.04, 0.07, 0.05), mSilverD, 0, 0.11, 0.62);
    // 발광 에너지 라인
    P(rifle, BOX(0.03, 0.035, 0.62), mGlow, 0.065, 0.03, 0.6);
    P(rifle, BOX(0.03, 0.035, 0.62), mGlow, -0.065, 0.03, 0.6);
    r.muzzle.position.set(0, 0.035, 1.62); rifle.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.7), atk = st.atk, ult = st.ult;
      var cyc = t * 11.5;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.05 * sp + Math.sin(t * 2.0) * 0.018;
      v.rotation.x = sp * 0.07;
      v.rotation.z = sweep * 0.04;
      v.rotation.y = Math.sin(atk * Math.PI) * 0.12;
      legL.rotation.x = sweep * 0.85; legR.rotation.x = -sweep * 0.85;
      // 총을 항상 앞으로 겨눈 채 오른팔 유지
      armR.rotation.x = 0.22 - sp * 0.05;
      armR.rotation.z = 0.06;
      armL.rotation.x = -0.55 + sweep * 0.1;
      armL.rotation.z = 0.5;
      tail.rotation.y = Math.sin(t * 2.6) * 0.28;
      tail.rotation.x = Math.sin(t * 1.9) * 0.1;
      head.rotation.x = -0.02 + Math.sin(t * 2.0) * 0.02;
      head.rotation.y = Math.sin(t * 1.4) * 0.07;
      rifle.position.z = 0.06;
      rifle.rotation.x = 0.06;
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;

      if (atk >= 0) {
        var env = atk < 0.12 ? easeOut(atk / 0.12) : Math.max(0, 1 - (atk - 0.12) / 0.35);
        env = Math.max(0, env);
        rifle.position.z = 0.06 - 0.2 * env;
        rifle.rotation.x = 0.06 - 0.1 * env;
        armR.rotation.x = 0.22 - 0.16 * env;
        v.rotation.x = sp * 0.07 - 0.06 * env;
        v.scale.setScalar(1);
      } else if (ult >= 0) {
        var chg = ult < 0.35 ? ult / 0.35 : Math.max(0, 1 - (ult - 0.35) / 0.25);
        rifle.position.z = 0.06 + 0.1 * chg - 0.24 * (ult > 0.35 ? Math.min(1, (ult - 0.35) * 6) : 0);
        barGlow.scale.setScalar(1 + chg * 1.6);
        armR.rotation.x = 0.22 - 0.1 * chg;
      } else {
        barGlow.scale.setScalar(1 + Math.sin(t * 5) * 0.12);
      }
    };
    return compactRig(r, [barGlow]);
  }

  // ============================================================
  //  JET — 고글 쓴 배달 오리 (스카이 블루 + 옐로 후디) + 대형 물총
  // ============================================================
  function buildJet() {
    var r = new Rig('jet');
    var v = r.vis;
    var mDuck = r.track(mkMat(0x46aae6));
    var mDuckD = r.track(mkMat(0x2f7fc4));
    var mDuckL = r.track(mkMat(0x8fd8ff));
    var mYel = r.track(mkMat(0xffe066));
    var mYelD = r.track(mkMat(0xf2b93a));
    var mCream = r.track(mkMat(0xf4f8ff));
    var mBeak = r.track(mkMat(0xffb52e));
    var mBeakD = r.track(mkMat(0xe08a12));
    var mCap = r.track(mkMat(0xe2b04a));
    var mCapD = r.track(mkMat(0xb0782a));
    var mGog = r.track(mkMat(0x8a6238));
    var mGlow = r.track(mkMat(0x7ff2ff, { emissive: 0x3fe0ff, ei: 1.0 }));
    var mMag = r.track(mkMat(0xff5fd8, { emissive: 0xff3fc8, ei: 0.7 }));
    var mInk = r.track(mkMat(C.ink));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.17, 0.34, 0); legR.position.set(0.17, 0.34, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.09, 0.11, 0.24, 10), mDuckD, 0, -0.12, 0);
      P(g, BOX(0.24, 0.1, 0.4), mBeak, 0, -0.27, 0.08);
      P(g, BOX(0.26, 0.04, 0.2), mBeakD, 0, -0.31, 0.14);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.8, 0); v.add(body);
    var torso = P(body, SPH(0.37, 14, 11), mDuck, 0, 0, 0); torso.scale.set(0.96, 1.05, 0.86);
    var hood = P(body, SPH(0.27, 12, 9), mYel, 0, -0.02, 0.19); hood.scale.set(0.86, 0.98, 0.52);
    P(body, BOX(0.05, 0.4, 0.05), mYelD, 0, -0.02, 0.36);
    // 배달 가방 (등)
    P(body, BOX(0.46, 0.44, 0.26), mYel, 0, 0.04, -0.38);
    P(body, BOX(0.48, 0.1, 0.28), mYelD, 0, 0.2, -0.38);
    P(body, BOX(0.2, 0.16, 0.04), mDuckD, 0, 0.0, -0.52);
    [-1, 1].forEach(function (s) { var st = P(body, BOX(0.07, 0.44, 0.05), mDuckD, s * 0.22, 0.1, 0.26); st.rotation.z = s * -0.08; });
    // 꼬리 깃털
    var tail = P(body, CONE(0.13, 0.32, 7), mDuckD, 0, -0.14, -0.44); tail.rotation.x = -2.1;

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.36, 0.02); v.add(head);
    var skull = P(head, SPH(0.37, 14, 11), mDuck, 0, 0, 0); skull.scale.set(1.02, 0.96, 0.95);
    // 눈 패치 + 눈
    [-1, 1].forEach(function (s) {
      var patch = P(head, SPH(0.15, 10, 8), mCream, s * 0.15, 0.03, 0.27); patch.scale.set(0.82, 1.08, 0.5);
      P(head, SPH(0.062, 8, 7), mInk, s * 0.145, 0.035, 0.36);
      P(head, SPH(0.022, 6, 5), mCream, s * 0.145 + 0.02, 0.06, 0.4);
    });
    // 주황 부리
    var bill = P(head, SPH(0.17, 10, 8), mBeak, 0, -0.1, 0.33); bill.scale.set(1.25, 0.5, 1.05);
    var billLow = P(head, SPH(0.13, 10, 8), mBeakD, 0, -0.155, 0.31); billLow.scale.set(1.15, 0.34, 0.95);
    // 모자 + 고글
    var capTop = P(head, SPH(0.34, 12, 9), mCap, 0, 0.2, -0.02); capTop.scale.set(1.02, 0.62, 1.0);
    P(head, CYL(0.3, 0.32, 0.06, 14), mCapD, 0, 0.13, 0.04);
    var brim = P(head, CYL(0.25, 0.28, 0.045, 14), mCapD, 0, 0.12, 0.34); brim.rotation.x = 0.18; brim.scale.set(1, 1, 0.8);
    var band = P(head, TOR(0.335, 0.035, 6, 18), mGog, 0, 0.21, 0); band.rotation.x = Math.PI / 2 - 0.12;
    [-1, 1].forEach(function (s) {
      var frame = P(head, CYL(0.095, 0.095, 0.07, 12), mGog, s * 0.12, 0.25, 0.27); frame.rotation.x = Math.PI / 2 - 0.12;
      var lens = P(head, SPH(0.07, 10, 8), mGlow, s * 0.12, 0.255, 0.31); lens.scale.set(1, 1, 0.5);
    });
    P(head, BOX(0.06, 0.05, 0.05), mGog, 0, 0.255, 0.32);

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.4, 0.98, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.4, 0.98, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, SPH(0.14, 10, 8), mDuckD, 0, 0, 0);
      P(g, CYL(0.095, 0.105, 0.26, 10), mDuck, 0, -0.18, 0);
      P(g, SPH(0.115, 10, 8), mCream, 0, -0.34, 0.02);
    });

    // --- 물총 (오른팔) ---
    var gun = new T.Group(); gun.position.set(0, -0.38, 0.08); armR.add(gun);
    P(gun, BOX(0.19, 0.2, 0.5), mDuckL, 0, 0.02, 0.22);
    P(gun, BOX(0.2, 0.09, 0.3), mDuckD, 0, -0.11, 0.14);
    var barrel = P(gun, CYL(0.075, 0.09, 0.3, 10), mDuckD, 0, 0.02, 0.58); barrel.rotation.x = Math.PI / 2;
    P(gun, TOR(0.085, 0.035, 6, 12), mMag, 0, 0.02, 0.74);
    var tank = P(gun, CYL(0.1, 0.1, 0.34, 10), mYel, 0, 0.18, 0.2); tank.rotation.x = Math.PI / 2;
    var tankCap = P(gun, CYL(0.055, 0.055, 0.08, 8), mYelD, 0, 0.18, 0.39); tankCap.rotation.x = Math.PI / 2;
    P(gun, BOX(0.06, 0.14, 0.16), mYelD, 0, -0.02, 0.44);
    var glowTip = P(gun, SPH(0.06, 8, 6), mGlow, 0, 0.02, 0.78);
    r.muzzle.position.set(0, 0.02, 0.82); gun.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.9), atk = st.atk, ult = st.ult;
      var cyc = t * 12.5;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.075 * sp + Math.sin(t * 2.8) * 0.02;
      v.rotation.x = sp * 0.12;
      v.rotation.z = sweep * 0.085;
      v.rotation.y = Math.sin(atk * Math.PI) * -0.1;
      legL.rotation.x = sweep * 0.95; legR.rotation.x = -sweep * 0.95;
      armL.rotation.x = -sweep * 0.75; armL.rotation.z = 0.14;
      armR.rotation.x = -0.2 + sweep * 0.12; armR.rotation.z = -0.06;
      gun.rotation.x = 0.06; gun.rotation.z = 0;
      head.rotation.x = Math.sin(t * 2.8 + 0.4) * 0.03 - sp * 0.04;
      head.rotation.y = Math.sin(t * 1.5) * 0.07;
      glowTip.scale.setScalar(1 + Math.sin(t * 9) * 0.18);
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;
      if (atk >= 0) {
        var env = atk < 0.25 ? easeOut(atk / 0.25) : Math.max(0, 1 - (atk - 0.25) / 0.75);
        gun.position.z = 0.08 - 0.16 * env;
        gun.rotation.x = 0.06 - 0.16 * env;
        armR.rotation.x = -0.2 + 0.12 * env;
        v.rotation.x = sp * 0.12 - 0.05 * env;
      } else gun.position.z = 0.08;
      if (st.overdrive) {
        v.rotation.x = 0.2;
        v.position.y += Math.sin(t * 34) * 0.012;
        gun.rotation.z = Math.sin(t * 30) * 0.05;
        glowTip.scale.setScalar(1.5 + Math.sin(t * 26) * 0.45);
      }
      if (ult >= 0) {
        var k = Math.sin(Math.min(1, ult) * Math.PI);
        v.rotation.x = 0.2 * k; armR.rotation.x = -0.2 - 1.2 * k; armL.rotation.x = -0.9 * k;
        v.scale.setScalar(1 + 0.06 * k);
      } else v.scale.setScalar(1);
    };
    r.topY = 2.14;
    return compactRig(r, [glowTip]);
  }

  // ============================================================
  //  MISO — 냄비뚜껑 병아리 셰프 (크림 + 민트) + 국자 · 뚜껑 방패
  // ============================================================
  function buildMiso() {
    var r = new Rig('miso');
    var v = r.vis;
    var mChick = r.track(mkMat(0xffe9a8));
    var mChickD = r.track(mkMat(0xffd27a));
    var mOrg = r.track(mkMat(0xff9f3a));
    var mMint = r.track(mkMat(0x7fe0c0));
    var mMintD = r.track(mkMat(0x4fb89a));
    var mWhite = r.track(mkMat(0xffffff));
    var mWhiteD = r.track(mkMat(0xe6ebf2));
    var mSilver = r.track(mkMat(0xc9d2dc));
    var mSilverD = r.track(mkMat(0x8b97a8));
    var mWood = r.track(mkMat(0xc28448));
    var mWoodL = r.track(mkMat(0xd99a5c));
    var mSoup = r.track(mkMat(0xffe27a, { emissive: 0xffb42a, ei: 0.85 }));
    var mLime = r.track(mkMat(0x9df56a, { emissive: 0x6fe24a, ei: 0.85 }));
    var mInk = r.track(mkMat(C.ink));
    var mPink = r.track(mkMat(0xff9aa8));

    // --- 발 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.18, 0.24, 0); legR.position.set(0.18, 0.24, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.07, 0.08, 0.16, 8), mOrg, 0, -0.04, 0);
      P(g, BOX(0.24, 0.09, 0.36), mOrg, 0, -0.16, 0.08);
      for (var ti = -1; ti <= 1; ti++) { var toe = P(g, CONE(0.055, 0.14, 6), mOrg, ti * 0.085, -0.17, 0.27); toe.rotation.x = Math.PI / 2; }
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.84, 0); v.add(body);
    var torso = P(body, SPH(0.48, 14, 11), mChick, 0, 0, 0); torso.scale.set(0.95, 1.04, 0.88);
    var apron = P(body, SPH(0.34, 12, 9), mMint, 0, -0.08, 0.26); apron.scale.set(0.86, 0.95, 0.4);
    P(body, BOX(0.2, 0.15, 0.05), mMintD, 0, -0.14, 0.4);
    var scarf = P(body, TOR(0.3, 0.075, 8, 18), mMint, 0, 0.36, 0); scarf.rotation.x = Math.PI / 2;
    var scarfTail = P(body, BOX(0.16, 0.28, 0.06), mMint, 0.12, 0.18, 0.3); scarfTail.rotation.x = 0.2;
    P(body, CONE(0.14, 0.3, 7), mChickD, 0, 0.02, -0.44).rotation.x = -2.0;

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.46, 0.02); v.add(head);
    var skull = P(head, SPH(0.4, 14, 11), mChick, 0, 0, 0); skull.scale.set(1.02, 0.95, 0.95);
    [-1, 1].forEach(function (s) {
      P(head, SPH(0.075, 10, 8), mInk, s * 0.15, 0.02, 0.34);
      P(head, SPH(0.026, 6, 5), mWhite, s * 0.15 + 0.022, 0.05, 0.39);
      var blush = P(head, SPH(0.07, 8, 6), mPink, s * 0.26, -0.08, 0.28); blush.scale.set(1, 0.6, 0.3);
    });
    var beak = P(head, CONE(0.105, 0.24, 8), mOrg, 0, -0.09, 0.42); beak.rotation.x = Math.PI / 2;
    P(head, SPH(0.075, 8, 6), mOrg, 0, -0.135, 0.39).scale.set(1.1, 0.5, 0.8);
    // 셰프 모자
    P(head, CYL(0.3, 0.32, 0.17, 16), mWhiteD, 0, 0.36, 0);
    P(head, CYL(0.33, 0.31, 0.1, 16), mWhite, 0, 0.46, 0);
    P(head, SPH(0.21, 12, 9), mWhite, -0.2, 0.56, 0);
    P(head, SPH(0.21, 12, 9), mWhite, 0.2, 0.56, 0);
    P(head, SPH(0.23, 12, 9), mWhite, 0, 0.58, 0.02);
    P(head, SPH(0.19, 10, 8), mWhite, 0, 0.52, -0.16);

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.5, 0.98, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.5, 0.98, 0); v.add(armR);
    P(armL, SPH(0.13, 10, 8), mChickD, 0, 0, 0);
    P(armL, CYL(0.09, 0.1, 0.24, 10), mChick, 0, -0.16, 0);
    P(armR, SPH(0.13, 10, 8), mChickD, 0, 0, 0);
    P(armR, CYL(0.09, 0.1, 0.24, 10), mChick, 0, -0.16, 0);
    P(armR, SPH(0.115, 10, 8), mChickD, 0, -0.32, 0.02);

    // 냄비뚜껑 방패 (왼팔)
    var lid = new T.Group(); lid.position.set(-0.06, -0.36, 0.16); armL.add(lid);
    var lidDisc = P(lid, CYL(0.3, 0.3, 0.06, 18), mSilver, 0, 0, 0); lidDisc.rotation.x = Math.PI / 2;
    P(lid, TOR(0.2, 0.035, 6, 18), mSilverD, 0, 0, 0.035);
    var lidCore = P(lid, SPH(0.075, 8, 6), mLime, 0, 0, 0.04); lidCore.scale.set(1, 1, 0.5);
    var lidHandle = P(lid, TOR(0.09, 0.03, 6, 12, Math.PI), mSilverD, 0, 0.06, -0.05);

    // 나무 국자 (오른팔)
    var ladle = new T.Group(); ladle.position.set(0, -0.36, 0.08); armR.add(ladle);
    var lHandle = P(ladle, CYL(0.035, 0.04, 0.52, 8), mWood, 0, 0, 0.34); lHandle.rotation.x = Math.PI / 2;
    var lBowl = P(ladle, SPH(0.125, 12, 9), mWoodL, 0, 0.01, 0.66); lBowl.scale.set(1, 0.62, 1.1);
    var lSoup = P(ladle, SPH(0.095, 10, 8), mSoup, 0, 0.045, 0.66); lSoup.scale.set(1, 0.35, 1.05);
    r.muzzle.position.set(0, 0.05, 0.78); ladle.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.55), atk = st.atk, ult = st.ult;
      var cyc = t * 10.5;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.07 * sp + Math.sin(t * 2.4) * 0.022;
      v.rotation.x = sp * 0.09;
      v.rotation.z = sweep * 0.09;
      v.rotation.y = Math.sin(atk * Math.PI) * -0.16;
      legL.rotation.x = sweep * 0.9; legR.rotation.x = -sweep * 0.9;
      armL.rotation.x = -0.35 + sweep * 0.15; armL.rotation.z = 0.22;
      armR.rotation.x = -0.25 + sweep * 0.2; armR.rotation.z = -0.1;
      head.rotation.x = Math.sin(t * 2.4 + 0.3) * 0.03 - sp * 0.03;
      head.rotation.y = Math.sin(t * 1.6) * 0.08;
      lidCore.scale.set(1 + Math.sin(t * 5) * 0.12, 1 + Math.sin(t * 5) * 0.12, 0.5);
      lSoup.scale.set(1 + Math.sin(t * 6) * 0.08, 0.35, 1.05);
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;
      if (atk >= 0) {
        var a;
        if (atk < 0.3) a = easeOut(atk / 0.3) * 1.45;
        else if (atk < 0.52) a = 1.45 - easeIn((atk - 0.3) / 0.22) * 2.9;
        else a = -1.45 + easeOut((atk - 0.52) / 0.48) * 1.45;
        armR.rotation.x = -0.25 + a;
        armL.rotation.x = -0.35 - 0.5 * Math.sin(Math.min(1, atk / 0.6) * Math.PI);
      }
      if (ult >= 0) {
        var k = Math.sin(Math.min(1, ult) * Math.PI);
        armL.rotation.x = -0.35 - 1.6 * k; armR.rotation.x = -0.25 - 1.4 * k;
        v.position.y += 0.16 * k;
        v.rotation.y = Math.sin(ult * Math.PI * 2) * 0.3;
      }
    };
    r.topY = 2.46;
    return compactRig(r, [lidCore, lSoup]);
  }

  // ============================================================
  //  VOLT — 자석 배낭 발명가 (블루 점프수트 + 노랑) + 전기 코일 건틀릿
  // ============================================================
  function buildVolt() {
    var r = new Rig('volt');
    var v = r.vis;
    var mSkin = r.track(mkMat(0xffd9b0));
    var mSuit = r.track(mkMat(0x2f7fe0));
    var mSuitD = r.track(mkMat(0x1f5cb0));
    var mHair = r.track(mkMat(0x3fa0ff));
    var mHairL = r.track(mkMat(0x8ce8ff, { emissive: 0x3fb8ff, ei: 0.25 }));
    var mYel = r.track(mkMat(0xffd84a));
    var mYelD = r.track(mkMat(0xe0a820));
    var mSilver = r.track(mkMat(0xc9d2dc));
    var mBrown = r.track(mkMat(0x7a5b3a));
    var mGog = r.track(mkMat(0xe6bb63));
    var mGlow = r.track(mkMat(0x8ff4ff, { emissive: 0x35e0ff, ei: 1.0 }));
    var mVolt = r.track(mkMat(0xffe14a, { emissive: 0xffc21a, ei: 1.0 }));
    var mWhite = r.track(mkMat(0xffffff));
    var mInk = r.track(mkMat(C.ink));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.18, 0.42, 0); legR.position.set(0.18, 0.42, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.12, 0.135, 0.34, 10), mSuit, 0, -0.17, 0);
      P(g, BOX(0.2, 0.11, 0.08), mYel, 0, -0.18, 0.115);
      P(g, BOX(0.25, 0.14, 0.4), mSuitD, 0, -0.36, 0.06);
      P(g, BOX(0.27, 0.045, 0.42), mYel, 0, -0.44, 0.06);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.86, 0); v.add(body);
    var torso = P(body, SPH(0.39, 14, 11), mSuit, 0, 0, 0); torso.scale.set(0.98, 1.04, 0.86);
    var belt = P(body, TOR(0.34, 0.06, 8, 18), mSuitD, 0, -0.2, 0); belt.rotation.x = Math.PI / 2;
    P(body, BOX(0.16, 0.14, 0.07), mYel, 0, -0.2, 0.33);
    var bolt1 = P(body, BOX(0.075, 0.2, 0.05), mYel, 0.035, 0.12, 0.33); bolt1.rotation.z = 0.52;
    var bolt2 = P(body, BOX(0.075, 0.2, 0.05), mYel, -0.035, -0.02, 0.32); bolt2.rotation.z = 0.52;

    // --- U자 자석 배낭 ---
    var mag = new T.Group(); mag.position.set(0, 0, -0.44); body.add(mag);
    var uArc = P(mag, TOR(0.36, 0.075, 8, 18, Math.PI), mSilver, 0, -0.02, 0); uArc.rotation.z = Math.PI;
    P(mag, CYL(0.075, 0.075, 0.62, 10), mSilver, -0.36, 0.28, 0);
    P(mag, CYL(0.075, 0.075, 0.62, 10), mSilver, 0.36, 0.28, 0);
    P(mag, BOX(0.21, 0.19, 0.21), mYel, -0.36, 0.68, 0);
    P(mag, BOX(0.21, 0.19, 0.21), mYel, 0.36, 0.68, 0);
    P(mag, BOX(0.22, 0.05, 0.22), mYelD, -0.36, 0.58, 0);
    P(mag, BOX(0.22, 0.05, 0.22), mYelD, 0.36, 0.58, 0);
    var sparkL = P(mag, CONE(0.075, 0.24, 5), mGlow, -0.36, 0.9, 0);
    var sparkR = P(mag, CONE(0.075, 0.24, 5), mGlow, 0.36, 0.9, 0);

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.36, 0.02); v.add(head);
    var skull = P(head, SPH(0.36, 14, 11), mSkin, 0, 0, 0); skull.scale.set(1.0, 0.98, 0.95);
    [-1, 1].forEach(function (s) { var ear = P(head, SPH(0.09, 8, 6), mSkin, s * 0.35, 0.0, 0.0); ear.scale.set(0.5, 1.0, 0.8); });
    [[-0.22, 0.26, -0.05, 0.3, 0.14], [-0.1, 0.33, 0.0, 0.42, 0.16], [0.04, 0.36, 0.02, 0.46, 0.16], [0.17, 0.32, -0.02, 0.38, 0.15], [0.27, 0.22, -0.06, 0.28, 0.13]].forEach(function (h) {
      var c = P(head, CONE(h[4], h[3], 6), mHair, h[0], h[1] + h[3] * 0.32, h[2]); c.rotation.z = -h[0] * 0.9; c.rotation.x = -0.18;
    });
    var h1 = P(head, CONE(0.1, 0.26, 6), mHairL, -0.1, 0.35, 0.14); h1.rotation.x = 0.3;
    var h2 = P(head, CONE(0.1, 0.24, 6), mHairL, 0.14, 0.34, 0.1); h2.rotation.x = 0.25;
    var band = P(head, TOR(0.355, 0.045, 6, 18), mBrown, 0, 0.17, 0); band.rotation.x = Math.PI / 2 - 0.18;
    [-1, 1].forEach(function (s) {
      var frame = P(head, CYL(0.095, 0.095, 0.07, 12), mGog, s * 0.13, 0.22, 0.28); frame.rotation.x = Math.PI / 2 - 0.18;
      var lens = P(head, SPH(0.07, 10, 8), mGlow, s * 0.13, 0.225, 0.315); lens.scale.set(1, 1, 0.5);
    });
    P(head, BOX(0.06, 0.045, 0.05), mBrown, 0, 0.225, 0.325);
    P(head, SPH(0.05, 8, 6), mSkin, 0, -0.055, 0.37);
    [-1, 1].forEach(function (s) {
      P(head, SPH(0.068, 10, 8), mInk, s * 0.125, 0.0, 0.335);
      P(head, SPH(0.024, 6, 5), mWhite, s * 0.125 + 0.022, 0.025, 0.385);
    });
    var smile = P(head, TOR(0.075, 0.018, 6, 10, Math.PI), mInk, 0, -0.13, 0.325); smile.rotation.z = Math.PI;

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.46, 1.0, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.46, 1.0, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, SPH(0.15, 10, 8), mSuit, 0, 0, 0);
      P(g, CYL(0.105, 0.115, 0.26, 10), mSuit, 0, -0.16, 0);
      P(g, TOR(0.11, 0.035, 6, 12), mYel, 0, -0.29, 0);
      P(g, SPH(0.13, 10, 8), mYel, 0, -0.38, 0.02);
    });

    // --- 전기 코일 건틀릿 (오른손) ---
    var coil = new T.Group(); coil.position.set(0, -0.4, 0.14); armR.add(coil);
    var ring1 = P(coil, TOR(0.17, 0.045, 8, 16), mSilver, 0, 0, 0.06);
    P(coil, TOR(0.14, 0.035, 8, 16), mYel, 0, 0, 0.16);
    var orb = P(coil, SPH(0.15, 12, 10), mVolt, 0, 0, 0.3);
    var orbCore = P(coil, SPH(0.08, 8, 6), mGlow, 0, 0, 0.3);
    var glow = P(coil, SPH(0.1, 8, 6), mGlow, 0, 0, 0.46); glow.scale.set(0.8, 0.8, 0.4);
    r.muzzle.position.set(0, 0, 0.52); coil.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 3.75), atk = st.atk, ult = st.ult;
      var cyc = t * 11.5;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.07 * sp + Math.sin(t * 2.6) * 0.022;
      v.rotation.x = sp * 0.1;
      v.rotation.z = sweep * 0.06;
      v.rotation.y = Math.sin(atk * Math.PI) * -0.12;
      legL.rotation.x = sweep * 0.95; legR.rotation.x = -sweep * 0.95;
      armL.rotation.x = -sweep * 0.7; armL.rotation.z = 0.16;
      armR.rotation.x = -0.55 + sweep * 0.1; armR.rotation.z = -0.05;
      coil.rotation.z = Math.sin(t * 3.2) * 0.15;
      orb.scale.setScalar(1 + Math.sin(t * 8) * 0.1);
      orbCore.scale.setScalar(0.85 + Math.sin(t * 12) * 0.18);
      sparkL.scale.set(1 + Math.sin(t * 18) * 0.35, 1 + Math.sin(t * 23 + 1) * 0.5, 1 + Math.sin(t * 18) * 0.35);
      sparkR.scale.set(1 + Math.sin(t * 21 + 2) * 0.35, 1 + Math.sin(t * 17) * 0.5, 1 + Math.sin(t * 21 + 2) * 0.35);
      head.rotation.x = Math.sin(t * 2.6 + 0.3) * 0.03 - sp * 0.03;
      head.rotation.y = Math.sin(t * 1.7) * 0.08;
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.1; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;
      if (atk >= 0) {
        var env = atk < 0.25 ? easeOut(atk / 0.25) : Math.max(0, 1 - (atk - 0.25) / 0.75);
        armR.rotation.x = -0.55 - 0.75 * env;
        coil.position.z = 0.14 - 0.1 * env;
        ring1.rotation.z += dt * 22;
        orb.scale.setScalar(1 + 0.35 * env);
      } else { coil.position.z = 0.14; }
      if (ult >= 0) {
        var k = Math.sin(Math.min(1, ult) * Math.PI);
        v.position.y += 0.26 * k;
        v.rotation.x = -0.16 * k;
        armR.rotation.x = -0.55 - 1.5 * k; armL.rotation.x = -1.3 * k; armL.rotation.z = 0.16 + 0.5 * k;
        orb.scale.setScalar(1 + 0.8 * k);
        ring1.rotation.z += dt * 30 * k;
      }
    };
    r.topY = 2.12;
    return compactRig(r, [orb, orbCore, glow, sparkL, sparkR, ring1]);
  }

  // ============================================================
  //  IMP — 성냥갑 꼬마 불꽃 도깨비 (레드 오렌지 + 불꽃 머리) + 불씨 구체
  // ============================================================
  function buildImp() {
    var r = new Rig('imp');
    var v = r.vis;
    var mRed = r.track(mkMat(0xff5a3c));
    var mRedD = r.track(mkMat(0xd93a26));
    var mOrange = r.track(mkMat(0xff8a3c));
    var mBelly = r.track(mkMat(0xffb36b));
    var mFlameO = r.track(mkMat(0xff9a2e, { emissive: 0xff6a12, ei: 0.75 }));
    var mFlameY = r.track(mkMat(0xffe14a, { emissive: 0xffc21a, ei: 0.95 }));
    var mFlameC = r.track(mkMat(0xfff8d0, { emissive: 0xffe9a0, ei: 1.0 }));
    var mShorts = r.track(mkMat(0x3a2430));
    var mMatch = r.track(mkMat(0xefe3c8));
    var mMatchR = r.track(mkMat(0xc24a3a));
    var mWoodS = r.track(mkMat(0xc2a070));
    var mTooth = r.track(mkMat(0xffffff));
    var mInk = r.track(mkMat(0x2a1210));

    // --- 다리 ---
    var legL = new T.Group(), legR = new T.Group();
    legL.position.set(-0.15, 0.3, 0); legR.position.set(0.15, 0.3, 0);
    v.add(legL); v.add(legR);
    [legL, legR].forEach(function (g) {
      P(g, CYL(0.085, 0.1, 0.2, 8), mRed, 0, -0.1, 0);
      P(g, BOX(0.22, 0.09, 0.34), mRedD, 0, -0.24, 0.07);
    });

    // --- 몸통 ---
    var body = new T.Group(); body.position.set(0, 0.6, 0); v.add(body);
    var torso = P(body, SPH(0.3, 12, 10), mRed, 0, 0.04, 0); torso.scale.set(0.95, 1.0, 0.86);
    var belly = P(body, SPH(0.2, 10, 8), mBelly, 0, 0.0, 0.16); belly.scale.set(0.8, 0.85, 0.5);
    P(body, CYL(0.24, 0.3, 0.2, 10), mShorts, 0, -0.16, 0);
    [-0.16, 0.02, 0.17].forEach(function (x) { var rag = P(body, CONE(0.065, 0.14, 5), mShorts, x, -0.3, 0.13); rag.rotation.x = Math.PI; });

    // --- 머리 ---
    var head = new T.Group(); head.position.set(0, 1.14, 0.02); v.add(head);
    var skull = P(head, SPH(0.36, 14, 11), mRed, 0, 0, 0); skull.scale.set(1.06, 0.95, 0.96);
    [-1, 1].forEach(function (s) {
      var ear = P(head, CONE(0.13, 0.36, 6), mRed, s * 0.44, 0.06, 0); ear.rotation.z = -s * 1.2;
      var earIn = P(head, CONE(0.075, 0.24, 6), mBelly, s * 0.43, 0.06, 0.03); earIn.rotation.z = -s * 1.2;
    });
    // 불꽃 머리카락
    var hair = new T.Group(); hair.position.set(0, 0.28, 0); head.add(hair);
    P(hair, CONE(0.18, 0.5, 7), mFlameO, 0, 0.24, -0.02);
    var hl = P(hair, CONE(0.13, 0.36, 6), mFlameO, -0.19, 0.16, -0.02); hl.rotation.z = 0.32;
    var hr = P(hair, CONE(0.13, 0.36, 6), mFlameO, 0.19, 0.16, -0.02); hr.rotation.z = -0.32;
    var hf = P(hair, CONE(0.1, 0.26, 6), mFlameO, 0.05, 0.14, 0.16); hf.rotation.x = 0.3;
    P(hair, CONE(0.1, 0.34, 6), mFlameY, 0, 0.24, 0.02);
    var hyl = P(hair, CONE(0.075, 0.24, 6), mFlameY, -0.15, 0.19, 0.02); hyl.rotation.z = 0.3;
    var hyr = P(hair, CONE(0.075, 0.24, 6), mFlameY, 0.15, 0.19, 0.02); hyr.rotation.z = -0.3;
    var hc = P(hair, CONE(0.06, 0.18, 6), mFlameC, 0, 0.22, 0.08); hc.rotation.x = 0.2;
    // 사나운 노란 눈
    [-1, 1].forEach(function (s) {
      var eye = P(head, SPH(0.11, 10, 8), mFlameY, s * 0.15, 0.02, 0.3); eye.scale.set(1.15, 0.72, 0.5);
      var pup = P(head, SPH(0.045, 8, 6), mInk, s * 0.15, 0.015, 0.355); pup.scale.set(0.42, 1.25, 0.36);
      var brow = P(head, BOX(0.22, 0.055, 0.06), mInk, s * 0.15, 0.13, 0.34); brow.rotation.z = s * 0.42;
    });
    // 씩 웃는 입 + 뾰족 이
    P(head, BOX(0.32, 0.1, 0.07), mShorts, 0, -0.16, 0.32);
    [-0.09, 0.09].forEach(function (x) { var tth = P(head, CONE(0.045, 0.11, 5), mTooth, x, -0.125, 0.36); tth.rotation.x = Math.PI; });

    // --- 꼬리 ---
    var tail = new T.Group(); tail.position.set(0.04, 0.42, -0.26); v.add(tail);
    P(tail, SPH(0.07, 8, 6), mRed, 0, 0, -0.1);
    P(tail, SPH(0.06, 8, 6), mRed, 0, 0.1, -0.26);
    P(tail, SPH(0.055, 8, 6), mRed, 0, 0.22, -0.36);
    var tailFlame = P(tail, CONE(0.09, 0.26, 6), mFlameO, 0, 0.34, -0.38); tailFlame.rotation.x = -0.5;
    var tailCore = P(tail, CONE(0.05, 0.16, 6), mFlameY, 0, 0.34, -0.37); tailCore.rotation.x = -0.5;

    // --- 팔 ---
    var armL = new T.Group(); armL.position.set(-0.3, 0.82, 0); v.add(armL);
    var armR = new T.Group(); armR.position.set(0.3, 0.82, 0); v.add(armR);
    [armL, armR].forEach(function (g) {
      P(g, SPH(0.11, 8, 7), mRed, 0, 0, 0);
      P(g, CYL(0.075, 0.085, 0.22, 8), mRed, 0, -0.14, 0);
      P(g, SPH(0.1, 8, 7), mOrange, 0, -0.28, 0.02);
    });

    // --- 성냥갑 (왼손) ---
    var mbox = new T.Group(); mbox.position.set(-0.04, -0.32, 0.1); armL.add(mbox);
    P(mbox, BOX(0.19, 0.25, 0.12), mMatch, 0, 0, 0);
    P(mbox, BOX(0.2, 0.07, 0.13), mMatchR, 0, 0.09, 0);
    var ms1 = P(mbox, BOX(0.03, 0.12, 0.03), mWoodS, -0.04, 0.18, 0); ms1.rotation.z = 0.15;
    var ms2 = P(mbox, BOX(0.03, 0.12, 0.03), mWoodS, 0.04, 0.17, 0); ms2.rotation.z = -0.15;
    P(mbox, SPH(0.035, 6, 5), mFlameO, -0.055, 0.26, 0);
    P(mbox, SPH(0.035, 6, 5), mFlameO, 0.055, 0.25, 0);

    // --- 불꽃 구체 (오른손) ---
    var fire = new T.Group(); fire.position.set(0, -0.3, 0.14); armR.add(fire);
    var f1 = P(fire, SPH(0.15, 10, 8), mFlameO, 0, 0, 0.2);
    var f2 = P(fire, SPH(0.1, 10, 8), mFlameY, 0, 0, 0.22);
    P(fire, SPH(0.055, 8, 6), mFlameC, 0, 0, 0.24);
    var fTongue = P(fire, CONE(0.09, 0.2, 6), mFlameO, 0, 0.15, 0.14); fTongue.rotation.x = -0.3;
    r.muzzle.position.set(0, 0, 0.34); fire.add(r.muzzle);

    r.update = function (dt, st) {
      var t = st.t, sp = Math.min(1, st.speed / 4.0), atk = st.atk, ult = st.ult;
      var cyc = t * 14;
      var sweep = Math.sin(cyc) * sp;
      v.position.y = Math.abs(Math.sin(cyc)) * 0.09 * sp + Math.sin(t * 3.4) * 0.03;
      v.rotation.x = sp * 0.2 + 0.04;
      v.rotation.z = sweep * 0.09;
      v.rotation.y = Math.sin(atk * Math.PI) * -0.2;
      legL.rotation.x = sweep * 1.1; legR.rotation.x = -sweep * 1.1;
      armL.rotation.x = -0.35 - sweep * 0.5; armL.rotation.z = 0.3;
      armR.rotation.x = -0.5 + sweep * 0.3; armR.rotation.z = -0.12;
      tail.rotation.y = Math.sin(t * 6) * 0.35; tail.rotation.x = Math.sin(t * 4.3) * 0.15;
      hair.rotation.z = Math.sin(t * 9) * 0.07; hair.rotation.x = Math.sin(t * 7.3) * 0.05;
      hair.scale.set(1, 1 + Math.sin(t * 13) * 0.16, 1);
      f1.scale.setScalar(1 + Math.sin(t * 15) * 0.14); f2.scale.setScalar(1 + Math.sin(t * 19 + 1) * 0.2);
      tailFlame.scale.setScalar(1 + Math.sin(t * 11) * 0.2);
      head.rotation.x = Math.sin(t * 3.2 + 0.3) * 0.04 - sp * 0.05;
      head.rotation.y = Math.sin(t * 1.9) * 0.08;
      if (st.stunned) { v.rotation.z = Math.sin(t * 22) * 0.12; head.rotation.z = Math.sin(t * 17) * 0.2; }
      else head.rotation.z = 0;
      if (atk >= 0) {
        var a;
        if (atk < 0.28) a = easeOut(atk / 0.28) * 1.1;
        else if (atk < 0.46) a = 1.1 - easeIn((atk - 0.28) / 0.18) * 2.4;
        else a = -1.3 + easeOut((atk - 0.46) / 0.54) * 1.3;
        armR.rotation.x = -0.5 + a;
        f1.scale.setScalar(1.35);
      }
      if (ult >= 0) {
        var k = Math.sin(Math.min(1, ult) * Math.PI);
        armL.rotation.x = -1.3 * k; armR.rotation.x = -0.5 - 1.5 * k;
        v.position.y += 0.18 * k;
        hair.scale.set(1 + 0.25 * k, 1 + 0.5 * k, 1 + 0.25 * k);
        v.rotation.y = Math.sin(ult * Math.PI * 2) * 0.25;
      }
    };
    r.topY = 2.12;
    return compactRig(r, [f1, f2, tailFlame]);
  }

  // ============================================================
  //  경량화: 각 애니메이션 노드(팔·다리·머리·무기 등) 안의 정적 메시를
  //  재질별로 하나의 지오메트리로 병합 → 드로우콜 대폭 절감 (외형은 그대로)
  // ============================================================
  function mergeGeos(items) {
    var pos = [], nor = [], idx = [], offset = 0;
    for (var p = 0; p < items.length; p++) {
      var g = items[p];
      var pa = g.attributes.position.array, na = g.attributes.normal.array;
      for (var i = 0; i < pa.length; i++) { pos.push(pa[i]); nor.push(na[i]); }
      var n = pa.length / 3;
      if (g.index) { var ia = g.index.array; for (var k = 0; k < ia.length; k++) idx.push(ia[k] + offset); }
      else for (var k2 = 0; k2 < n; k2++) idx.push(k2 + offset);
      offset += n;
      g.dispose();
    }
    var out = new T.BufferGeometry();
    out.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    out.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    out.setIndex(idx);
    return out;
  }
  function compactNode(node, keep) {
    var groups = [], mats = [];
    for (var i = 0; i < node.children.length; i++) {
      var c = node.children[i];
      if (!c.isMesh || !c.geometry || Array.isArray(c.material)) continue;
      if (keep && keep.indexOf(c) >= 0) continue;
      if (c.userData && c.userData.keep) continue;
      var mi = -1;
      for (var j = 0; j < mats.length; j++) if (mats[j] === c.material) { mi = j; break; }
      if (mi < 0) { mats.push(c.material); groups.push([]); mi = groups.length - 1; }
      groups[mi].push(c);
    }
    for (var gi = 0; gi < groups.length; gi++) {
      var list = groups[gi];
      if (list.length < 2) continue;
      var arr = [];
      for (var k = 0; k < list.length; k++) {
        var m = list[k];
        m.updateMatrix();
        var g = m.geometry.clone();
        g.applyMatrix4(m.matrix);
        arr.push(g);
        node.remove(m);
        m.geometry = null;
      }
      var mm = new T.Mesh(mergeGeos(arr), mats[gi]);
      node.add(mm);
    }
  }
  function compactRig(r, keep) {
    var nodes = [];
    r.group.traverse(function (o) { if (o.children && o.children.length) nodes.push(o); });
    for (var i = 0; i < nodes.length; i++) compactNode(nodes[i], keep || []);
    return r;
  }

  // ---------- 이징 ----------
  function easeOut(x) { x = Math.max(0, Math.min(1, x)); return 1 - (1 - x) * (1 - x); }
  function easeIn(x) { x = Math.max(0, Math.min(1, x)); return x * x; }

  var BUILDERS = { brick: buildBrick, nox: buildNox, morta: buildMorta, veil: buildVeil, jet: buildJet, miso: buildMiso, volt: buildVolt, imp: buildImp };

  window.HeroModelFactory = {
    META: HERO_META,
    ORDER: ['brick', 'nox', 'morta', 'veil', 'jet', 'miso', 'volt', 'imp'],
    build: function (id) {
      var fn = BUILDERS[id];
      if (!fn) throw new Error('unknown hero: ' + id);
      return fn();
    }
  };
})();
