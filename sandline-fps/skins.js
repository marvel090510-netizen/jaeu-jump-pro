/* SANDLINE v3 — WEAPON SKINS (6종 전체 무료 해제 · 상점 대비 메타데이터 포함)
 *
 * window.SL.Skins
 *   .list                       스킨 6종 메타 배열 (id, name, rarity, price, unlocked, swatchCss, tracerColor, muzzleColor, sparkColor)
 *   .getCurrentId() / .setCurrentId(id)     localStorage 'sandline.skin' 저장 + 등록된 모든 총기에 즉시 재적용
 *   .getCurrent()               현재 스킨 메타
 *   .applyToWeapon(root, id)    임의의 GLTF 총기 root(Object3D)에 절차적 PBR 스킨 적용 (원본 머티리얼 불변 · 복제 캐싱 · UV 자동 박스 투영)
 *   .update(dt)                 마그마 용암 emissive 맥동 등 실시간 펄스 (loop에서 호출)
 *
 * 모든 텍스처는 캔버스로 즉석 생성하는 절차적 PBR(albedo / roughness / metalness / emissive / bump)입니다.
 * 외부 에셋 0개 · index.html / weapons.js / game.js 수정 없이 독립 동작합니다.
 */
(function () {
  const SL = (window.SL = window.SL || {});
  const T = window.THREE;
  if (!T) return;

  const STORE_KEY = 'sandline.skin';

  // =====================================================================
  // 1. 스킨 메타데이터 (상점 붙이기 대비: id / rarity / price / unlocked)
  // =====================================================================
  const DEFS = [
    {
      id: 'obsidian', name: '옵시디언 블랙', rarity: 'common', rarityKo: '일반', price: 0, unlocked: true,
      desc: '매트 옵시디언 바디 + 브러시드 티타늄 엣지 · 기본 흰/노랑 트레이서',
      swatchCss: 'linear-gradient(135deg,#0b0d11 0%,#1e2229 46%,#8d98a8 68%,#23272e 100%)',
      tracerColor: 0xfff0c2, muzzleColor: 0xffd28a, sparkColor: 0xffe3a0,
      sparkColors: [0xffe3a0, 0xfff3cf, 0xffffff],
      slots: { OBS: 'body', SATIN: 'body', OBSD: 'body', GRIP: 'body', TI: 'metal', STEEL: 'metal', body: 'body', metal: 'metal' }
    },
    {
      id: 'kintsugi', name: '킨츠기 흑금', rarity: 'legendary', rarityKo: '전설', price: 2500, unlocked: true,
      desc: '무광 블랙 세라믹 위 24K 리퀴드 골드 균열 + 브러시드 골드 트림 · 황금 트레이서',
      swatchCss: 'radial-gradient(circle at 68% 32%,#ffe6a0 0 7%,transparent 8%),radial-gradient(circle at 30% 70%,#e5b24c 0 5%,transparent 6%),linear-gradient(135deg,#0e0e11 0%,#19191d 48%,#a67a28 100%)',
      tracerColor: 0xffcb52, muzzleColor: 0xffd66a, sparkColor: 0xffc247,
      sparkColors: [0xffd166, 0xffe8a8, 0xffffff],
      slots: { OBS: 'body', SATIN: 'body', OBSD: 'body', GRIP: 'body', TI: 'metal', STEEL: 'metal', body: 'body', metal: 'metal' }
    },
    {
      id: 'frost', name: '빙결 크리스탈', rarity: 'epic', rarityKo: '에픽', price: 1800, unlocked: true,
      desc: '프로스트 아이스 크리스탈 패턴 + 실버 스틸 + 은은한 청백 발광 · 냉기 트레이서',
      swatchCss: 'linear-gradient(135deg,#eff9ff 0%,#a8d8f0 34%,#5f9fca 66%,#e8f7ff 100%)',
      tracerColor: 0xa8e9ff, muzzleColor: 0x8fdcff, sparkColor: 0xc4f2ff,
      sparkColors: [0x9fe3ff, 0xd9f6ff, 0xffffff],
      slots: { OBS: 'body', SATIN: 'body', OBSD: 'body', GRIP: 'body', TI: 'metal', STEEL: 'metal', body: 'body', metal: 'metal' }
    },
    {
      id: 'magma', name: '마그마 용암', rarity: 'legendary', rarityKo: '전설', price: 2500, unlocked: true,
      desc: '갈라진 검은 현무암 사이 타오르는 적열 용암 균열(실시간 맥동 emissive) · 화염 트레이서',
      swatchCss: 'radial-gradient(circle at 36% 42%,#ffe08a 0 6%,#ff7a1c 13%,transparent 34%),linear-gradient(135deg,#17100e 0%,#3a1c12 46%,#ff6a14 100%)',
      tracerColor: 0xff7a1f, muzzleColor: 0xff8a2a, sparkColor: 0xff6a14,
      sparkColors: [0xff7a1f, 0xffc24a, 0xfff0a0],
      slots: { OBS: 'body', SATIN: 'body', OBSD: 'body', GRIP: 'body', TI: 'metal', STEEL: 'metal', body: 'body', metal: 'metal' }
    },
    {
      id: 'sakura', name: '벚꽃 흑금', rarity: 'epic', rarityKo: '에픽', price: 1800, unlocked: true,
      desc: '진주빛 화이트 + 제트블랙 래커 위 핑크 벚꽃 가지 · 로즈골드 트림 · 핑크 트레이서',
      swatchCss: 'radial-gradient(circle at 30% 30%,#f7b6ce 0 9%,transparent 22%),linear-gradient(135deg,#f3efe9 0%,#f2c6d6 38%,#16161a 64%,#2b2127 100%)',
      tracerColor: 0xff9ec4, muzzleColor: 0xffb3d1, sparkColor: 0xff8fb8,
      sparkColors: [0xff9ec4, 0xffd0e2, 0xffffff],
      slots: { OBS: 'dark', SATIN: 'light', OBSD: 'dark', GRIP: 'dark', TI: 'metal', STEEL: 'metal', body: 'dark', metal: 'metal' }
    },
    {
      id: 'marble', name: '로열 화이트 대리석', rarity: 'epic', rarityKo: '에픽', price: 2000, unlocked: true,
      desc: '연회색 베인이 흐르는 화이트 카라라 대리석 + 샴페인 골드 트림 · 순백/골드 트레이서',
      swatchCss: 'linear-gradient(135deg,#f7f7f5 0%,#e2e4e6 42%,#c3a468 78%,#e9dcb8 100%)',
      tracerColor: 0xfff1cf, muzzleColor: 0xffe6a8, sparkColor: 0xffe08a,
      sparkColors: [0xfff1cf, 0xffe08a, 0xffffff],
      slots: { OBS: 'body', SATIN: 'body', OBSD: 'body', GRIP: 'body', TI: 'metal', STEEL: 'metal', body: 'body', metal: 'metal' }
    }
  ];
  const SKIN_MAP = {};
  DEFS.forEach(function (d) { SKIN_MAP[d.id] = d; });

  // =====================================================================
  // 2. 캔버스 · 노이즈 · 보로노이 헬퍼 (전부 타일링 가능하도록 주기 노이즈)
  // =====================================================================
  function cv(s) { const c = document.createElement('canvas'); c.width = c.height = s; return c; }
  function mkBuf(S) { return { s: S, d: new Uint8ClampedArray(S * S * 4) }; }
  function flushBuf(b) {
    const c = cv(b.s), x = c.getContext('2d');
    const img = x.createImageData(b.s, b.s);
    const d = img.data, src = b.d;
    for (let i = 0; i < src.length; i += 4) { d[i] = src[i]; d[i + 1] = src[i + 1]; d[i + 2] = src[i + 2]; d[i + 3] = 255; }
    x.putImageData(img, 0, 0);
    return c;
  }
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function cl(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function cl01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
  function sm(e0, e1, x) { const t = cl((x - e0) / (e1 - e0)); return t * t * (3 - 2 * t); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function hash2(ix, iy, seed) {
    let h = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  }
  // periodic value noise: x∈[0,px), y∈[0,py) 타일 경계에서 이어짐
  function vn(x, y, px, py, seed) {
    const x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % px) + px) % px, xb = (xa + 1) % px;
    const ya = ((y0 % py) + py) % py, yb = (ya + 1) % py;
    const a = hash2(xa, ya, seed), b = hash2(xb, ya, seed), c = hash2(xa, yb, seed), d = hash2(xb, yb, seed);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  }
  function fbm(u, v, period, oct, seed) {
    let s = 0, amp = 0.5, n = 0, f = 1;
    for (let i = 0; i < oct; i++) {
      s += vn(u * f * period, v * f * period, period * f, period * f, seed + i * 131) * amp;
      n += amp; amp *= 0.5; f *= 2;
    }
    return s / n;
  }
  function vorSeeds(gridN, seed) {
    const r = rng(seed), out = [];
    for (let j = 0; j < gridN; j++) for (let i = 0; i < gridN; i++) {
      out.push({ x: (i + 0.12 + r() * 0.76) / gridN, y: (j + 0.12 + r() * 0.76) / gridN, h: r(), a: r(), b: r() });
    }
    return out;
  }
  // 모듈 스크래치 (픽셀 루프에서 할당 없이 결과 회수)
  let _d1 = 0, _d2 = 0, _id = 0, _sx = 0, _sy = 0;
  function voronoi2(u, v, seeds) {
    let d1 = 9, d2 = 9, id = 0, sx = 0, sy = 0;
    for (let k = 0; k < seeds.length; k++) {
      const p = seeds[k];
      let dx = u - p.x; if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
      let dy = v - p.y; if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
      const d = dx * dx + dy * dy;
      if (d < d1) { d2 = d1; d1 = d; id = k; sx = dx; sy = dy; } else if (d < d2) { d2 = d; }
    }
    _d1 = Math.sqrt(d1); _d2 = Math.sqrt(d2); _id = id; _sx = sx; _sy = sy;
  }
  function ctex(canvas, srgb, repeat) {
    const t = new T.CanvasTexture(canvas);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.anisotropy = 4;
    if (srgb) t.encoding = T.sRGBEncoding;
    if (repeat) t.repeat.set(repeat, repeat);
    t.needsUpdate = true;
    return t;
  }
  function makeSet(o) {
    const rp = o.repeat || 1.5;
    return {
      map: ctex(o.albedo, true, rp),
      orm: ctex(o.orm, false, rp),
      emi: o.emi ? ctex(o.emi, true, rp) : null,
      bump: o.bump ? ctex(o.bump, false, rp) : null,
      bumpScale: o.bumpScale || 0,
      env: o.env || 1.0,
      emiIntensity: o.emiIntensity || 0,
      pulse: o.pulse || null
    };
  }
  // 금속 브러시드 텍스처 (골드/로즈골드/샴페인골드/티타늄/실버 공용)
  function genBrushedMetal(S, o) {
    const A = mkBuf(S), O = mkBuf(S), E = (o.emi ? mkBuf(S) : null);
    const rv = o.roughVar === undefined ? 0.12 : o.roughVar;
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const s1 = vn(u * 3, v * 110, 3, 110, o.seed);
        const s2 = vn(u * 8, v * 250, 8, 250, o.seed + 6);
        const t = 0.74 + 0.22 * s1 + 0.12 * s2;
        const r = o.r * t, g = o.g * t, b = o.b * t;
        A.d[k] = r; A.d[k + 1] = g; A.d[k + 2] = b;
        const rough = o.rough + rv * (1 - s1) + 0.03 * s2;
        O.d[k] = 255; O.d[k + 1] = rough * 255; O.d[k + 2] = o.metal * 255;
        if (E) { E.d[k] = r * o.emi; E.d[k + 1] = g * o.emi; E.d[k + 2] = b * o.emi; }
      }
    }
    return { alb: flushBuf(A), orm: flushBuf(O), emi: E ? flushBuf(E) : null };
  }

  // =====================================================================
  // 3. 스킨별 절차적 텍스처 생성기
  // =====================================================================

  // ---- 1) 옵시디언 블랙 (기본) ----------------------------------------
  function genObsidian() {
    const S = 256;
    const A = mkBuf(S), O = mkBuf(S);
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const n = fbm(u * 4, v * 4, 4, 4, 11);
        const cloud = fbm(u * 2, v * 2, 2, 3, 23);
        const grain = (hash2(x, y, 7) - 0.5) * 4;
        const b = 20 + n * 12 + cloud * 8 + grain;
        A.d[k] = b; A.d[k + 1] = b * 1.03; A.d[k + 2] = b * 1.13;
        const rough = 0.50 + (n - 0.5) * 0.24;
        const metal = 0.26 + (cloud - 0.5) * 0.14;
        O.d[k] = 255; O.d[k + 1] = rough * 255; O.d[k + 2] = metal * 255;
      }
    }
    const ti = genBrushedMetal(256, { r: 112, g: 122, b: 138, rough: 0.22, metal: 0.95, emi: 0, seed: 31 });
    return {
      sets: {
        body: makeSet({ albedo: flushBuf(A), orm: flushBuf(O), repeat: 2.0, env: 0.9 }),
        metal: makeSet({ albedo: ti.alb, orm: ti.orm, repeat: 2.4, env: 1.6 })
      }
    };
  }

  // ---- 2) 킨츠기 흑금 (legendary) -------------------------------------
  function genKintsugi() {
    const S = 512;
    const seeds = vorSeeds(8, 101);
    const A = mkBuf(S), O = mkBuf(S), E = mkBuf(S), B = mkBuf(S);
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const wu = (vn(u * 3, v * 3, 3, 3, 41) - 0.5) * 0.045 + (vn(u * 7, v * 7, 7, 7, 43) - 0.5) * 0.026 + (vn(u * 13, v * 13, 13, 13, 45) - 0.5) * 0.012;
        const wv = (vn(u * 3, v * 3, 3, 3, 47) - 0.5) * 0.045 + (vn(u * 7, v * 7, 7, 7, 49) - 0.5) * 0.026 + (vn(u * 13, v * 13, 13, 13, 51) - 0.5) * 0.012;
        let uu = u + wu; uu -= Math.floor(uu);
        let vv = v + wv; vv -= Math.floor(vv);
        voronoi2(uu, vv, seeds);
        const edgePx = (_d2 - _d1) * 0.5 * S;
        const wn = vn(u * 4, v * 4, 4, 4, 53);
        const wn2 = vn(u * 11, v * 11, 11, 11, 57);
        const halfW = (0.55 + 1.95 * wn * wn) * (0.55 + 0.85 * wn2);   // 가는 균열 ~ 굵은 금맥
        const t = cl01(edgePx / (halfW * 1.55));
        const crack = 1 - sm(0.55, 1.0, t);            // 1 = 균열 중심
        const halo = 1 - sm(0.0, 2.2, t);              // 균열 주변 어두운 베벨
        const n = fbm(u * 4, v * 4, 4, 4, 11);
        const fine = (hash2(x, y, 17) - 0.5) * 5;
        let b = 19 + n * 12 + fine;
        const rimK = 1 - halo * 0.45;
        const br = b * 1.02 * rimK, bg = b * rimK, bb = b * 1.12 * rimK;
        // 24K 골드 그라디언트 (중심 밝은 금 → 가장자리 짙은 금)
        let gr, gg, gb;
        if (t < 0.4) { const q = t / 0.4; gr = mix(255, 220, q); gg = mix(212, 150, q); gb = mix(112, 40, q); }
        else { const q = cl01((t - 0.4) / 0.6); gr = mix(220, 122, q); gg = mix(150, 78, q); gb = mix(40, 12, q); }
        const m = crack;
        A.d[k] = mix(br, gr, m); A.d[k + 1] = mix(bg, gg, m); A.d[k + 2] = mix(bb, gb, m);
        const bodyR = 0.40 + (n - 0.5) * 0.20 + (wn - 0.5) * 0.08;
        const goldR = 0.13 + (wn - 0.5) * 0.06;
        O.d[k] = 255;
        O.d[k + 1] = mix(bodyR, goldR, m) * 255;
        O.d[k + 2] = mix(0.22, 1.0, m) * 255;
        const eg = m * (0.20 + 0.28 * (1 - t));
        E.d[k] = gr * eg; E.d[k + 1] = gg * eg; E.d[k + 2] = gb * eg;
        const bh = mix(120 + (n - 0.5) * 30, 235 - 50 * t, m);
        B.d[k] = bh; B.d[k + 1] = bh; B.d[k + 2] = bh;
      }
    }
    const gold = genBrushedMetal(256, { r: 200, g: 148, b: 44, rough: 0.17, metal: 0.98, emi: 0.26, seed: 61 });
    return {
      sets: {
        body: makeSet({
          albedo: flushBuf(A), orm: flushBuf(O), emi: flushBuf(E), bump: flushBuf(B),
          bumpScale: 0.018, repeat: 2.3, env: 1.0, emiIntensity: 0.9
        }),
        metal: makeSet({
          albedo: gold.alb, orm: gold.orm, emi: gold.emi,
          repeat: 2.4, env: 1.6, emiIntensity: 0.45
        })
      }
    };
  }

  // ---- 3) 빙결 크리스탈 (epic) ----------------------------------------
  function genFrost() {
    const S = 512;
    const seeds = vorSeeds(7, 201);
    const A = mkBuf(S), O = mkBuf(S), E = mkBuf(S), B = mkBuf(S);
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const wu = (vn(u * 3, v * 3, 3, 3, 241) - 0.5) * 0.035;
        const wv = (vn(u * 3, v * 3, 3, 3, 247) - 0.5) * 0.035;
        let uu = u + wu; uu -= Math.floor(uu);
        let vv = v + wv; vv -= Math.floor(vv);
        voronoi2(uu, vv, seeds);
        const edgePx = (_d2 - _d1) * 0.5 * S;
        const p = seeds[_id];
        const h = p.h;
        let cr, cg, cb;
        if (h < 0.30) { cr = 168; cg = 200; cb = 222; }        // 스노우 화이트 아이스
        else if (h < 0.58) { cr = 126; cg = 170; cb = 200; }   // 페일 블루
        else if (h < 0.82) { cr = 86; cg = 134; cb = 172; }    // 미드 아이스 블루
        else { cr = 52; cg = 94; cb = 132; }                   // 딥 스틸 블루 샤드
        // 셀 내부 패싯 그라디언트 (결정면 반사)
        const d = Math.max(_d1, 1e-4);
        const facet = (-_sx * 0.52 + _sy * 0.68) / d;
        const fb = 1 + facet * 0.15;
        const cloud = fbm(u * 4, v * 4, 4, 4, 277);
        const wisp = sm(0.52, 0.86, cloud);
        let r = cr * fb, g = cg * fb, b = cb * fb;
        r = mix(r, 224, wisp * 0.36); g = mix(g, 240, wisp * 0.36); b = mix(b, 252, wisp * 0.36);
        const line = 1 - sm(0.5, 2.0, edgePx);
        const glow = 1 - sm(1.2, 9.0, edgePx);
        const wl = Math.max(line * 0.92, glow * 0.18);
        r = mix(r, 240, wl); g = mix(g, 250, wl); b = mix(b, 255, wl);
        A.d[k] = r; A.d[k + 1] = g; A.d[k + 2] = b;
        const cellRough = 0.13 + p.a * 0.22;
        const cellMetal = 0.14 + p.b * 0.30;
        O.d[k] = 255;
        O.d[k + 1] = mix(cellRough, 0.07, line) * 255;
        O.d[k + 2] = mix(cellMetal, 0.25, line) * 255;
        const inner = 0.07 + 0.07 * facet;
        const eL = line * 0.72 + glow * 0.22 + inner;
        E.d[k] = 62 * eL + 30 * line;
        E.d[k + 1] = 142 * eL + 24 * line;
        E.d[k + 2] = 225 * eL;
        const bh = 128 + facet * 70 + line * 60;
        B.d[k] = bh; B.d[k + 1] = bh; B.d[k + 2] = bh;
      }
    }
    const silver = genBrushedMetal(256, { r: 120, g: 136, b: 156, rough: 0.17, metal: 0.97, emi: 0.12, seed: 261 });
    return {
      sets: {
        body: makeSet({
          albedo: flushBuf(A), orm: flushBuf(O), emi: flushBuf(E), bump: flushBuf(B),
          bumpScale: 0.03, repeat: 2.0, env: 0.76, emiIntensity: 0.46
        }),
        metal: makeSet({
          albedo: silver.alb, orm: silver.orm, emi: silver.emi,
          repeat: 2.4, env: 1.35, emiIntensity: 0.3
        })
      }
    };
  }

  // ---- 4) 마그마 용암 (legendary) -------------------------------------
  function genMagmaTex(S, gridN, seed, metal) {
    const seeds = vorSeeds(gridN, seed);
    const A = mkBuf(S), O = mkBuf(S), E = mkBuf(S), B = mkBuf(S);
    const sc = S / 512;
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const wu = (vn(u * 3, v * 3, 3, 3, seed + 7) - 0.5) * 0.06 + (vn(u * 6, v * 6, 6, 6, seed + 9) - 0.5) * 0.028;
        const wv = (vn(u * 3, v * 3, 3, 3, seed + 13) - 0.5) * 0.06 + (vn(u * 6, v * 6, 6, 6, seed + 17) - 0.5) * 0.028;
        let uu = u + wu; uu -= Math.floor(uu);
        let vv = v + wv; vv -= Math.floor(vv);
        voronoi2(uu, vv, seeds);
        const edgePx = (_d2 - _d1) * 0.5 * S;
        const p = seeds[_id];
        const heat = vn(u * 5, v * 5, 5, 5, seed + 23);
        const coreW = (0.8 + 1.1 * heat) * sc;
        const glowW = (5.0 + 6.0 * heat) * sc;
        const tt = cl01(edgePx / glowW);
        const hot = 1 - sm(coreW * 0.35, coreW * 1.5, edgePx);
        const glow = 1 - sm(0.0, 1.0, tt);
        const n = fbm(u * 5, v * 5, 5, 4, seed + 29);
        const ridge = 1 - Math.abs(fbm(u * 7, v * 7, 7, 3, seed + 41) * 2 - 1);
        const grain = (hash2(x, y, seed + 31) - 0.5) * 7;
        const csh = 0.72 + p.h * 0.55;
        let b0 = (11 + n * 13 + ridge * ridge * 8 + grain * 0.8) * csh;
        if (metal) b0 = (30 + n * 17 + ridge * ridge * 10 + grain * 0.8) * csh * 0.85;
        let br = b0 * 1.06, bg = b0 * 0.97, bb = b0 * 0.92;
        const rim = 1 - glow * 0.5; br *= rim; bg *= rim; bb *= rim;
        let mr, mg, mb;
        if (tt < 0.14) { const q = tt / 0.14; mr = 255; mg = mix(206, 128, q); mb = mix(96, 26, q); }
        else if (tt < 0.5) { const q = (tt - 0.14) / 0.36; mr = mix(255, 176, q); mg = mix(128, 42, q); mb = mix(26, 6, q); }
        else { const q = (tt - 0.5) / 0.5; mr = mix(176, 8, q); mg = mix(42, 2, q); mb = mix(6, 0, q); }
        const gmask = cl01(glow * 1.18);
        A.d[k] = mix(br, mr, gmask); A.d[k + 1] = mix(bg, mg, gmask); A.d[k + 2] = mix(bb, mb, gmask);
        const rockR = metal ? (0.36 + (n - 0.5) * 0.16) : (0.80 + (n - 0.5) * 0.16);
        const rockM = metal ? 0.88 : 0.10;
        O.d[k] = 255;
        O.d[k + 1] = mix(rockR, 0.32, gmask) * 255;
        O.d[k + 2] = mix(rockM, 0.02, gmask) * 255;
        const eI = hot * 0.72 + glow * 0.38;
        E.d[k] = mr * eI * 0.95;
        E.d[k + 1] = mg * eI * 0.90;
        E.d[k + 2] = mb * eI * 0.82;
        const bh = mix(122 + n * 28 + ridge * ridge * 16 + csh * 14, 40, glow * 0.95);
        B.d[k] = bh; B.d[k + 1] = bh; B.d[k + 2] = bh;
      }
    }
    return { alb: flushBuf(A), orm: flushBuf(O), emi: flushBuf(E), bump: flushBuf(B) };
  }
  function genMagmaAll() {
    const body = genMagmaTex(512, 6, 301, false);
    const metal = genMagmaTex(256, 4, 331, true);
    return {
      sets: {
        body: makeSet({
          albedo: body.alb, orm: body.orm, emi: body.emi, bump: body.bump,
          bumpScale: 0.011, repeat: 2.0, env: 0.85, emiIntensity: 1.05, pulse: { amp: 0.34, speed: 2.3 }
        }),
        metal: makeSet({
          albedo: metal.alb, orm: metal.orm, emi: metal.emi, bump: metal.bump,
          bumpScale: 0.009, repeat: 2.2, env: 1.4, emiIntensity: 0.85, pulse: { amp: 0.28, speed: 2.0 }
        })
      }
    };
  }

  // ---- 5) 벚꽃 흑금 (epic) ---------------------------------------------
  function wrapDraw(x, y, pad, S, fn) {
    const xs = [0]; if (x - pad < 0) xs.push(S); if (x + pad > S) xs.push(-S);
    const ys = [0]; if (y - pad < 0) ys.push(S); if (y + pad > S) ys.push(-S);
    for (let i = 0; i < xs.length; i++) for (let j = 0; j < ys.length; j++) fn(x + xs[i], y + ys[j]);
  }
  function drawBlossom(ctx, x, y, r, rot, seed, mode, dark) {
    const rnd = rng(seed);
    const jit = [], st = [];
    for (let i = 0; i < 5; i++) jit.push((rnd() - 0.5) * 0.2);
    for (let i = 0; i < 7; i++) st.push([rnd() * 6.2832, 0.2 + rnd() * 0.22]);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);
    if (mode === 'emi') {
      for (let i = 0; i < 5; i++) {
        ctx.save(); ctx.rotate((i * 2 * Math.PI) / 5 + jit[i]);
        ctx.fillStyle = 'rgba(255,150,196,0.55)';
        ctx.beginPath();
        ctx.moveTo(r * 0.08, 0);
        ctx.bezierCurveTo(r * 0.28, -r * 0.52, r * 0.72, -r * 0.5, r * 0.98, -r * 0.14);
        ctx.quadraticCurveTo(r * 0.84, 0, r * 0.98, r * 0.14);
        ctx.bezierCurveTo(r * 0.72, r * 0.5, r * 0.28, r * 0.52, r * 0.08, 0);
        ctx.closePath(); ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(255,205,228,0.7)';
      ctx.beginPath(); ctx.arc(0, 0, r * 0.2, 0, 6.2832); ctx.fill();
      ctx.restore();
      return;
    }
    const base = dark ? [226, 96, 142] : [210, 74, 122];
    const midc = dark ? [242, 140, 178] : [238, 124, 164];
    const tipc = dark ? [254, 190, 214] : [252, 176, 202];
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.rotate((i * 2 * Math.PI) / 5 + jit[i]);
      const g = ctx.createLinearGradient(0, 0, r, 0);
      g.addColorStop(0, 'rgb(' + base[0] + ',' + base[1] + ',' + base[2] + ')');
      g.addColorStop(0.55, 'rgb(' + midc[0] + ',' + midc[1] + ',' + midc[2] + ')');
      g.addColorStop(1, 'rgb(' + tipc[0] + ',' + tipc[1] + ',' + tipc[2] + ')');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(r * 0.08, 0);
      ctx.bezierCurveTo(r * 0.28, -r * 0.52, r * 0.72, -r * 0.5, r * 0.98, -r * 0.14);
      ctx.quadraticCurveTo(r * 0.84, 0, r * 0.98, r * 0.14);
      ctx.bezierCurveTo(r * 0.72, r * 0.5, r * 0.28, r * 0.52, r * 0.08, 0);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = dark ? 'rgba(170,52,98,0.42)' : 'rgba(146,36,82,0.5)';
      ctx.lineWidth = Math.max(0.7, r * 0.07); ctx.stroke();
      ctx.restore();
    }
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, r * 0.36);
    cg.addColorStop(0, 'rgba(118,16,58,0.95)'); cg.addColorStop(0.5, 'rgba(184,44,92,0.8)'); cg.addColorStop(1, 'rgba(184,44,92,0)');
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(0, 0, r * 0.36, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(255,244,248,0.85)'; ctx.lineWidth = Math.max(0.5, r * 0.04);
    for (let i = 0; i < 7; i++) {
      const a = st[i][0], l = r * st[i][1];
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * l, Math.sin(a) * l); ctx.stroke();
      ctx.fillStyle = 'rgba(255,250,222,0.95)';
      ctx.beginPath(); ctx.arc(Math.cos(a) * l, Math.sin(a) * l, Math.max(0.7, r * 0.055), 0, 6.2832); ctx.fill();
    }
    ctx.restore();
  }
  function drawLoosePetal(ctx, x, y, r, rot, mode, dark) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot);
    if (mode === 'emi') ctx.fillStyle = 'rgba(255,150,196,0.42)';
    else ctx.fillStyle = dark ? 'rgba(250,166,196,0.95)' : 'rgba(234,122,162,0.95)';
    ctx.beginPath();
    ctx.moveTo(-r, 0);
    ctx.bezierCurveTo(-r * 0.5, -r * 0.78, r * 0.45, -r * 0.62, r, -r * 0.1);
    ctx.quadraticCurveTo(r * 0.82, 0, r, r * 0.1);
    ctx.bezierCurveTo(r * 0.45, r * 0.62, -r * 0.5, r * 0.78, -r, 0);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawBranches(ctx, segs, S, color) {
    ctx.strokeStyle = color; ctx.lineCap = 'round';
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const pad = s.w + 2;
      const xs = [0]; if (s.x1 < pad || s.x2 < pad) xs.push(S); if (s.x1 > S - pad || s.x2 > S - pad) xs.push(-S);
      const ys = [0]; if (s.y1 < pad || s.y2 < pad) ys.push(S); if (s.y1 > S - pad || s.y2 > S - pad) ys.push(-S);
      ctx.lineWidth = s.w;
      for (let a = 0; a < xs.length; a++) for (let b = 0; b < ys.length; b++) {
        ctx.beginPath(); ctx.moveTo(s.x1 + xs[a], s.y1 + ys[b]); ctx.lineTo(s.x2 + xs[a], s.y2 + ys[b]); ctx.stroke();
      }
    }
  }
  function genSakuraSet(S, dark, seed) {
    const ca = cv(S), co = cv(S), ce = cv(S);
    const a = ca.getContext('2d'), o = co.getContext('2d'), e = ce.getContext('2d');
    const r = rng(seed);
    // 래커 베이스
    a.fillStyle = dark ? '#111115' : '#e2dcd2';
    a.fillRect(0, 0, S, S);
    for (let i = 0; i < 9; i++) {
      const x = r() * S, y = r() * S, rad = 50 + r() * 130;
      const col = dark ? (i % 2 ? 'rgba(46,46,58,0.22)' : 'rgba(2,2,6,0.26)') : (i % 2 ? 'rgba(255,255,255,0.5)' : 'rgba(212,200,186,0.4)');
      for (let ox = -S; ox <= S; ox += S) for (let oy = -S; oy <= S; oy += S) {
        const g = a.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad);
        g.addColorStop(0, col); g.addColorStop(1, dark ? 'rgba(0,0,0,0)' : 'rgba(255,255,255,0)');
        a.fillStyle = g; a.beginPath(); a.arc(x + ox, y + oy, rad, 0, 6.2832); a.fill();
      }
    }
    o.fillStyle = dark ? 'rgb(255,56,28)' : 'rgb(255,82,16)'; o.fillRect(0, 0, S, S);
    e.fillStyle = '#000000'; e.fillRect(0, 0, S, S);

    // 가지 생성 (타일 전체를 고르게 가로질러야 UV 박스 투영 밴드에서도 꽃이 보임)
    const segs = [], anchors = [];
    function grow(x, y, ang, len, w, depth) {
      const step = len / 9;
      let cx = x, cy = y, ca2 = ang;
      for (let i = 0; i < 9; i++) {
        const nw = Math.max(0.8, w * (1 - i / 11));
        const nx = cx + Math.cos(ca2) * step, ny = cy + Math.sin(ca2) * step;
        segs.push({ x1: cx, y1: cy, x2: nx, y2: ny, w: nw });
        if (depth < 2 && i > 0 && r() < 0.5) {
          const side = r() < 0.5 ? -1 : 1;
          grow(nx, ny, ca2 + side * (0.45 + r() * 0.5), len * (0.3 + r() * 0.22), nw * 0.62, depth + 1);
        }
        if (r() < (depth === 0 ? 0.9 : 0.72)) {
          const off = (r() - 0.5) * 38;
          anchors.push({
            x: nx + Math.cos(ca2 + Math.PI / 2) * off, y: ny + Math.sin(ca2 + Math.PI / 2) * off,
            r: 9 + r() * 7, seed: (r() * 1e9) | 0, rot: r() * 6.2832
          });
        }
        cx = nx; cy = ny; ca2 += (r() - 0.5) * 0.42;
      }
    }
    grow(S * 0.02, S * (0.1 + r() * 0.25), 0.3 + r() * 0.35, S * (0.58 + r() * 0.18), 5.6 + r() * 1.4, 0);
    grow(S * (0.55 + r() * 0.15), S * 0.99, -1.22 + r() * 0.4, S * (0.46 + r() * 0.2), 4.6 + r(), 0);
    grow(S * 0.99, S * (0.58 + r() * 0.25), Math.PI + 0.2 + r() * 0.25, S * (0.44 + r() * 0.18), 4.2 + r(), 0);
    grow(S * (0.1 + r() * 0.3), S * (0.52 + r() * 0.2), -0.75 + r() * 0.5, S * (0.3 + r() * 0.15), 3.2, 1);
    grow(S * (0.5 + r() * 0.3), S * (0.12 + r() * 0.2), 0.25 + r() * 0.4, S * (0.34 + r() * 0.15), 3.0, 1);
    grow(S * (0.36 + r() * 0.3), S * 0.96, -1.4 + r() * 0.3, S * (0.26 + r() * 0.12), 2.6, 1);

    const blossoms = anchors.slice(0, 70);
    for (let i = 0; i < 58; i++) blossoms.push({ x: r() * S, y: r() * S, r: 8 + r() * 7, seed: (r() * 1e9) | 0, rot: r() * 6.2832 });
    const petals = [];
    for (let i = 0; i < 50; i++) petals.push({ x: r() * S, y: r() * S, r: 4 + r() * 4, rot: r() * 6.2832 });

    drawBranches(a, segs, S, dark ? 'rgba(150,104,98,0.92)' : 'rgba(84,56,50,0.95)');

    for (let i = 0; i < blossoms.length; i++) {
      const b = blossoms[i];
      wrapDraw(b.x, b.y, b.r * 1.5, S, function (px, py) {
        drawBlossom(a, px, py, b.r, b.rot, b.seed, 'alb', dark);
        drawBlossom(e, px, py, b.r, b.rot, b.seed, 'emi', dark);
      });
    }
    for (let i = 0; i < petals.length; i++) {
      const pt = petals[i];
      wrapDraw(pt.x, pt.y, pt.r * 1.5, S, function (px, py) {
        drawLoosePetal(a, px, py, pt.r, pt.rot, 'alb', dark);
        drawLoosePetal(e, px, py, pt.r, pt.rot, 'emi', dark);
      });
    }
    return { albedo: ca, orm: co, emi: ce };
  }
  function genSakuraAll() {
    const dark = genSakuraSet(512, true, 601);
    const light = genSakuraSet(512, false, 677);
    const rose = genBrushedMetal(256, { r: 192, g: 128, b: 122, rough: 0.19, metal: 0.97, emi: 0.14, seed: 71 });
    const rp = 1.55;
    return {
      sets: {
        dark: makeSet({ albedo: dark.albedo, orm: dark.orm, emi: dark.emi, repeat: rp, env: 0.86, emiIntensity: 0.42 }),
        light: makeSet({ albedo: light.albedo, orm: light.orm, emi: light.emi, repeat: rp, env: 0.72, emiIntensity: 0.34 }),
        metal: makeSet({ albedo: rose.alb, orm: rose.orm, emi: rose.emi, repeat: 2.2, env: 1.35, emiIntensity: 0.3 })
      }
    };
  }

  // ---- 6) 로열 화이트 대리석 (epic) -----------------------------------
  function genMarbleAll() {
    const S = 512;
    const A = mkBuf(S), O = mkBuf(S);
    let k = 0;
    for (let y = 0; y < S; y++) {
      const v = y / S;
      for (let x = 0; x < S; x++, k += 4) {
        const u = x / S;
        const n1 = fbm(u * 3, v * 3, 3, 5, 501);
        const n2 = fbm(u * 4, v * 4, 4, 4, 511);
        const wx = u + (n1 - 0.5) * 0.75, wy = v + (n1 - 0.5) * 0.75;
        // 주기 정수 계수 → 타일 이음매 없음
        const f1 = (wx * 1.0 + wy * 1.5) * 2.0;
        const m1 = Math.abs(Math.sin(f1 * Math.PI));
        const vein1 = Math.pow(1 - m1, 9);
        const halo1 = Math.pow(1 - m1, 2.5) * 0.35;
        const f2 = (wx * 1.5 - wy * 1.0 + 0.24) * 2.0 + (n2 - 0.5) * 1.3;
        const m2 = Math.abs(Math.sin(f2 * Math.PI));
        const vein2 = Math.pow(1 - m2, 14) * 0.85;
        const f3 = (wx * 2.0 + wy * 1.0 + 0.61) * 2.0;
        const m3 = Math.abs(Math.sin(f3 * Math.PI));
        const vein3 = Math.pow(1 - m3, 18) * 0.55;
        const cloud = fbm(u * 2, v * 2, 2, 4, 521);
        const fine = (hash2(x, y, 7) - 0.5) * 4;
        let r = 238, g = 239, b = 238;
        const ct = cl01((cloud - 0.32) * 1.1) * 0.62;
        r = mix(r, 212, ct); g = mix(g, 217, ct); b = mix(b, 224, ct);
        const hg = cl01(halo1) * 0.75;
        r = mix(r, 178, hg); g = mix(g, 185, hg); b = mix(b, 196, hg);
        const vg = cl01(vein1);
        r = mix(r, 78, vg * 0.92); g = mix(g, 86, vg * 0.92); b = mix(b, 100, vg * 0.92);
        const vg2 = cl01(vein2);
        r = mix(r, 122, vg2 * 0.64); g = mix(g, 130, vg2 * 0.64); b = mix(b, 142, vg2 * 0.64);
        const vg3 = cl01(vein3);
        r = mix(r, 142, vg3 * 0.58); g = mix(g, 149, vg3 * 0.58); b = mix(b, 160, vg3 * 0.58);
        A.d[k] = r + fine; A.d[k + 1] = g + fine; A.d[k + 2] = b + fine;
        const rough = 0.19 + 0.10 * cloud + 0.14 * vg;
        O.d[k] = 255; O.d[k + 1] = rough * 255; O.d[k + 2] = 0.03 * 255;
      }
    }
    const champagne = genBrushedMetal(256, { r: 196, g: 164, b: 104, rough: 0.18, metal: 0.98, emi: 0.14, seed: 541 });
    return {
      sets: {
        body: makeSet({ albedo: flushBuf(A), orm: flushBuf(O), repeat: 1.5, env: 0.88 }),
        metal: makeSet({ albedo: champagne.alb, orm: champagne.orm, emi: champagne.emi, repeat: 2.0, env: 1.6, emiIntensity: 0.3 })
      }
    };
  }

  const GENERATORS = {
    obsidian: genObsidian, kintsugi: genKintsugi, frost: genFrost,
    magma: genMagmaAll, sakura: genSakuraAll, marble: genMarbleAll
  };

  // =====================================================================
  // 4. 텍스처 캐시 · 머티리얼 복제 캐시 · 박스 UV 자동 투영
  // =====================================================================
  const texCache = {};       // skinId -> { sets: {...} }
  const matCache = {};       // origUuid|skinId|setKey -> cloned MeshStandardMaterial
  const pulses = [];         // { mat, base, amp, speed, phase }
  const origMats = new WeakMap(); // mesh -> original material (never mutated)
  const registry = [];       // applyToWeapon으로 등록된 weapon root들 (setCurrentId 시 자동 재적용)
  let animT = 0;

  function ensureTextures(skin) {
    let e = texCache[skin.id];
    if (!e) {
      e = texCache[skin.id] = GENERATORS[skin.id]();
    }
    return e;
  }

  const SKIP_RE = /^(GLASS|REDDOT|LENS|BORE|muzzle|eject)$/;
  function roleOfMaterial(mat, skin) {
    if (!mat || !mat.name) return null;           // 이름 없는 손/장갑 파츠는 절대 건드리지 않음
    const nm = mat.name;
    if (SKIP_RE.test(nm)) return null;            // 유리 · 레드닷 · 렌즈 · 총열 안쪽
    const slot = skin.slots[nm];
    if (slot) return slot;
    // 커스텀/차기 GLB용 자동 판별 (이름 prefix → 금속/본체)
    if (/^(TI|STEEL|METAL|TRIM|GOLD|SILVER|CHROME|IRON|ALLOY)/i.test(nm)) return 'metal';
    if (/^(OBS|SATIN|GRIP|BODY|POLY|RUBBER|PLASTIC|CERAMIC|LACQUER)/i.test(nm)) return 'body';
    if (mat.isMeshStandardMaterial) return (mat.metalness >= 0.65) ? 'metal' : 'body';
    return null;
  }
  function isGunMaterial(mat, skin) {
    if (!mat) return false;
    if (Array.isArray(mat)) return mat.some(function (m) { return roleOfMaterial(m, skin) !== null; });
    return roleOfMaterial(mat, skin) !== null;
  }

  // 평면(박스) UV 자동 생성: 정점 법선의 지배축에 따라 (z,y)/(z,x)/(x,y)를 모델 길이로 정규화해 기록
  function ensureBoxUV(geom, geoLen) {
    if (!geom || !geom.attributes || !geom.attributes.position) return;
    const key = Math.round(geoLen * 10000) / 10000;
    if (geom.userData && geom.userData.__slUvLen === key) return;
    const pos = geom.attributes.position;
    const nrm = geom.attributes.normal;
    if (!nrm) return;
    let uv = geom.attributes.uv;
    if (!uv || uv.count !== pos.count || !uv.array || uv.array.length < pos.count * 2) {
      uv = new T.BufferAttribute(new Float32Array(pos.count * 2), 2);
      geom.setAttribute('uv', uv);
    }
    const arr = uv.array, inv = 1 / Math.max(geoLen, 1e-5);
    for (let i = 0, n = pos.count; i < n; i++) {
      const x = pos.getX(i) * inv, y = pos.getY(i) * inv, z = pos.getZ(i) * inv;
      const ax = Math.abs(nrm.getX(i)), ay = Math.abs(nrm.getY(i)), az = Math.abs(nrm.getZ(i));
      let uu, vv;
      if (ax >= ay && ax >= az) { uu = z; vv = y; }        // ±X 측면: 길이(z) × 높이(y)
      else if (ay >= ax && ay >= az) { uu = z; vv = x; }   // ±Y 상·하면: 길이(z) × 폭(x)
      else { uu = x; vv = y; }                             // ±Z 전·후면
      arr[i * 2] = uu; arr[i * 2 + 1] = vv;
    }
    uv.needsUpdate = true;
    geom.userData.__slUvLen = key;
  }

  function buildMaterial(tset, orig, skin, setKey) {
    const m = new T.MeshStandardMaterial({
      name: (orig.name || 'MAT') + '__skin_' + skin.id,
      map: tset.map,
      roughnessMap: tset.orm, metalnessMap: tset.orm,
      roughness: 1.0, metalness: 1.0,
      envMap: SL.envCube || null,
      envMapIntensity: tset.env,
      emissive: tset.emi ? 0xffffff : 0x000000,
      emissiveMap: tset.emi || null,
      emissiveIntensity: tset.emi ? tset.emiIntensity : 0,
      bumpMap: tset.bump || null,
      bumpScale: tset.bump ? tset.bumpScale : 0,
      side: orig.side !== undefined ? orig.side : T.FrontSide,
      transparent: false,
      depthWrite: true
    });
    m.userData.__slSkin = true;
    m.userData.skinId = skin.id;
    if (tset.emi && tset.pulse) {
      pulses.push({ mat: m, base: tset.emiIntensity, amp: tset.pulse.amp, speed: tset.pulse.speed, phase: pulses.length * 1.7 });
    }
    return m;
  }

  function restore(root) {
    root.traverse(function (o) {
      if (!o.isMesh) return;
      const orig = origMats.get(o);
      if (orig) o.material = orig;
    });
    if (root.userData) root.userData.__slSkinId = null;
  }

  function skinMeta(skinId) {
    if (skinId && SKIN_MAP[skinId]) return SKIN_MAP[skinId];
    return SKIN_MAP[currentId] || DEFS[0];
  }

  function applyToWeapon(root, skinId) {
    if (!root || root.isMesh || typeof root.traverse !== 'function') return null;
    if (skinId === null || skinId === '__orig') { restore(root); return null; }
    const skin = skinMeta(skinId);
    const texEntry = ensureTextures(skin);
    root.updateMatrixWorld(true);

    const meshes = [];
    root.traverse(function (o) { if (o.isMesh && o.geometry && o.material) meshes.push(o); });

    // ---- 1) 총기 메시만 골라 모델 길이(로컬) 측정 → 박스 UV 스케일 ----
    const gunMeshes = meshes.filter(function (m) { return isGunMaterial(m.material, skin); });
    if (!gunMeshes.length) return null;

    const invRoot = new T.Matrix4().copy(root.matrixWorld).invert();
    const m4 = new T.Matrix4();
    const box = new T.Box3(), tb = new T.Box3();
    for (let i = 0; i < gunMeshes.length; i++) {
      const g = gunMeshes[i].geometry;
      if (!g.boundingBox) g.computeBoundingBox();
      m4.multiplyMatrices(invRoot, gunMeshes[i].matrixWorld);
      tb.copy(g.boundingBox).applyMatrix4(m4);
      box.union(tb);
    }
    const size = box.getSize(new T.Vector3());
    const maxDim = Math.max(size.x, size.y, size.z, 1e-4);

    // ---- 2) 머티리얼 교체 (원본 불변, 복제본 캐시로 0ms 스왑) ----
    let skinned = 0;
    for (let i = 0; i < meshes.length; i++) {
      const mesh = meshes[i];
      let orig = origMats.get(mesh);
      if (!orig) {
        orig = mesh.material;
        origMats.set(mesh, orig);
        if (mesh.userData) delete mesh.userData.__slOrigMat;
      }
      // geometry-space 모델 길이 = maxDim / mesh world scale
      m4.multiplyMatrices(invRoot, mesh.matrixWorld);
      const sc = m4.getMaxScaleOnAxis() || 1;
      const geoLen = maxDim / sc;

      const applyOne = function (om) {
        const role = roleOfMaterial(om, skin);
        if (!role) return om;
        const setKey = skin.slots[role] || role;
        const tset = texEntry.sets[setKey];
        if (!tset) return om;
        ensureBoxUV(mesh.geometry, geoLen);
        const ck = om.uuid + '|' + skin.id + '|' + setKey;
        let cm = matCache[ck];
        if (!cm) { cm = buildMaterial(tset, om, skin, setKey); matCache[ck] = cm; }
        return cm;
      };

      if (Array.isArray(orig)) {
        const arr = orig.map(applyOne);
        mesh.material = arr;
        for (let j = 0; j < arr.length; j++) if (arr[j] !== orig[j]) skinned++;
      } else {
        const nm = applyOne(orig);
        mesh.material = nm;
        if (nm !== orig) skinned++;
      }
    }
    if (root.userData) root.userData.__slSkinId = skin.id;
    if (registry.indexOf(root) < 0) registry.push(root);
    return skinned > 0 ? skin : null;
  }

  // =====================================================================
  // 5. 상태 · 공개 API
  // =====================================================================
  let currentId = 'obsidian';
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved && SKIN_MAP[saved]) currentId = saved;
  } catch (e) { }

  function getCurrentId() { return currentId; }
  function getCurrent() { return SKIN_MAP[currentId] || DEFS[0]; }
  function setCurrentId(id) {
    if (!SKIN_MAP[id]) return false;
    currentId = id;
    try { localStorage.setItem(STORE_KEY, id); } catch (e) { }
    for (let i = 0; i < registry.length; i++) {
      try { applyToWeapon(registry[i], id); } catch (e) { }
    }
    return true;
  }
  function applyAll(roots, skinId) {
    if (!roots) return 0;
    let n = 0;
    for (let i = 0; i < roots.length; i++) { if (applyToWeapon(roots[i], skinId)) n++; }
    return n;
  }
  function prewarm(ids) {
    const list = ids || DEFS.map(function (d) { return d.id; });
    for (let i = 0; i < list.length; i++) { if (SKIN_MAP[list[i]]) { try { ensureTextures(SKIN_MAP[list[i]]); } catch (e) { } } }
  }
  function update(dt) {
    animT += (typeof dt === 'number' && dt > 0) ? Math.min(dt, 0.1) : 0.016;
    for (let i = 0; i < pulses.length; i++) {
      const p = pulses[i];
      const w = 0.62 * Math.sin(animT * p.speed + p.phase) + 0.38 * Math.sin(animT * p.speed * 2.31 + p.phase * 1.71);
      p.mat.emissiveIntensity = p.base * (1 + p.amp * w);
    }
  }

  // 스킨 목록(공개) — UI가 그대로 쓸 수 있는 메타 객체 배열
  const list = DEFS.map(function (d) {
    return {
      id: d.id, name: d.name, rarity: d.rarity, rarityKo: d.rarityKo, price: d.price, unlocked: d.unlocked,
      desc: d.desc, swatchCss: d.swatchCss,
      tracerColor: d.tracerColor, muzzleColor: d.muzzleColor, sparkColor: d.sparkColor,
      sparkColors: d.sparkColors.slice()
    };
  });

  SL.Skins = {
    list: list,
    ids: DEFS.map(function (d) { return d.id; }),
    get: function (id) { return SKIN_MAP[id] ? list[DEFS.indexOf(SKIN_MAP[id])] : null; },
    getCurrentId: getCurrentId,
    setCurrentId: setCurrentId,
    getCurrent: getCurrent,
    applyToWeapon: applyToWeapon,
    applyAll: applyAll,
    prewarm: prewarm,
    update: update,
    // 내부 상태 디버그용 (읽기 전용으로 쓰세요)
    _state: function () { return { currentId: currentId, roots: registry.length, materials: Object.keys(matCache).length, pulses: pulses.length, textures: Object.keys(texCache) }; },
    _texCanvas: function (id, setKey, kind) { const e = texCache[id]; if (!e || !e.sets[setKey]) return null; const t = e.sets[setKey][kind || 'map']; return t && t.image ? t.image : null; }
  };

  // 유휴 시간에 나머지 스킨 텍스처를 미리 구워 두어 첫 스왑도 즉시 되게 (모바일 배려: 한 번에 하나씩)
  if (typeof window.requestIdleCallback === 'function') {
    let pi = 0;
    const idle = function (deadline) {
      while (pi < DEFS.length && (!deadline || deadline.timeRemaining() > 12)) {
        const id = DEFS[pi++].id;
        if (!texCache[id]) { try { ensureTextures(SKIN_MAP[id]); } catch (e) { } }
      }
      if (pi < DEFS.length) window.requestIdleCallback(idle, { timeout: 2500 });
    };
    try { window.requestIdleCallback(idle, { timeout: 2500 }); } catch (e) { }
  }
})();
