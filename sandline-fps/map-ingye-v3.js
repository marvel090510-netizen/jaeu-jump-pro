/* SANDLINE v3 — 수원 인계동 「해질녘·초저녁」 리스킨 + 고밀도 거리 디테일
   기존 map-ingye.js 를 그대로 확장(동일 좌표계/콜라이더/스폰 → 48×40 BFS 100% 호환).
   - 황혼 하늘 돔 + 밤 파사드(불 켜진 창·커튼) + 따뜻한 가로등/간판/쇼윈도 대비
   - 수원시청역 8·9번 출구(계단 캐노피·유리·파란 간판·파일런·형광등)
   - 저지 바리케이드·모래주머니·통제 테이프·라바콘·배달 스쿠터(선/도)→전도)·경찰 순찰차
   - 자판기·쓰레기통·배전함·실외기·배수구·맨홀·건물 층별 렛지/배관/에어컨/옥상 설비
   - 간판 밀도 강화(가로판+세로 돌출간판+도로표지판+나혜석거리 아치 양면 발광)
   - 정적 메시는 머티리얼별 batchStatic 병합(돌출간판도 plane 화로 텍스처별 1 드로우콜)
   외부 텍스처는 textures.js(SL.Tex) 재사용 + 필요한 것만 이 파일 안에서 캔버스로 생성. */
(function () {
  const SL = (window.SL = window.SL || {});

  function build(scene) {
    const root = new THREE.Group(); root.name = 'map-ingye-v3'; scene.add(root);
    const T = SL.Tex;
    const colliders = [];
    const matCache = {};
    const box = new THREE.BoxGeometry(1, 1, 1);
    const cylGeo = new THREE.CylinderGeometry(1, 1, 1, 12);
    const cylGeo16 = new THREE.CylinderGeometry(1, 1, 1, 16);
    const icoLow = new THREE.IcosahedronGeometry(1, 1);
    const icoMid = new THREE.IcosahedronGeometry(1, 2);
    const bagGeo = new THREE.SphereGeometry(1, 12, 8);
    const coneGeo = new THREE.ConeGeometry(1, 1, 10);
    const poolGeo = new THREE.PlaneGeometry(1, 1);

    // ================================================================ v3 CANVAS TEXTURE HELPERS
    function makeCv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h || w; return c; }
    function cvTex(c, clamp) {
      const t = new THREE.CanvasTexture(c);
      t.anisotropy = 4; t.encoding = THREE.sRGBEncoding;
      t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
      return t;
    }
    function rnd(seed) { let s = seed % 2147483647; if (s <= 0) s += 2147483646; return () => (s = (s * 16807) % 2147483647) / 2147483647; }

    // ---- dusk / early-night sky dome ----
    function makeDuskSky() {
      const W = 1024, H = 512;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      const r = rnd(903);
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0.00, '#0b1236');
      g.addColorStop(0.20, '#16225a');
      g.addColorStop(0.34, '#262e74');
      g.addColorStop(0.44, '#3d3884');
      g.addColorStop(0.500, '#5c3f86');
      g.addColorStop(0.55, '#874a82');
      g.addColorStop(0.60, '#b85c6e');
      g.addColorStop(0.645, '#dc7c52');
      g.addColorStop(0.68, '#c26a50');
      g.addColorStop(0.74, '#6e3e58');
      g.addColorStop(0.84, '#2e2544');
      g.addColorStop(1.00, '#141026');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      // stars (upper sky only)
      for (let i = 0; i < 170; i++) {
        const x = r() * W, y = r() * H * 0.36, a = 0.22 + r() * 0.5;
        ctx.fillStyle = 'rgba(220,230,255,' + a.toFixed(2) + ')';
        const s = r() > 0.86 ? 2 : 1;
        ctx.fillRect(x, y, s, s);
      }
      // moon + halo
      {
        const mx = W * 0.33, my = H * 0.16;
        const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 78);
        mg.addColorStop(0, 'rgba(240,246,255,0.98)'); mg.addColorStop(0.10, 'rgba(222,232,255,0.9)');
        mg.addColorStop(0.22, 'rgba(170,190,255,0.35)'); mg.addColorStop(0.55, 'rgba(130,150,255,0.10)');
        mg.addColorStop(1, 'rgba(130,150,255,0)');
        ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(mx, my, 78, 0, 6.3); ctx.fill();
      }
      // violet cloud streaks with pink under-lighting near horizon
      for (let i = 0; i < 18; i++) {
        const cx = r() * W, cy = H * (0.24 + r() * 0.34), w = 90 + r() * 200, h = 9 + r() * 22;
        ctx.fillStyle = r() > 0.5 ? 'rgba(14,16,42,0.55)' : 'rgba(66,38,84,0.42)';
        ctx.beginPath(); ctx.ellipse(cx, cy, w, h, 0, 0, 6.3); ctx.fill();
        if (cy > H * 0.46) {
          ctx.fillStyle = 'rgba(255,142,110,0.17)';
          ctx.beginPath(); ctx.ellipse(cx, cy + h * 0.55, w * 0.8, h * 0.32, 0, 0, 6.3); ctx.fill();
        }
      }
      // horizon city glow smudges
      for (let i = 0; i < 12; i++) {
        const cx = r() * W, cy = H * 0.66;
        const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, 110);
        hg.addColorStop(0, 'rgba(255,172,112,0.17)'); hg.addColorStop(1, 'rgba(255,172,112,0)');
        ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(cx, cy, 110, 0, 6.3); ctx.fill();
      }
      const t = cvTex(c, false); t.wrapT = THREE.ClampToEdgeWrapping; return t;
    }

    // ---- night building facade (2 bays × 1 floor): map + emissive(lit windows) ----
    function makeNightFacade(style, seed) {
      const S = 256;
      const c = makeCv(S), ctx = c.getContext('2d');
      const e = makeCv(S), ex = e.getContext('2d');
      const r = rnd(seed);
      ex.fillStyle = '#000000'; ex.fillRect(0, 0, S, S);
      const P = {
        office: { wall: '#3b4250', slab: '#2b3140', frame: '#141922', glassA: '#0c1626', glassB: '#243a5e', litP: 0.36 },
        cream: { wall: '#5b5148', slab: '#463d36', frame: '#201b17', glassA: '#0d1622', glassB: '#2b3c54', litP: 0.44 },
        brick: { wall: '#5d3a33', slab: '#442a25', frame: '#1d1412', glassA: '#0c1420', glassB: '#29374d', litP: 0.42 },
        dark: { wall: '#262b36', slab: '#1b1f29', frame: '#0b0e14', glassA: '#091120', glassB: '#1f3554', litP: 0.52 },
        dusk: { wall: '#38323c', slab: '#28232c', frame: '#120f14', glassA: '#0a1322', glassB: '#23395e', litP: 0.50 }
      }[style] || { wall: '#38323c', slab: '#28232c', frame: '#120f14', glassA: '#0a1322', glassB: '#23395e', litP: 0.5 };
      ctx.fillStyle = P.wall; ctx.fillRect(0, 0, S, S);
      for (let i = 0; i < 7; i++) {
        ctx.fillStyle = r() > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.10)';
        ctx.fillRect(r() * S, r() * S * 0.8, 40 + r() * 80, 20 + r() * 50);
      }
      // floor slab band
      ctx.fillStyle = P.slab; ctx.fillRect(0, S - 26, S, 26);
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(0, S - 26, S, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, S - 4, S, 4);
      for (let b = 0; b < 2; b++) {
        const wx = 14 + b * 128, wy = 20, ww = 102, wh = 178;
        ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(wx - 8, wy - 8, ww + 16, wh + 16);
        ctx.fillStyle = P.frame; ctx.fillRect(wx - 5, wy - 5, ww + 10, wh + 10);
        const g = ctx.createLinearGradient(wx, wy, wx + ww * 0.6, wy + wh);
        g.addColorStop(0, P.glassB); g.addColorStop(0.45, P.glassA); g.addColorStop(1, P.glassA);
        ctx.fillStyle = g; ctx.fillRect(wx, wy, ww, wh);
        const lit = r() < P.litP;
        if (lit) {
          const cool = r() < 0.18;
          const ig = ctx.createLinearGradient(0, wy, 0, wy + wh);
          ig.addColorStop(0, cool ? '#c2d8ff' : '#ffd383'); ig.addColorStop(1, cool ? '#6d94d8' : '#e8873e');
          ctx.fillStyle = ig; ctx.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          ex.fillStyle = cool ? '#6286d8' : '#d87e2c'; ex.fillRect(wx + 2, wy + 2, ww - 4, wh - 4);
          const sh = r();
          if (sh < 0.36) { // desk / shelf silhouettes
            ctx.fillStyle = cool ? 'rgba(28,48,88,0.55)' : 'rgba(86,38,10,0.55)';
            ctx.fillRect(wx + 4, wy + wh * 0.62, ww - 8, 6); ctx.fillRect(wx + 12, wy + wh * 0.62 - 26, 14, 26); ctx.fillRect(wx + 46, wy + wh * 0.62 - 34, 20, 34);
            ex.fillStyle = 'rgba(0,0,0,0.45)';
            ex.fillRect(wx + 4, wy + wh * 0.62, ww - 8, 6); ex.fillRect(wx + 12, wy + wh * 0.62 - 26, 14, 26); ex.fillRect(wx + 46, wy + wh * 0.62 - 34, 20, 34);
          } else if (sh < 0.62) { // blinds
            const bc = cool ? 'rgba(28,48,88,0.36)' : 'rgba(110,58,18,0.36)';
            ctx.fillStyle = bc; ex.fillStyle = 'rgba(0,0,0,0.24)';
            for (let k = 0; k < 8; k++) { ctx.fillRect(wx + 2, wy + 8 + k * 11, ww - 4, 4); ex.fillRect(wx + 2, wy + 8 + k * 11, ww - 4, 4); }
          } else if (sh < 0.88) { // curtains both sides
            const cw = ww * (0.2 + r() * 0.12);
            ctx.fillStyle = cool ? 'rgba(224,236,255,0.72)' : 'rgba(255,236,204,0.68)';
            ctx.beginPath(); ctx.moveTo(wx + 2, wy + 2); ctx.lineTo(wx + 2 + cw, wy + 2);
            for (let k = 0; k <= 6; k++) ctx.lineTo(wx + 2 + cw + Math.sin(k * 1.6) * 6, wy + 2 + (wh - 4) * k / 6);
            ctx.lineTo(wx + 2, wy + wh - 2); ctx.fill();
            ctx.beginPath(); ctx.moveTo(wx + ww - 2, wy + 2); ctx.lineTo(wx + ww - 2 - cw, wy + 2);
            for (let k = 0; k <= 6; k++) ctx.lineTo(wx + ww - 2 - cw - Math.sin(k * 1.5) * 6, wy + 2 + (wh - 4) * k / 6);
            ctx.lineTo(wx + ww - 2, wy + wh - 2); ctx.fill();
            ex.fillStyle = 'rgba(0,0,0,0.36)';
            ex.fillRect(wx + 2, wy + 2, cw * 0.8, wh - 4); ex.fillRect(wx + ww - 2 - cw * 0.8, wy + 2, cw * 0.8, wh - 4);
          }
        } else { // unlit glass: faint cool glint
          ctx.save(); ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
          ctx.fillStyle = 'rgba(140,170,235,0.10)';
          ctx.beginPath(); ctx.moveTo(wx + 40, wy + wh); ctx.lineTo(wx + 88, wy); ctx.lineTo(wx + 100, wy); ctx.lineTo(wx + 52, wy + wh); ctx.fill();
          ctx.restore();
        }
        // mullions over glass
        ctx.fillStyle = P.frame; ctx.fillRect(wx + ww / 2 - 2, wy, 4, wh); ctx.fillRect(wx, wy + wh * 0.55, ww, 4);
        ex.fillStyle = '#000000';
        ex.fillRect(wx + ww / 2 - 2, wy, 4, wh); ex.fillRect(wx, wy + wh * 0.55, ww, 4);
        ex.fillRect(wx - 6, wy - 6, ww + 12, 7); ex.fillRect(wx - 6, wy + wh, ww + 12, 8); ex.fillRect(wx - 6, wy, 7, wh); ex.fillRect(wx + ww, wy, 7, wh);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(wx - 5, wy + wh + 5, ww + 10, 3);
      }
      ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(S / 2 - 1, 0, 2, S - 26);
      return { map: cvTex(c), emis: cvTex(e) };
    }

    // ---- v4 SIGN BOARD CANVAS (1024×256, style-aware layouts, generous padding, auto-fit) ----
    const KF = '"Black Han Sans","Noto Sans CJK KR",sans-serif';
    const SF = '"Noto Serif CJK KR","Noto Sans CJK KR",serif';
    const AF = '"Pretendard","Noto Sans CJK KR","Noto Sans",sans-serif';
    function fitFont(ctx, text, size, maxW, family, weight) {
      let fs = size; const fam = family || KF, wt = weight || '900';
      ctx.font = wt + ' ' + fs + 'px ' + fam;
      const tw = ctx.measureText(text).width;
      if (tw > maxW) { fs = Math.max(10, Math.floor(fs * maxW / tw)); ctx.font = wt + ' ' + fs + 'px ' + fam; }
      return fs;
    }
    function rrect(ctx, x, y, w, h, r) {
      r = Math.min(r, w / 2, h / 2);
      ctx.beginPath();
      ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    }
    function spacedText(ctx, text, cx, cy, gap) {
      const chars = text.split(''); let total = 0; const ws = [];
      for (const ch of chars) { const w = ctx.measureText(ch).width; ws.push(w); total += w; }
      total += gap * Math.max(0, chars.length - 1);
      let x = cx - total / 2; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      chars.forEach((ch, i) => { ctx.fillText(ch, x, cy); x += ws[i] + gap; });
    }

    function makeVBoard(spec) {
      const W = 1024, H = 256;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      const style = spec.style || 'retail';
      const t = spec.t, sub = spec.sub || '';
      if (style === 'mart') {
        // 편의점: green / white / purple 3-colour stripes + white centre panel + 24H badge
        ctx.fillStyle = '#0e6b55'; ctx.fillRect(0, 0, W, H);
        const bands = [[0, 66, '#1f9a5a'], [66, 32, '#f5f7f2'], [98, 60, '#6a4fc6'], [158, 32, '#f5f7f2'], [190, 66, '#1f9a5a']];
        for (const b of bands) { ctx.fillStyle = b[2]; ctx.fillRect(0, b[0], W, b[1]); }
        const sh = ctx.createLinearGradient(0, 0, 0, H);
        sh.addColorStop(0, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.45, 'rgba(255,255,255,0.02)'); sh.addColorStop(1, 'rgba(0,0,0,0.22)');
        ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
        rrect(ctx, 286, 20, 452, 216, 12); ctx.fillStyle = '#f8faf6'; ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = '#0e6b55'; ctx.stroke();
        ctx.fillStyle = '#15804a'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        fitFont(ctx, t, 132, 392, KF, '900'); ctx.fillText(t, 512, 110);
        ctx.fillStyle = '#2f7a5c'; ctx.font = '700 26px ' + AF; spacedText(ctx, sub, 512, 200, 2);
        rrect(ctx, 806, 42, 150, 72, 10); ctx.fillStyle = '#1a8a54'; ctx.fill();
        ctx.strokeStyle = '#f5f7f2'; ctx.lineWidth = 4; ctx.stroke();
        ctx.fillStyle = '#ffffff'; ctx.font = '900 52px ' + KF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('24H', 881, 80);
        ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.font = '800 26px ' + AF; ctx.fillText('OPEN', 881, 152);
        ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.font = '800 20px ' + AF; ctx.fillText('연중무휴', 881, 187);
      } else if (style === 'wood') {
        // 고기집 / 갈비 / 감자탕: dark wood planks + gold-cream serif lettering + red seal stamp
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#3a2616'); bg.addColorStop(0.5, '#24170d'); bg.addColorStop(1, '#180f08');
        ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        const r = rnd(311);
        for (const py of [64, 128, 192]) { ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, py - 2, W, 4); ctx.fillStyle = 'rgba(255,220,170,0.06)'; ctx.fillRect(0, py + 2, W, 2); }
        ctx.lineWidth = 2;
        for (let i = 0; i < 46; i++) {
          ctx.strokeStyle = 'rgba(' + (r() > 0.5 ? '255,214,160' : '0,0,0') + ',' + (0.05 + r() * 0.08).toFixed(2) + ')';
          const y = r() * H, x = r() * W, l = 60 + r() * 220;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + l * 0.3, y + (r() - 0.5) * 6, x + l * 0.7, y + (r() - 0.5) * 6, x + l, y); ctx.stroke();
        }
        // dark metal corner brackets + rivets
        ctx.fillStyle = '#14161a';
        for (const q of [[0, 0], [W - 74, 0], [0, H - 46], [W - 74, H - 46]]) ctx.fillRect(q[0], q[1], 74, 46);
        for (const q of [[0, 0], [W - 46, 0], [0, H - 74], [W - 46, H - 74]]) ctx.fillRect(q[0], q[1], 46, 74);
        ctx.fillStyle = '#3a4048';
        for (const q of [[26, 26], [W - 26, 26], [26, H - 26], [W - 26, H - 26]]) { ctx.beginPath(); ctx.arc(q[0], q[1], 6, 0, 6.3); ctx.fill(); }
        ctx.strokeStyle = 'rgba(226,190,130,0.42)'; ctx.lineWidth = 3; ctx.strokeRect(26, 22, W - 52, H - 44);
        // red seal
        const seal = spec.seal || '정';
        ctx.save(); ctx.translate(96, 176); ctx.rotate(-0.07);
        rrect(ctx, -44, -44, 88, 88, 8); ctx.fillStyle = '#b3221c'; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,236,214,0.85)'; rrect(ctx, -36, -36, 72, 72, 5); ctx.stroke();
        ctx.fillStyle = '#ffe9cf'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (seal.length > 1) {
          fitFont(ctx, seal, 36, 60, SF, '900'); ctx.fillText(seal[0], 0, -19); ctx.fillText(seal[1], 0, 19);
        } else { fitFont(ctx, seal, 52, 60, SF, '900'); ctx.fillText(seal, 0, 2); }
        ctx.restore();
        // title (serif, gold-cream gradient)
        const tg = ctx.createLinearGradient(0, 26, 0, 160);
        tg.addColorStop(0, '#fbf0d2'); tg.addColorStop(0.55, spec.fg || '#f0d9a8'); tg.addColorStop(1, '#d2a660');
        ctx.fillStyle = tg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 4;
        fitFont(ctx, t, 124, 690, SF, '900'); ctx.fillText(t, 560, 104);
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.fillStyle = 'rgba(236,206,152,0.92)'; ctx.font = '700 26px ' + AF; spacedText(ctx, sub, 560, 204, 3);
      } else if (style === 'cafe') {
        // 카페 / 베이커리 / 커피: cream board + bronze frame + serif + letterspaced English sub
        if (spec.dark) {
          const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#33241a'); bg.addColorStop(1, '#1c130d'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
          ctx.strokeStyle = '#b08a56'; ctx.lineWidth = 14; ctx.strokeRect(9, 9, W - 18, H - 18);
          ctx.strokeStyle = 'rgba(176,138,86,0.6)'; ctx.lineWidth = 4; ctx.strokeRect(30, 30, W - 60, H - 60);
          ctx.fillStyle = '#f3e3c6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          fitFont(ctx, t, 118, 700, SF, '800'); ctx.fillText(t, 512, 100);
          ctx.strokeStyle = 'rgba(200,168,118,0.65)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(392, 164); ctx.lineTo(632, 164); ctx.stroke();
          ctx.fillStyle = '#c9a877'; ctx.font = '600 27px ' + AF; spacedText(ctx, sub, 512, 198, 5);
        } else {
          const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f8f1e0'); bg.addColorStop(0.6, '#f1e6cd'); bg.addColorStop(1, '#e7d8b8'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
          ctx.fillStyle = 'rgba(120,90,56,0.045)'; for (let i = 0; i < 14; i++) ctx.fillRect(0, i * 20 + 4, W, 2);
          ctx.strokeStyle = '#6f5332'; ctx.lineWidth = 16; ctx.strokeRect(8, 8, W - 16, H - 16);
          ctx.strokeStyle = '#b89462'; ctx.lineWidth = 5; ctx.strokeRect(24, 24, W - 48, H - 48);
          ctx.strokeStyle = 'rgba(90,66,38,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(34, 34, W - 68, H - 68);
          ctx.fillStyle = '#6f5332'; for (const q of [[24, 24], [W - 24, 24], [24, H - 24], [W - 24, H - 24]]) { ctx.beginPath(); ctx.arc(q[0], q[1], 8, 0, 6.3); ctx.fill(); }
          ctx.fillStyle = '#4a3524'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          fitFont(ctx, t, 114, 750, SF, '800'); ctx.fillText(t, 512, 98);
          ctx.strokeStyle = 'rgba(122,95,69,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(392, 164); ctx.lineTo(632, 164); ctx.stroke();
          ctx.fillStyle = '#7a5f45'; ctx.font = '600 27px ' + AF; spacedText(ctx, sub, 512, 198, 5);
          for (const dx of [-196, 196]) { ctx.beginPath(); ctx.arc(512 + dx, 198, 4, 0, 6.3); ctx.fill(); }
        }
      } else if (style === 'neon') {
        // 노래방 / 호프: dark acrylic + double neon border + glowing lettering
        const hue = spec.hue === undefined ? 312 : spec.hue, hue2 = spec.hue2 === undefined ? 186 : spec.hue2;
        ctx.fillStyle = '#080a12'; ctx.fillRect(0, 0, W, H);
        const gl = ctx.createLinearGradient(0, 0, W, H); gl.addColorStop(0, 'rgba(30,36,70,0.75)'); gl.addColorStop(0.5, 'rgba(10,12,24,0.6)'); gl.addColorStop(1, 'rgba(26,18,48,0.7)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2a2f3a'; ctx.lineWidth = 14; rrect(ctx, 8, 8, W - 16, H - 16, 18); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.10)'; ctx.lineWidth = 3; rrect(ctx, 18, 18, W - 36, H - 36, 12); ctx.stroke();
        ctx.save();
        ctx.shadowColor = 'hsl(' + hue + ',100%,62%)'; ctx.shadowBlur = 26;
        ctx.strokeStyle = 'hsl(' + hue + ',100%,68%)'; ctx.lineWidth = 9; rrect(ctx, 34, 34, W - 68, H - 68, 30); ctx.stroke();
        ctx.shadowBlur = 14; ctx.strokeStyle = 'hsl(' + hue2 + ',100%,62%)'; ctx.lineWidth = 5; rrect(ctx, 48, 48, W - 96, H - 96, 22); ctx.stroke();
        ctx.restore();
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const tx = spec.badge ? 470 : 512;
        fitFont(ctx, t, 118, spec.badge ? 640 : 780, KF, '900');
        ctx.save();
        ctx.shadowColor = 'hsl(' + hue + ',100%,60%)'; ctx.shadowBlur = 30;
        ctx.lineWidth = 6; ctx.strokeStyle = 'hsl(' + hue + ',100%,80%)'; ctx.strokeText(t, tx, 116);
        ctx.shadowBlur = 8; ctx.fillStyle = '#fff2ff'; ctx.fillText(t, tx, 116);
        ctx.restore();
        if (spec.badge) {
          ctx.save(); ctx.shadowColor = 'hsl(' + hue2 + ',100%,60%)'; ctx.shadowBlur = 18;
          ctx.strokeStyle = 'hsl(' + hue2 + ',100%,66%)'; ctx.lineWidth = 4; rrect(ctx, 820, 164, 132, 54, 12); ctx.stroke();
          ctx.fillStyle = 'hsl(' + hue2 + ',100%,82%)'; ctx.font = '900 32px ' + KF; ctx.fillText(spec.badge, 886, 192); ctx.restore();
        } else if (sub) {
          ctx.fillStyle = 'hsl(' + hue2 + ',90%,76%)'; ctx.font = '700 23px ' + AF; spacedText(ctx, sub, 512, 204, 3);
        }
      } else if (style === 'pc') {
        // PC방: diagonal cyan/blue slashes + metallic italic type
        ctx.fillStyle = '#0a1322'; ctx.fillRect(0, 0, W, H);
        const slash = (x0, w, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x0, H); ctx.lineTo(x0 + 130, 0); ctx.lineTo(x0 + 130 + w, 0); ctx.lineTo(x0 + w, H); ctx.closePath(); ctx.fill(); };
        slash(-90, 150, '#1558c8'); slash(40, 60, '#1fb6ec'); slash(118, 26, '#7fe6ff');
        slash(840, 150, '#1558c8'); slash(770, 60, '#1fb6ec'); slash(730, 26, '#7fe6ff');
        ctx.strokeStyle = 'rgba(120,220,255,0.35)'; ctx.lineWidth = 3;
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.moveTo(300 + i * 80, H); ctx.lineTo(330 + i * 80, H - 46); ctx.stroke(); }
        ctx.strokeStyle = '#39424f'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, W - 14, H - 14);
        ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.lineWidth = 3; ctx.strokeRect(18, 18, W - 36, H - 36);
        ctx.save(); ctx.translate(512, 108); ctx.transform(1, 0, -0.18, 1, 0, 0);
        fitFont(ctx, t, 148, 500, KF, '900'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const mg = ctx.createLinearGradient(0, -80, 0, 80); mg.addColorStop(0, '#ffffff'); mg.addColorStop(0.45, '#cfe8ff'); mg.addColorStop(0.55, '#7bb6e8'); mg.addColorStop(1, '#3a78b8');
        ctx.lineWidth = 12; ctx.strokeStyle = '#04101e'; ctx.lineJoin = 'round'; ctx.strokeText(t, 0, 0);
        ctx.fillStyle = mg; ctx.fillText(t, 0, 0);
        ctx.restore();
        ctx.fillStyle = '#45d8ff'; ctx.font = '800 27px ' + AF; spacedText(ctx, sub, 512, 208, 3);
      } else if (style === 'pharm') {
        // 약국: white backlit panel + green cross mark
        ctx.fillStyle = '#f4f8f5'; ctx.fillRect(0, 0, W, H);
        const sh = ctx.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.9)'); sh.addColorStop(0.6, 'rgba(225,240,232,0.35)'); sh.addColorStop(1, 'rgba(180,210,196,0.35)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2f8f62'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, W - 16, H - 16);
        ctx.strokeStyle = 'rgba(47,143,98,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(24, 24, W - 48, H - 48);
        const gx = 150, gy = 128;
        ctx.fillStyle = '#19a35b'; rrect(ctx, gx - 34, gy - 92, 68, 184, 14); ctx.fill(); rrect(ctx, gx - 92, gy - 34, 184, 68, 14); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)'; rrect(ctx, gx - 28, gy - 86, 18, 172, 8); ctx.fill();
        ctx.fillStyle = '#0f7a45'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        fitFont(ctx, t, 146, 480, KF, '900'); ctx.fillText(t, 620, 108);
        ctx.fillStyle = '#2f8f62'; ctx.font = '700 29px ' + AF; spacedText(ctx, sub, 620, 206, 6);
      } else if (style === 'subway') {
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#1f6ac8'); g.addColorStop(1, '#0f4394'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 8; ctx.strokeRect(8, 8, W - 16, H - 16);
        ctx.fillStyle = '#f2c21c'; rrect(ctx, 30, 34, 130, 84, 12); ctx.fill();
        ctx.fillStyle = '#0a2f66'; ctx.font = '900 44px ' + KF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('8·9', 95, 78);
        ctx.fillStyle = '#ffffff'; fitFont(ctx, t, 80, 790, KF, '900'); ctx.fillText(t, 560, 90);
        ctx.fillStyle = 'rgba(220,236,255,0.95)'; ctx.font = '700 27px ' + AF; spacedText(ctx, sub, 560, 184, 2);
        for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.fillStyle = i === 0 ? '#f2c21c' : 'rgba(255,255,255,0.8)'; ctx.arc(66 + i * 26, 190, 7, 0, 6.3); ctx.fill(); }
      } else {
        // retail / flat colour boards with an industry icon medal
        const bg = spec.bg || ['#2d7dd6', '#1a4f9a'], fg = spec.fg || '#ffffff';
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, bg[0]); g.addColorStop(1, bg[1]); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.beginPath(); ctx.moveTo(W, 0); ctx.lineTo(W - 150, 0); ctx.lineTo(W - 40, H); ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
        const sh = ctx.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,0.30)'); sh.addColorStop(0.4, 'rgba(255,255,255,0.04)'); sh.addColorStop(1, 'rgba(0,0,0,0.24)'); ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.82)'; ctx.lineWidth = 6; ctx.strokeRect(14, 14, W - 28, H - 28);
        ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 10; ctx.strokeRect(3, 3, W - 6, H - 6);
        const ix = 136, iy = 128, ir = 64;
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(ix, iy, ir, 0, 6.3); ctx.stroke();
        ctx.fillStyle = fg; ctx.strokeStyle = fg; ctx.lineWidth = 9; ctx.lineCap = 'round';
        const ic = spec.icon || 'box';
        if (ic === 'box') { ctx.fillRect(ix - 32, iy - 26, 64, 54); ctx.fillStyle = bg[1]; ctx.fillRect(ix - 6, iy - 26, 12, 54); ctx.fillRect(ix - 32, iy - 4, 64, 10); }
        else if (ic === 'arrow') { ctx.beginPath(); ctx.moveTo(ix - 32, iy - 12); ctx.lineTo(ix + 4, iy - 12); ctx.lineTo(ix + 4, iy - 28); ctx.lineTo(ix + 34, iy); ctx.lineTo(ix + 4, iy + 28); ctx.lineTo(ix + 4, iy + 12); ctx.lineTo(ix - 32, iy + 12); ctx.closePath(); ctx.fill(); }
        else if (ic === 'scissors') { ctx.beginPath(); ctx.arc(ix - 20, iy + 22, 12, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.arc(ix + 20, iy + 22, 12, 0, 6.3); ctx.stroke(); ctx.beginPath(); ctx.moveTo(ix - 10, iy + 10); ctx.lineTo(ix + 24, iy - 30); ctx.moveTo(ix + 10, iy + 10); ctx.lineTo(ix - 24, iy - 30); ctx.stroke(); }
        else if (ic === 'ball') { ctx.beginPath(); ctx.arc(ix, iy, 34, 0, 6.3); ctx.fill(); ctx.fillStyle = bg[1]; ctx.font = '900 36px ' + AF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('8', ix, iy + 2); }
        else if (ic === 'house') { ctx.beginPath(); ctx.moveTo(ix, iy - 34); ctx.lineTo(ix + 38, iy - 2); ctx.lineTo(ix + 26, iy - 2); ctx.lineTo(ix + 26, iy + 30); ctx.lineTo(ix - 26, iy + 30); ctx.lineTo(ix - 26, iy - 2); ctx.lineTo(ix - 38, iy - 2); ctx.closePath(); ctx.fill(); ctx.fillStyle = bg[1]; ctx.fillRect(ix - 9, iy + 6, 18, 24); }
        else if (ic === 'bowl') { ctx.beginPath(); ctx.arc(ix, iy + 2, 34, 0, Math.PI); ctx.fill(); ctx.beginPath(); ctx.moveTo(ix - 26, iy - 22); ctx.lineTo(ix + 18, iy - 34); ctx.moveTo(ix - 10, iy - 20); ctx.lineTo(ix - 24, iy - 36); ctx.stroke(); }
        ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 3;
        fitFont(ctx, t, 122, 600, KF, '900'); ctx.fillText(t, 236, 104);
        ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        ctx.globalAlpha = 0.94; ctx.font = '700 28px ' + AF; ctx.fillText(sub, 240, 202); ctx.globalAlpha = 1;
      }
      return c;   // canvas → packed into the shared sign atlas below
    }

    // ---- vertical blade sign canvas (256×768, style aware) ----
    function makeVSign(text, hue, style) {
      style = style || 'flat';
      const W = 256, H = 768;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      const chars = text.split('');
      function glyphs(family, weight, maxFs, colFn, y0, y1) {
        const step = (y1 - y0) / chars.length, fs = Math.min(maxFs, step * 0.84);
        ctx.font = weight + ' ' + fs + 'px ' + family; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        chars.forEach((ch, i) => colFn(ch, W / 2, y0 + step * (i + 0.5), fs));
      }
      if (style === 'neon') {
        const hue2 = (hue + 150) % 360;
        ctx.fillStyle = '#070910'; ctx.fillRect(0, 0, W, H);
        const gl = ctx.createLinearGradient(0, 0, W, H); gl.addColorStop(0, 'rgba(34,40,84,0.75)'); gl.addColorStop(1, 'rgba(24,14,50,0.7)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2c313c'; ctx.lineWidth = 12; rrect(ctx, 6, 6, W - 12, H - 12, 18); ctx.stroke();
        ctx.save();
        ctx.shadowColor = 'hsl(' + hue + ',100%,62%)'; ctx.shadowBlur = 20;
        ctx.strokeStyle = 'hsl(' + hue + ',100%,68%)'; ctx.lineWidth = 8; rrect(ctx, 22, 22, W - 44, H - 44, 22); ctx.stroke();
        ctx.shadowBlur = 10; ctx.strokeStyle = 'hsl(' + hue2 + ',100%,62%)'; ctx.lineWidth = 4; rrect(ctx, 36, 36, W - 72, H - 72, 16); ctx.stroke();
        ctx.restore();
        glyphs(KF, '900', 150, (ch, x, y) => {
          ctx.save(); ctx.shadowColor = 'hsl(' + hue + ',100%,60%)'; ctx.shadowBlur = 22; ctx.lineWidth = 5; ctx.strokeStyle = 'hsl(' + hue + ',100%,80%)'; ctx.strokeText(ch, x, y);
          ctx.shadowBlur = 6; ctx.fillStyle = '#fff0ff'; ctx.fillText(ch, x, y); ctx.restore();
        }, 84, H - 164);
        ctx.save(); ctx.shadowColor = 'hsl(' + hue2 + ',100%,60%)'; ctx.shadowBlur = 14;
        ctx.strokeStyle = 'hsl(' + hue2 + ',100%,66%)'; ctx.lineWidth = 4; rrect(ctx, 62, H - 116, 132, 54, 12); ctx.stroke();
        ctx.fillStyle = 'hsl(' + hue2 + ',100%,82%)'; ctx.font = '900 34px ' + KF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('24H', W / 2, H - 87); ctx.restore();
      } else if (style === 'wood') {
        const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#3a2616'); bg.addColorStop(0.5, '#24170d'); bg.addColorStop(1, '#180f08'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        const r = rnd(hue * 7 + 3);
        ctx.lineWidth = 2;
        for (let i = 0; i < 26; i++) { ctx.strokeStyle = 'rgba(255,214,160,' + (0.04 + r() * 0.07).toFixed(2) + ')'; const x = r() * W, y = r() * H; ctx.beginPath(); ctx.moveTo(x, y); ctx.bezierCurveTo(x + 30, y + 40, x - 20, y + 120, x + 10, y + 180); ctx.stroke(); }
        ctx.fillStyle = '#14161a'; for (const q of [[0, 0], [W - 60, 0], [0, H - 52], [W - 60, H - 52]]) ctx.fillRect(q[0], q[1], 60, 52);
        ctx.strokeStyle = 'rgba(226,190,130,0.45)'; ctx.lineWidth = 3; ctx.strokeRect(20, 20, W - 40, H - 40);
        const tg = ctx.createLinearGradient(0, 60, 0, H - 60); tg.addColorStop(0, '#fbf0d2'); tg.addColorStop(0.55, '#f0d9a8'); tg.addColorStop(1, '#d2a660');
        glyphs(SF, '900', 158, (ch, x, y) => {
          ctx.fillStyle = tg; ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 4; ctx.fillText(ch, x, y); ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
        }, 70, H - 200);
        ctx.save(); ctx.translate(W / 2, H - 104); ctx.rotate(-0.05);
        rrect(ctx, -42, -42, 84, 84, 8); ctx.fillStyle = '#b3221c'; ctx.fill();
        ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(255,236,214,0.85)'; rrect(ctx, -34, -34, 68, 68, 5); ctx.stroke();
        ctx.fillStyle = '#ffe9cf'; ctx.font = '900 46px ' + SF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('맛', 0, 2);
        ctx.restore();
      } else if (style === 'cafe') {
        const bg = ctx.createLinearGradient(0, 0, 0, H); bg.addColorStop(0, '#f8f1e0'); bg.addColorStop(0.6, '#f1e6cd'); bg.addColorStop(1, '#e7d8b8'); ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#6f5332'; ctx.lineWidth = 14; ctx.strokeRect(7, 7, W - 14, H - 14);
        ctx.strokeStyle = '#b89462'; ctx.lineWidth = 4; ctx.strokeRect(24, 24, W - 48, H - 48);
        glyphs(SF, '800', 150, (ch, x, y) => { ctx.fillStyle = '#4a3524'; ctx.fillText(ch, x, y); }, 70, H - 150);
        ctx.strokeStyle = 'rgba(122,95,69,0.7)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(74, H - 122); ctx.lineTo(W - 74, H - 122); ctx.stroke();
        ctx.fillStyle = '#7a5f45'; ctx.font = '600 24px ' + AF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('C A F E', W / 2, H - 84);
      } else if (style === 'pharm') {
        ctx.fillStyle = '#f4f8f5'; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = '#2f8f62'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, W - 16, H - 16);
        ctx.fillStyle = '#19a35b'; rrect(ctx, W / 2 - 18, 42, 36, 96, 8); ctx.fill(); rrect(ctx, W / 2 - 48, 72, 96, 36, 8); ctx.fill();
        glyphs(KF, '900', 150, (ch, x, y) => { ctx.fillStyle = '#0f7a45'; ctx.fillText(ch, x, y); }, 150, H - 90);
      } else if (style === 'mart') {
        ctx.fillStyle = '#0e6b55'; ctx.fillRect(0, 0, W, H);
        const bands = [[0, 180, '#1f9a5a'], [180, 96, '#f5f7f2'], [276, 180, '#6a4fc6'], [456, 96, '#f5f7f2'], [552, 216, '#1f9a5a']];
        for (const b of bands) { ctx.fillStyle = b[2]; ctx.fillRect(0, b[0], W, b[1]); }
        rrect(ctx, 26, 26, W - 52, H - 52, 10); ctx.fillStyle = '#f8faf6'; ctx.fill();
        ctx.lineWidth = 6; ctx.strokeStyle = '#0e6b55'; ctx.stroke();
        glyphs(KF, '900', 150, (ch, x, y) => { ctx.fillStyle = '#15804a'; ctx.fillText(ch, x, y); }, 60, H - 70);
      } else {
        // flat neon-colour sign
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, 'hsl(' + hue + ',100%,72%)'); g.addColorStop(0.5, 'hsl(' + hue + ',96%,58%)'); g.addColorStop(1, 'hsl(' + hue + ',92%,44%)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const band = ctx.createLinearGradient(0, 0, W, 0); band.addColorStop(0, 'rgba(255,255,255,0)'); band.addColorStop(0.5, 'rgba(255,255,255,0.26)'); band.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = band; ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'hsl(' + hue + ',80%,16%)'; ctx.lineWidth = 12; ctx.strokeRect(6, 6, W - 12, H - 12);
        ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 8; ctx.lineWidth = 2.5; ctx.strokeRect(16, 16, W - 32, H - 32); ctx.shadowBlur = 0;
        const dark = (hue > 38 && hue < 72) ? '#1a1206' : '#120a10';
        glyphs(KF, '900', 152, (ch, x, y) => {
          ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 3; ctx.fillStyle = dark; ctx.fillText(ch, x, y);
          ctx.shadowBlur = 0; ctx.shadowOffsetY = 0; ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.strokeText(ch, x, y);
        }, 74, H - 84);
      }
      return c;   // canvas → packed into the shared sign atlas below
    }

    // ---- yellow / black hazard stripes ----
    function makeHazardTex() {
      const S = 64; const c = makeCv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#f2c21c'; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#141418';
      for (let i = -S * 2; i < S * 2; i += 32) {
        ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i + 16, 0); ctx.lineTo(i + 16 + S, S); ctx.lineTo(i + S, S); ctx.closePath(); ctx.fill();
      }
      return cvTex(c, false);
    }

    // ---- glowing convenience-store style lit shopfront ----
    function makeShopLitTex(seed, variant) {
      const W = 512, H = 256; const c = makeCv(W, H), ctx = c.getContext('2d'); const r = rnd(seed);
      const V = {
        warm: ['#ffcf85', '#b9742c', 'rgba(72,32,8,0.62)'],
        cool: ['#dcebff', '#7ea9d8', 'rgba(18,40,72,0.55)'],
        pink: ['#e092c6', '#8c3a74', 'rgba(70,10,46,0.58)'],
        green: ['#bfe8b0', '#5f9e58', 'rgba(12,48,20,0.55)']
      }[variant] || ['#ffcf85', '#b9742c', 'rgba(72,32,8,0.62)'];
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, V[0]); g.addColorStop(1, V[1]);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) { ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(24 + i * 96, 10, 62, 7); }
      if (variant === 'cool') {
        // convenience-store shelves with colorful products + a fridge block
        const hues = [0, 16, 44, 132, 194, 268, 330, 210];
        for (let row = 0; row < 4; row++) {
          const y = 62 + row * 44;
          ctx.fillStyle = 'rgba(70,96,124,0.55)'; ctx.fillRect(18, y + 32, W - 148, 5);
          for (let x = 22; x < W - 150;) {
            const w = 8 + r() * 12, h = 14 + r() * 14;
            ctx.fillStyle = 'hsl(' + hues[(r() * hues.length) | 0] + ',' + (62 + r() * 22) + '%,' + (44 + r() * 16) + '%)';
            ctx.fillRect(x, y + 32 - h, w, h); x += w + 4 + r() * 4;
          }
        }
        ctx.fillStyle = 'rgba(196,226,246,0.88)'; ctx.fillRect(W - 126, 44, 112, 186);
        for (let k = 0; k < 5; k++) { ctx.fillStyle = 'hsl(' + (186 + r() * 60) + ',68%,58%)'; ctx.fillRect(W - 118, 58 + k * 34, 96, 16); }
        ctx.strokeStyle = 'rgba(40,70,100,0.7)'; ctx.lineWidth = 4; ctx.strokeRect(W - 126, 44, 56, 186); ctx.strokeRect(W - 70, 44, 56, 186);
      } else {
        for (let i = 0; i < 9; i++) {
          const x = 20 + r() * (W - 90); const kind = r();
          ctx.fillStyle = V[2];
          if (kind < 0.4) { ctx.fillRect(x, 168, 56, 8); ctx.fillRect(x + 6, 176, 6, 50); ctx.fillRect(x + 44, 176, 6, 50); }
          else if (kind < 0.7) { ctx.fillRect(x, 148, 36, 98); ctx.fillRect(x + 8, 128, 20, 22); }
          else { ctx.beginPath(); ctx.arc(x + 16, 176, 13, 0, 6.3); ctx.fill(); ctx.fillRect(x, 190, 32, 56); }
        }
      }
      ctx.strokeStyle = '#171b22'; ctx.lineWidth = 12; ctx.strokeRect(0, 0, W, H);
      ctx.lineWidth = 8; ctx.beginPath(); ctx.moveTo(W * 0.36, 0); ctx.lineTo(W * 0.36, H); ctx.moveTo(W * 0.7, 0); ctx.lineTo(W * 0.7, H); ctx.stroke();
      ctx.save(); ctx.globalAlpha = 0.16; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(40, H); ctx.lineTo(150, 0); ctx.lineTo(195, 0); ctx.lineTo(85, H); ctx.fill(); ctx.restore();
      return cvTex(c, true);
    }

    // ---- vending machine front ----
    function makeVendingTex(seed) {
      const W = 256, H = 512;
      const c = makeCv(W, H), ctx = c.getContext('2d'); const r = rnd(seed || 7);
      ctx.fillStyle = '#e8f2ff'; ctx.fillRect(0, 0, W, H);
      const hb = ctx.createLinearGradient(0, 0, 0, 64);
      hb.addColorStop(0, '#2e7ce0'); hb.addColorStop(1, '#1b54aa');
      ctx.fillStyle = hb; ctx.fillRect(0, 0, W, 64);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 34px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('음료 자판기', W / 2, 34);
      ctx.fillStyle = '#dff0ff'; ctx.fillRect(14, 76, W - 28, 290);
      ctx.strokeStyle = '#17427e'; ctx.lineWidth = 6; ctx.strokeRect(14, 76, W - 28, 290);
      const hues = [0, 14, 42, 190, 120, 280, 330, 205];
      for (let row = 0; row < 4; row++) {
        const y = 92 + row * 68;
        ctx.fillStyle = '#8fa9c6'; ctx.fillRect(18, y + 50, W - 36, 5);
        for (let x = 24; x < W - 34; x += 24) {
          ctx.fillStyle = 'hsl(' + hues[(r() * hues.length) | 0] + ',' + (65 + r() * 25) + '%,' + (45 + r() * 18) + '%)';
          const bh = 30 + r() * 12; ctx.fillRect(x, y + 50 - bh, 16, bh);
          ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(x + 2, y + 50 - bh + 4, 3, bh - 10);
        }
      }
      ctx.save(); ctx.globalAlpha = 0.25; ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.moveTo(30, 366); ctx.lineTo(110, 76); ctx.lineTo(140, 76); ctx.lineTo(60, 366); ctx.fill(); ctx.restore();
      ctx.fillStyle = '#243a5c'; ctx.fillRect(14, 380, W - 28, 50);
      const bc = ['#ff5a4a', '#ffd23a', '#49d07a', '#4aa8ff', '#c86bff', '#ffffff'];
      for (let i = 0; i < 6; i++) { ctx.fillStyle = bc[i]; ctx.fillRect(26 + i * 34, 392, 22, 12); }
      ctx.fillStyle = '#0d1a2c'; ctx.fillRect(30, 444, W - 60, 48);
      ctx.fillStyle = '#2e7ce0'; ctx.fillRect(W - 52, 440, 26, 10);
      return cvTex(c, true);
    }

    // ---- drain grate ----
    function makeDrainTex() {
      const W = 128, H = 64; const c = makeCv(W, H), ctx = c.getContext('2d');
      ctx.fillStyle = '#2a2d33'; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#06070a';
      for (let x = 8; x < W - 6; x += 14) ctx.fillRect(x, 8, 7, H - 16);
      ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 4; ctx.strokeRect(2, 2, W - 4, H - 4);
      return cvTex(c, true);
    }

    // ---- police patrol car livery (side) ----
    function makePoliceSideTex() {
      const W = 512, H = 256;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      ctx.fillStyle = '#eef1f5'; ctx.fillRect(0, 0, W, H);
      const sh = ctx.createLinearGradient(0, 0, 0, H);
      sh.addColorStop(0, 'rgba(255,255,255,0.5)'); sh.addColorStop(0.5, 'rgba(190,200,214,0.15)'); sh.addColorStop(1, 'rgba(70,82,102,0.45)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#1c4fa0'; ctx.fillRect(0, 122, W, 46);
      ctx.fillStyle = '#f2c21c';
      for (let x = 0; x < W; x += 64) { ctx.beginPath(); ctx.moveTo(x, 122); ctx.lineTo(x + 16, 122); ctx.lineTo(x + 48, 168); ctx.lineTo(x + 32, 168); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = '#123c84'; ctx.fillRect(0, 168, W, 10);
      ctx.strokeStyle = 'rgba(70,84,104,0.55)'; ctx.lineWidth = 4;
      ctx.strokeRect(150, 16, 150, 220); ctx.strokeRect(316, 18, 120, 218);
      ctx.fillStyle = '#1c4fa0'; ctx.font = '900 50px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('경찰', 112, 84);
      ctx.font = '900 34px "Pretendard",sans-serif';
      ctx.fillText('POLICE', 392, 84);
      ctx.font = '800 24px "Pretendard",sans-serif'; ctx.fillStyle = '#d93a2a';
      ctx.fillText('112', 478, 58);
      ctx.fillStyle = 'rgba(18,28,44,0.6)'; ctx.fillRect(0, 236, W, 20);
      return cvTex(c, true);
    }

    // ---- subway boards ----
    function makeSubwayPylonTex() {
      const W = 160, H = 640;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1670dc'); g.addColorStop(1, '#0a3c86');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.strokeRect(6, 6, W - 12, H - 12);
      ctx.fillStyle = '#f2c21c'; ctx.beginPath(); ctx.arc(W / 2, 78, 46, 0, 6.3); ctx.fill();
      ctx.fillStyle = '#0a2f66'; ctx.font = '900 40px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('8·9', W / 2, 80);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 74px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      '수원시청역'.split('').forEach((ch, i) => ctx.fillText(ch, W / 2, 172 + i * 82));
      ctx.fillStyle = '#f2c21c'; ctx.font = '900 48px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      ctx.fillText('출구', W / 2, 574);
      ctx.fillStyle = '#ffffff'; ctx.font = '800 24px "Pretendard",sans-serif';
      ctx.fillText('EXIT', W / 2, 612);
      return cvTex(c, true);
    }

    // ---- delivery scooter box ----
    function makeDelivTex() {
      const S = 128; const c = makeCv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#0f8a7a'; ctx.fillRect(0, 0, S, S);
      ctx.strokeStyle = '#e9fff8'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, S - 10, S - 10);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 52px "Black Han Sans","Noto Sans CJK KR",sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('배달', S / 2, 56);
      ctx.font = '800 18px "Pretendard",sans-serif'; ctx.fillStyle = '#ffd23a';
      ctx.fillText('FAST · 치킨', S / 2, 100);
      return cvTex(c, true);
    }

    // ---- tactile paving (yellow) ----
    function makeTactileTex() {
      const S = 64; const c = makeCv(S), ctx = c.getContext('2d');
      ctx.fillStyle = '#d9aa1e'; ctx.fillRect(0, 0, S, S);
      ctx.fillStyle = '#b3860c';
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) { ctx.beginPath(); ctx.arc(16 + i * 32, 16 + j * 32, 7, 0, 6.3); ctx.fill(); }
      return cvTex(c, false);
    }

    // ---- soft radial glow (halo sprite) + light pool ----
    function makeGlowTex() {
      const S = 128; const c = makeCv(S), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,0.62)');
      g.addColorStop(0.45, 'rgba(255,255,255,0.2)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      return cvTex(c, true);
    }
    function makePoolTex() {
      const S = 256; const c = makeCv(S), ctx = c.getContext('2d');
      const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
      g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)');
      g.addColorStop(0.62, 'rgba(255,255,255,0.16)'); g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
      return cvTex(c, true);
    }

    // ---- flush cast-iron manhole lid (256×256, grid + rim + bolts) ----
    function makeManholeTex() {
      const S = 256, c = makeCv(S), ctx = c.getContext('2d');
      const cx = S / 2, cy = S / 2;
      ctx.fillStyle = '#1d2025'; ctx.fillRect(0, 0, S, S);
      const g = ctx.createRadialGradient(cx - 30, cy - 40, 10, cx, cy, 128);
      g.addColorStop(0, '#3a3f46'); g.addColorStop(0.55, '#262a30'); g.addColorStop(1, '#16181c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, 126, 0, 6.3); ctx.fill();
      // outer iron rim
      ctx.strokeStyle = '#4d545d'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(cx, cy, 116, 0, 6.3); ctx.stroke();
      ctx.strokeStyle = '#0c0d10'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 104, 0, 6.3); ctx.stroke();
      // inner grid pattern (clipped to lid)
      ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, 102, 0, 6.3); ctx.clip();
      ctx.fillStyle = '#181b20'; ctx.fillRect(0, 0, S, S);
      for (let i = -14; i <= 14; i++) {
        const o = i * 16;
        ctx.strokeStyle = (i & 1) ? 'rgba(96,104,114,0.85)' : 'rgba(30,34,40,0.9)';
        ctx.lineWidth = (i & 1) ? 2.5 : 5;
        ctx.beginPath(); ctx.moveTo(o, -20); ctx.lineTo(o + 60, S + 20); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(o, -20); ctx.lineTo(o - 60, S + 20); ctx.stroke();
      }
      // concentric relief rings
      for (const r of [86, 62]) { ctx.strokeStyle = 'rgba(120,128,138,0.9)'; ctx.lineWidth = 5; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.3); ctx.stroke(); ctx.strokeStyle = 'rgba(8,9,11,0.9)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(cx, cy, r - 5, 0, 6.3); ctx.stroke(); }
      // centre hub
      ctx.fillStyle = '#2c3138'; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 6.3); ctx.fill();
      ctx.strokeStyle = '#6a727c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(cx, cy, 40, 0, 6.3); ctx.stroke();
      ctx.fillStyle = '#181b20'; ctx.fillRect(cx - 15, cy - 6, 30, 12); ctx.fillRect(cx - 6, cy - 15, 12, 30);
      ctx.fillStyle = 'rgba(190,198,208,0.7)'; ctx.font = '700 17px ' + AF; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('수원시 상수도', cx, cy + 70);
      ctx.restore();
      // bolts around rim
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + 0.2; ctx.fillStyle = '#0b0c0e'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 116, cy + Math.sin(a) * 116, 6, 0, 6.3); ctx.fill(); ctx.fillStyle = '#6b737d'; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * 116 - 1.5, cy + Math.sin(a) * 116 - 1.5, 2.5, 0, 6.3); ctx.fill(); }
      const t = cvTex(c, true); return t;
    }

    // ---- clean Nahye-seok arch name band (no clipped / overlapping glyphs) ----
    function makeArchSignV4() {
      const W = 1024, H = 192, c = makeCv(W, H), ctx = c.getContext('2d');
      const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#3a3530'); g.addColorStop(0.5, '#292521'); g.addColorStop(1, '#191613');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      const r = rnd(17);
      for (let i = 0; i < 26; i++) { ctx.fillStyle = i % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)'; ctx.fillRect(r() * W, r() * H, 40 + r() * 130, 12 + r() * 26); }
      ctx.strokeStyle = '#5a5148'; ctx.lineWidth = 10; ctx.strokeRect(7, 7, W - 14, H - 14);
      ctx.strokeStyle = '#15120f'; ctx.lineWidth = 3; ctx.strokeRect(18, 18, W - 36, H - 36);
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      // main lettering — kept inside 24..168 so nothing is clipped by the frame
      fitFont(ctx, '나혜석거리', 84, 660, KF, '900');
      ctx.shadowColor = '#ffe7b0'; ctx.shadowBlur = 22; ctx.fillStyle = '#ffeec4'; ctx.fillText('나혜석거리', W / 2, 82);
      ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 8; ctx.fillStyle = '#fffaf0'; ctx.fillText('나혜석거리', W / 2, 82);
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#4fe6da'; ctx.fillRect(W * 0.30, 146, W * 0.40, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.82)'; ctx.font = '700 22px ' + AF; spacedText(ctx, 'NAHYE-SEOK STREET', W / 2, 166, 6);
      return cvTex(c, true);
    }

    // ================================================================ BUILD THE v3 TEXTURE SET
    const V = {};
    V.duskSky = makeDuskSky();
    V.hazard = makeHazardTex();
    V.hazardTape = V.hazard.clone(); V.hazardTape.needsUpdate = true; V.hazardTape.repeat.set(7, 1);
    V.vending = makeVendingTex(7);
    V.drain = makeDrainTex();
    V.policeSide = makePoliceSideTex();
    V.subwayPylon = makeSubwayPylonTex();
    V.deliv = makeDelivTex();
    V.tactile = makeTactileTex();
    V.glow = makeGlowTex();
    V.pool = makePoolTex();
    V.manhole = makeManholeTex();
    V.archSign = makeArchSignV4();
    V.shop = {
      warm: makeShopLitTex(11, 'warm'), warm2: makeShopLitTex(29, 'warm'), cool: makeShopLitTex(43, 'cool'),
      pink: makeShopLitTex(57, 'pink'), green: makeShopLitTex(71, 'green')
    };
    // ---- v4 sign atlases: every horizontal board / vertical blade shares ONE texture + ONE material
    //      (keeps the whole sign system at 2 draw calls instead of ~55 while allowing per-sign layouts)
    function packAtlas(cells, cols, cw, ch) {
      const rows = Math.ceil(cells.length / cols);
      const W = cols * cw, H = rows * ch;
      const c = makeCv(W, H), ctx = c.getContext('2d');
      ctx.fillStyle = '#000000'; ctx.fillRect(0, 0, W, H);
      const uv = {};
      cells.forEach((it, i) => {
        const col = i % cols, row = Math.floor(i / cols);
        ctx.drawImage(it.canvas, col * cw, row * ch, cw, ch);
        uv[it.name] = { u0: (col * cw + 1) / W, u1: ((col + 1) * cw - 1) / W, v0: 1 - ((row + 1) * ch - 1) / H, v1: 1 - (row * ch + 1) / H };
      });
      const tex = cvTex(c, true);
      return { tex, uv };
    }
    const boardSpecs = {
      pocha: { style: 'wood', t: '수원포차', sub: 'SUWON POCHA · 포장마차', seal: '포', fg: '#ffe9c4' },
      box: { style: 'retail', t: '인계동 박스', sub: 'INGYE BOX · 상가', bg: ['#ffd84a', '#f0a51c'], fg: '#231604', icon: 'box' },
      gogi: { style: 'wood', t: '인계동 고기집', sub: 'KOREAN BBQ · 숯불구이', seal: '숯', fg: '#fff0d6' },
      galbi: { style: 'wood', t: '수원갈비', sub: 'SUWON GALBI · 왕갈비', seal: '숙성', fg: '#f6e0b0' },
      gamja: { style: 'wood', t: '24시 감자탕', sub: '24H GAMJATANG', seal: '24', fg: '#ffe6c2' },
      pc: { style: 'pc', t: 'PC방', sub: 'PRO GAMING · 24H PC ZONE' },
      beer: { style: 'neon', t: '인계동 맥주', sub: 'INGYE BEER · 호프', hue: 32, hue2: 190 },
      mart: { style: 'mart', t: '편의점', sub: '24H CONVENIENCE' },
      karaoke: { style: 'neon', t: '노래방', sub: 'KARAOKE · 코인노래', hue: 312, hue2: 186, badge: '24H' },
      bakery: { style: 'cafe', t: '골목 베이커리', sub: 'BAKERY · 매일 굽는 빵' },
      cafe: { style: 'cafe', t: '나혜석 카페', sub: 'COFFEE & BAKERY' },
      chicken: { style: 'wood', t: '치킨', sub: 'FRIED CHICKEN · 바삭', seal: '바삭', fg: '#ffe2a8' },
      hof: { style: 'neon', t: '호프 & 치킨', sub: 'HOF & CHICKEN', hue: 44, hue2: 130 },
      danggu: { style: 'retail', t: '당구장', sub: 'BILLIARDS · 24H', bg: ['#128a5e', '#0a5f40'], fg: '#ffffff', icon: 'ball' },
      delivery: { style: 'retail', t: '배달 전문', sub: 'FAST DELIVERY', bg: ['#18a8c0', '#0c6e84'], fg: '#ffffff', icon: 'arrow' },
      pharmacy: { style: 'pharm', t: '약국', sub: 'PHARMACY' },
      hair: { style: 'retail', t: '미용실', sub: 'HAIR SALON', bg: ['#e664b5', '#a82f80'], fg: '#ffffff', icon: 'scissors' },
      estate: { style: 'retail', t: '부동산', sub: 'REALTY · 공인중개사', bg: ['#2d7dd6', '#1a4f9a'], fg: '#ffffff', icon: 'house' },
      coffee: { style: 'cafe', t: '커피', sub: 'COFFEE TO GO', dark: true },
      bunsik: { style: 'retail', t: '분식', sub: 'SNACK · 떡볶이', bg: ['#e94b6c', '#a81f44'], fg: '#ffffff', icon: 'bowl' },
      subway: { style: 'subway', t: '수원시청역 8·9번 출구', sub: '수원시청역 Suwon City Hall Stn. · Exit 8·9' },
      subwayS: { style: 'subway', t: '수원시청역 8·9번 출구', sub: 'EXIT 8 · 9' }
    };
    const boardCells = Object.keys(boardSpecs).map(k => ({ name: k, canvas: makeVBoard(boardSpecs[k]) }));
    V.boardAtlas = packAtlas(boardCells, 4, 768, 192);

    const signDefs = [
      ['pocha', '수원포차', 26, 'wood'], ['box', '인계동박스', 46, 'flat'], ['gogi', '고기집', 8, 'wood'],
      ['galbi', '수원갈비', 0, 'wood'], ['gamja', '감자탕', 34, 'wood'], ['pc', 'PC방', 205, 'neon'],
      ['beer', '인계동맥주', 30, 'neon'], ['mart', '편의점', 160, 'mart'], ['karaoke', '노래방', 305, 'neon'],
      ['bakery', '베이커리', 38, 'cafe'], ['cafe', '카페', 32, 'cafe'], ['hof', '호프', 40, 'neon'],
      ['danggu', '당구장', 150, 'flat'], ['delivery', '배달', 190, 'flat'], ['pharmacy', '약국', 145, 'pharm'],
      ['hair', '미용실', 320, 'neon'], ['estate', '부동산', 212, 'flat'], ['coffee', '커피', 28, 'cafe'],
      ['chicken', '치킨', 12, 'wood'], ['bunsik', '분식', 350, 'flat'], ['ingye', '인계동', 196, 'flat'],
      ['suwon', '수원', 210, 'neon']
    ];
    V.signAtlas = packAtlas(signDefs.map(d => ({ name: d[0], canvas: makeVSign(d[1], d[2], d[3]) })), 6, 256, 768);

    // ================================================================ MATERIAL HELPERS
    function tmat(src, rx, ry, o) {
      o = o || {};
      const key = (src.key || src.map.uuid) + '|' + rx.toFixed(2) + '|' + ry.toFixed(2) + '|' + (o.rough !== undefined ? o.rough : '') + '|' + (o.metal !== undefined ? o.metal : '') + '|' + (o.bumpScale || '') + '|' + (o.tint || '');
      if (matCache[key]) return matCache[key];
      const map = src.map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
      const p = { map, roughness: o.rough !== undefined ? o.rough : 0.9, metalness: o.metal !== undefined ? o.metal : 0.0, envMapIntensity: o.env !== undefined ? o.env : 0.22 };
      if (o.tint) p.color = new THREE.Color(o.tint);
      if (src.bump && o.bump !== false) {
        const b = src.bump.clone(); b.needsUpdate = true; b.repeat.set(rx, ry);
        p.bumpMap = b; p.bumpScale = o.bumpScale !== undefined ? o.bumpScale : 0.7;
      }
      const m = new THREE.MeshStandardMaterial(p);
      matCache[key] = m; return m;
    }
    function flatMat(color, rough, metal, extra) {
      const key = 'c|' + color + '|' + rough + '|' + (metal || 0) + '|' + JSON.stringify(extra || {});
      if (matCache[key]) return matCache[key];
      const m = new THREE.MeshStandardMaterial(Object.assign({ color: new THREE.Color(color).convertSRGBToLinear(), roughness: rough, metalness: metal || 0, envMapIntensity: 0.25 }, extra || {}));
      matCache[key] = m; return m;
    }
    function glowMat(tex, intensity, extra) {
      // intensity is bucketed so the same sign texture never spawns duplicate materials (keeps draw calls down)
      const key = 'g|' + tex.uuid + '|' + (intensity >= 0.55 ? 'hi' : 'lo') + '|' + JSON.stringify(extra || {});
      if (matCache[key]) return matCache[key];
      const m = new THREE.MeshStandardMaterial(Object.assign({ map: tex, color: 0x5e5e5e, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: intensity * 1.22, roughness: 0.5, metalness: 0.04 }, extra || {}));
      matCache[key] = m; return m;
    }
    function basicGlow(color) {
      const key = 'bg|' + color;
      if (matCache[key]) return matCache[key];
      const m = new THREE.MeshBasicMaterial({ color: color, toneMapped: false });
      matCache[key] = m; return m;
    }

    const M = {
      metalDark: flatMat(0x2b2f36, 0.55, 0.38),
      metalMid: flatMat(0x4c525c, 0.5, 0.42),
      metalLight: flatMat(0x868f9a, 0.45, 0.5),
      wood: flatMat(0x7a5334, 0.85, 0.0),
      woodDark: flatMat(0x52371f, 0.88, 0.0),
      woodLight: flatMat(0xa97c4d, 0.82, 0.0),
      stone: flatMat(0xa8a49b, 0.9, 0.0),
      stoneDark: flatMat(0x817d74, 0.92, 0.0),
      concrete: flatMat(0x9a989c, 0.92, 0.0),
      concDark: flatMat(0x3f4450, 0.9, 0.02),
      ledge: flatMat(0x50555f, 0.9, 0.02),
      black: flatMat(0x14161a, 0.8, 0.2),
      white: flatMat(0xd9dde4, 0.5, 0.12),
      cream: flatMat(0xd8cfb8, 0.75, 0.0),
      blue: flatMat(0x163869, 0.55, 0.15),
      blueLight: flatMat(0x22559a, 0.55, 0.1),
      green: flatMat(0x0a2214, 0.94, 0.0, { flatShading: true, envMapIntensity: 0.04 }),
      green2: flatMat(0x071a0b, 0.95, 0.0, { flatShading: true, envMapIntensity: 0.04 }),
      green3: flatMat(0x0f2d18, 0.93, 0.0, { flatShading: true, envMapIntensity: 0.04 }),
      trunk: flatMat(0x4f3826, 0.95, 0.0),
      soil: flatMat(0x3a2c20, 0.98, 0.0),
      glass: new THREE.MeshStandardMaterial({ color: 0x8fb8d0, roughness: 0.06, metalness: 0.3, transparent: true, opacity: 0.26, envMapIntensity: 1.8, depthWrite: false, side: THREE.DoubleSide }),
      glassDark: new THREE.MeshStandardMaterial({ color: 0x0c151f, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.8 }),
      whiteLine: flatMat(0xc9c8c2, 0.85, 0.0),
      yellowLine: flatMat(0xc79a2e, 0.85, 0.0),
      red: flatMat(0xc43e32, 0.7, 0.0),
      smoke: flatMat(0x1f2227, 0.4, 0.5),
      signalRed: basicGlow(0xff3a2c),
      signalAmber: basicGlow(0x8a6420),
      signalGreen: basicGlow(0x1c8a56),
      lampWarm: basicGlow(0xffe0ae),
      tubeCool: basicGlow(0xdcecff),
      beaconRed: basicGlow(0xff2a2a),
      beaconBlue: basicGlow(0x2a6cff),
      headlight: basicGlow(0xfff2cc),
      // v3 props
      jersey: flatMat(0x8f95a0, 0.86, 0.02),
      sandbag: flatMat(0x655b40, 0.96, 0.0),
      sandbag2: flatMat(0x554c36, 0.96, 0.0),
      coneOrange: flatMat(0xe06018, 0.6, 0.05, { emissive: 0x5a1e02, emissiveIntensity: 0.5 }),
      coneBand: flatMat(0xe8ecf0, 0.5, 0.05, { emissive: 0x9aa4b0, emissiveIntensity: 0.45 }),
      policeWhite: flatMat(0xd9dee6, 0.36, 0.25),
      scooterWhite: flatMat(0xd2d8e0, 0.4, 0.22),
      scooterDark: flatMat(0x22262d, 0.5, 0.3),
      delivBox: flatMat(0x0f8a7a, 0.6, 0.05),
      vendBody: flatMat(0x1d3a66, 0.45, 0.3),
      trashBody: flatMat(0x24443a, 0.7, 0.1),
      distBody: flatMat(0x4a6356, 0.6, 0.2),
      manhole: flatMat(0x15181d, 0.72, 0.2),
      hazardTape: new THREE.MeshStandardMaterial({ map: V.hazardTape, roughness: 0.7, metalness: 0.02, side: THREE.DoubleSide, emissive: 0xffffff, emissiveMap: V.hazardTape, emissiveIntensity: 0.5 }),
      barrierHazard: glowMat(V.hazard, 0.32),
      hazardLabel: glowMat(V.hazard, 0.28),
      vendGlow: glowMat(V.vending, 0.95, { roughness: 0.9, metalness: 0.0 }),
      delivGlow: glowMat(V.deliv, 0.4, { roughness: 0.9, metalness: 0.0 }),
      drain: new THREE.MeshStandardMaterial({ map: V.drain, roughness: 0.55, metalness: 0.45 }),
      tactile: flatMat(0xd8a51e, 0.8, 0.08, { emissive: 0x4a3405, emissiveIntensity: 0.5 }),
      awningRed: new THREE.MeshStandardMaterial({ map: T.awnRed, roughness: 0.85, side: THREE.DoubleSide }),
      awningGreen: new THREE.MeshStandardMaterial({ map: T.awnGreen, roughness: 0.85, side: THREE.DoubleSide }),
      awningNavy: new THREE.MeshStandardMaterial({ map: T.awnNavy, roughness: 0.85, side: THREE.DoubleSide }),
      awningOrange: new THREE.MeshStandardMaterial({ map: T.awnOrange, roughness: 0.85, side: THREE.DoubleSide }),
      parasol: flatMat(0xd8cfbc, 0.82, 0.0, { side: THREE.DoubleSide }),
      bollard: new THREE.MeshStandardMaterial({ map: T.bollard, roughness: 0.6, metalness: 0.3, emissive: 0xffffff, emissiveMap: T.bollard, emissiveIntensity: 0.12 }),
      // v4 signage hardware (all merged by batchStatic → no extra draw calls)
      signFrame: flatMat(0x1a1e25, 0.48, 0.55),
      signFrame2: flatMat(0x2b313b, 0.4, 0.62),
      manhole: new THREE.MeshStandardMaterial({ map: V.manhole, roughness: 0.58, metalness: 0.5, envMapIntensity: 0.35 }),
      awningG: flatMat(0x1c9a5a, 0.78, 0.02),
      awningW: flatMat(0xf4f2ea, 0.82, 0.0),
      awningP: flatMat(0x6a4fc6, 0.76, 0.03),
      truckGlass: new THREE.MeshStandardMaterial({ color: 0x0c151f, roughness: 0.12, metalness: 0.55, envMapIntensity: 1.5 })
    };

    // night facades
    function atlasMat(tex, glow) {
      const key = 'atlas|' + tex.uuid + '|' + glow;
      if (matCache[key]) return matCache[key];
      const m = new THREE.MeshStandardMaterial({ map: tex, color: new THREE.Color(0x707070), emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: glow, roughness: 0.55, metalness: 0.04, envMapIntensity: 0.3 });
      matCache[key] = m; return m;
    }
    V.boardMat = atlasMat(V.boardAtlas.tex, 1.05);
    V.signMat = atlasMat(V.signAtlas.tex, 1.25);
    function atlasPanel(mat, uv, w, h, x, y, z, ry) {
      const g = new THREE.PlaneGeometry(w, h);
      const a = g.attributes.uv;
      for (let i = 0; i < a.count; i++) a.setXY(i, uv.u0 + a.getX(i) * (uv.u1 - uv.u0), uv.v0 + a.getY(i) * (uv.v1 - uv.v0));
      a.needsUpdate = true;
      const m = new THREE.Mesh(g, mat); m.position.set(x, y, z); m.rotation.y = ry || 0; root.add(m); return m;
    }

    const nightFac = {};
    function nightFacadeMat(style, rx, ry) {
      // quantised tile counts so buildings share materials (keeps draw calls under budget)
      rx = Math.max(0.5, Math.round(rx)); ry = Math.max(1, Math.round(ry));
      const key = 'nf|' + style + '|' + rx + '|' + ry;
      if (matCache[key]) return matCache[key];
      if (!nightFac[style]) nightFac[style] = makeNightFacade(style, 500 + Object.keys(nightFac).length * 17);
      const map = nightFac[style].map.clone(); map.needsUpdate = true; map.repeat.set(rx, ry);
      const emis = nightFac[style].emis.clone(); emis.needsUpdate = true; emis.repeat.set(rx, ry);
      const m = new THREE.MeshStandardMaterial({ map: map, emissiveMap: emis, emissive: 0xffffff, emissiveIntensity: 0.72, roughness: 0.82, metalness: 0.06, envMapIntensity: 0.4 });
      matCache[key] = m; return m;
    }

    // ================================================================ COLLISION / MESH HELPERS
    function solid(x1, x2, y1, y2, z1, z2, walkable) {
      colliders.push({ minX: x1, maxX: x2, minY: y1, maxY: y2, minZ: z1, maxZ: z2, walkable: !!walkable });
    }
    function meshBox(mat, w, h, d, x, y, z, o) {
      o = o || {};
      const m = new THREE.Mesh(box, mat);
      m.scale.set(w, h, d); m.position.set(x, y, z);
      if (o.ry) m.rotation.y = o.ry; if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz;
      m.castShadow = o.shadow !== false; m.receiveShadow = true;
      (o.parent || root).add(m); return m;
    }
    function block(x1, x2, y1, y2, z1, z2, mat, o) {
      o = o || {};
      const m = meshBox(mat, x2 - x1, y2 - y1, z2 - z1, (x1 + x2) / 2, (y1 + y2) / 2, (z1 + z2) / 2, o);
      if (o.collide !== false) solid(x1, x2, y1, y2, z1, z2, o.walkable);
      return m;
    }
    function meshCyl(mat, r, h, x, y, z, o) {
      o = o || {};
      const m = new THREE.Mesh(o.geo || cylGeo, mat);
      m.scale.set(r, h, r); m.position.set(x, y, z);
      if (o.rx) m.rotation.x = o.rx; if (o.rz) m.rotation.z = o.rz; if (o.ry) m.rotation.y = o.ry;
      m.castShadow = o.shadow !== false; m.receiveShadow = true;
      (o.parent || root).add(m); return m;
    }
    function wallPanel(mat, w, h, x, y, z, ry) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z); m.rotation.y = ry || 0; root.add(m); return m;
    }

    // ================================================================ CC0 v5 HERO PROPS (props-data.js .glb)
    // 6 hero props (경찰차·탑차·배달 스쿠터·은행나무·자판기·유리 버스정류장) are swapped to real CC0 GLBs.
    // The base64 GLB is parsed asynchronously (non-blocking): procedural geometry is skipped, the original
    // collider is kept as-is, and the parsed model is dropped into propRoot (added to root AFTER batchStatic
    // so the quantized int16 geometry never enters the float32 static merger).
    const propRoot = new THREE.Group(); propRoot.name = 'cc0-props';
    const propStats = { slots: (SL.PropData ? Object.keys(SL.PropData) : []), requested: [], loaded: {}, failed: {}, meshes: {} };
    const propPromises = {};        // slot -> Promise
    const propPlacements = {};      // slot -> [{x,y,z,ry,opt}]  (all instances of a slot are drawn with InstancedMesh → 1 draw call per material)
    function addProp(slot, x, y, z, ry, opt) {
      const PD = SL.PropData;
      if (!PD || !PD[slot] || !THREE.GLTFLoader) return false;
      propStats.requested.push(slot);
      (propPlacements[slot] = propPlacements[slot] || []).push({ x: x, y: y || 0, z: z, ry: ry || 0, opt: opt || {} });
      if (!propPromises[slot]) {
        propPromises[slot] = new Promise((resolve) => {
          let buf = null;
          try {
            const bin = atob(PD[slot]); const u8 = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
            buf = u8.buffer;
          } catch (e) { resolve(null); return; }
          try {
            new THREE.GLTFLoader().parse(buf, '', (gltf) => resolve(gltf.scene), (err) => { try { console.warn('SANDLINE prop glb parse failed: ' + slot, err); } catch (e) { } resolve(null); });
          } catch (e) { resolve(null); }
        }).then((tmpl) => {
          if (!tmpl) { propStats.failed[slot] = propPlacements[slot].length; return false; }
          buildPropInstances(slot, tmpl);
          return true;
        });
      }
      return true;
    }
    function buildPropInstances(slot, tmpl) {
      const list = propPlacements[slot] || [];
      if (!list.length) return;
      const grp = new THREE.Group(); grp.name = 'cc0-' + slot; grp.userData.slot = slot; grp.userData.count = list.length;
      tmpl.updateMatrixWorld(true);
      const meshes = [];
      tmpl.traverse((o) => { if (o.isMesh) meshes.push(o); });
      for (const m of meshes) {
        const ms = Array.isArray(m.material) ? m.material : [m.material];
        for (const mat of ms) { if (mat && mat.isMeshStandardMaterial && SL.envCube && !mat.envMap) { mat.envMap = SL.envCube; mat.envMapIntensity = 0.45; mat.needsUpdate = true; } }
      }
      const pmats = list.map((pl) => {
        const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(pl.opt.rx || 0, pl.ry, pl.opt.rz || 0, 'YXZ'));
        const sc = pl.opt.scale;
        const s = (typeof sc === 'number') ? new THREE.Vector3(sc, sc, sc) : (sc ? new THREE.Vector3(sc[0], sc[1], sc[2]) : new THREE.Vector3(1, 1, 1));
        return new THREE.Matrix4().compose(new THREE.Vector3(pl.x, pl.y, pl.z), q, s);
      });
      const tmp = new THREE.Matrix4();
      for (const m of meshes) {
        const mat = m.material;
        const im = new THREE.InstancedMesh(m.geometry, mat, list.length);
        for (let i = 0; i < list.length; i++) { tmp.multiplyMatrices(pmats[i], m.matrixWorld); im.setMatrixAt(i, tmp); }
        im.instanceMatrix.needsUpdate = true;
        im.castShadow = true; im.receiveShadow = false; im.frustumCulled = false;
        if (mat && mat.transparent) im.renderOrder = 4;
        grp.add(im);
      }
      propRoot.add(grp);
      propStats.loaded[slot] = list.length;
      propStats.meshes[slot] = meshes.length;
    }
    function bushCluster(parent, x, y, z, s, seed) {
      const tones = [M.green2, M.green, M.green3];
      const offs = [[0, 0.0, 0, 0.40], [0.27, 0.13, 0.11, 0.30], [-0.26, 0.10, -0.16, 0.29], [0.05, 0.30, -0.05, 0.24], [0.18, 0.05, -0.27, 0.24], [-0.14, 0.05, 0.26, 0.25]];
      for (let i = 0; i < offs.length; i++) {
        const o = offs[i];
        const m = new THREE.Mesh(i === 0 ? icoMid : icoLow, tones[(i + seed) % 3]);
        m.position.set(x + o[0] * s, y + o[1] * s, z + o[2] * s);
        m.scale.set(o[3] * s * 1.16, o[3] * s * 0.70, o[3] * s * 1.06);
        m.rotation.set(seed * 0.7 + i * 0.5, seed + i * 1.1, i * 0.4);
        m.castShadow = true; m.receiveShadow = false;
        parent.add(m);
      }
    }

    // ================================================================ GROUND (wet dusk sheen)
    const roadOpt = { rough: 0.42, metal: 0.1, tint: 0x929aac, bumpScale: 0.85 };
    // mid road split around the subway stair pit (4.95..7.0, 12.8..16.0)
    {
      const seg = (x1, x2, z1, z2) => {
        const w = x2 - x1, l = z2 - z1;
        const gm = tmat(T.asphalt, w / 3, l / 3, roadOpt);
        const road = new THREE.Mesh(new THREE.PlaneGeometry(w, l), gm);
        road.rotation.x = -Math.PI / 2; road.position.set((x1 + x2) / 2, 0, (z1 + z2) / 2); road.receiveShadow = true; root.add(road);
      };
      seg(-8, 4.95, -20, 20);     // west main sheet
      seg(4.95, 8, -20, 12.8);    // north-east strip
      seg(7.0, 8, 12.8, 16.0);    // sliver beside the pit
      seg(4.95, 8, 16.0, 20);     // south-east strip
      solid(-8.5, 8.5, -1, 0, -20, 20, true); // mid corridor ground (road + alley mouths)
    }
    // west lane brick paving
    {
      const gm = tmat(T.brick, 9.5 / 2.2, 40 / 2.2, { rough: 0.6, metal: 0.06, tint: 0xa89a94, bumpScale: 0.6 });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 40), gm);
      fl.rotation.x = -Math.PI / 2; fl.position.set(-16.25, 0, 0); fl.receiveShadow = true; root.add(fl);
      solid(-21, -11.5, -1, 0, -20, 20, true);
    }
    // east lane concrete alley
    {
      const gm = tmat(T.sidewalk, 9.5 / 2.4, 40 / 2.4, { rough: 0.6, metal: 0.05, tint: 0x6c7280, bumpScale: 0.4 });
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 40), gm);
      fl.rotation.x = -Math.PI / 2; fl.position.set(16.25, 0, 0); fl.receiveShadow = true; root.add(fl);
      solid(11.5, 21, -1, 0, -20, 20, true);
    }
    // mid sidewalks (raised 0.12) — split around openings
    const swSegs = [[-20, -15.6], [-12.4, -11.5], [-8.5, 8.5], [11.5, 20]];
    for (const sx of [-1, 1]) {
      for (const sg of swSegs) {
        const x1 = sx < 0 ? -8.5 : 7.2, x2 = sx < 0 ? -7.2 : 8.5;
        const mat = tmat(T.sidewalk, (x2 - x1) / 1.5, (sg[1] - sg[0]) / 1.5, { rough: 0.7, tint: 0x7a808c });
        block(x1, x2, 0, 0.12, sg[0], sg[1], mat, { walkable: true, shadow: false });
      }
    }
    for (const sx of [-1, 1]) {
      for (const sg of swSegs) {
        meshBox(M.stone, 0.08, 0.135, sg[1] - sg[0], sx * 7.2, 0.0675, (sg[0] + sg[1]) / 2, { shadow: false });
      }
    }
    // alley mouths between mid & side lanes at z +-10 and bridge pass at -14
    for (const zc of [-14, -10, 10]) {
      const length = zc === -14 ? 3.2 : 3.0;
      for (const sx of [-1, 1]) {
        const xc = sx * 10;
        const mat = tmat(zc === -14 ? T.sidewalk : T.asphalt, 3 / (zc === -14 ? 2.0 : 3), length / 3, zc === -14 ? { rough: 0.68, tint: 0x7a808c } : roadOpt);
        meshBox(mat, 3.0, 0.03, length, xc, 0.015, zc, { shadow: false });
        solid(xc - 1.5, xc + 1.5, -1, 0, zc - length / 2, zc + length / 2, true);
      }
    }

    // ---------------- road markings (mid avenue) ----------------
    {
      const y = 0.014;
      meshBox(M.yellowLine, 0.1, 0.008, 13.5, -0.11, y, -11.8, { shadow: false });
      meshBox(M.yellowLine, 0.1, 0.008, 13.5, 0.11, y, -11.8, { shadow: false });
      for (let z = -18.4; z < 19; z += 4.6) {
        if (z > -16 && z < -12) continue;
        for (const lx of [-3.6, 3.6]) meshBox(M.whiteLine, 0.12, 0.008, 2.3, lx, y, z, { shadow: false });
      }
      for (let i = 0; i < 7; i++) {
        const x = -6.3 + i * 2.1;
        if (Math.abs(x) < 2.2) continue;
        meshBox(M.whiteLine, 1.15, 0.01, 3.8, x, y + 0.002, 7.0, { shadow: false });
      }
      meshBox(M.whiteLine, 1.15, 0.01, 3.8, -2.2, y + 0.002, 7.0, { shadow: false });
      meshBox(M.whiteLine, 1.15, 0.01, 3.8, 0.0, y + 0.002, 7.0, { shadow: false });
      meshBox(M.whiteLine, 1.15, 0.01, 3.8, 2.2, y + 0.002, 7.0, { shadow: false });
      meshBox(M.whiteLine, 1.15, 0.01, 3.8, 4.4, y + 0.002, 7.0, { shadow: false });
      meshBox(M.whiteLine, 1.15, 0.01, 3.8, 6.4, y + 0.002, 7.0, { shadow: false });
      meshBox(M.whiteLine, 7.0, 0.01, 0.42, 3.5, y + 0.002, 9.7, { shadow: false });
      for (let i = 0; i < 5; i++) meshBox(M.whiteLine, 1.0, 0.01, 3.0, -5.8 + i * 2.6, y + 0.002, -7.6, { shadow: false });
      // stop line near subway exit side street
      meshBox(M.whiteLine, 0.42, 0.01, 3.6, 4.7, y + 0.002, 15.0, { shadow: false });
    }
    // drain grates along both curbs + manhole covers
    function drain(x, z, ry) {
      const m = meshBox(M.drain, 0.95, 0.012, 0.42, x, 0.024, z, { ry: ry || 0, shadow: false });
      m.castShadow = false; return m;
    }
    for (const z of [-16.4, -6.0, 2.2, 6.0, 10.8, 18.4]) drain(-6.78, z);
    for (const z of [-16.4, -6.2, 2.4, 6.2, 10.9, 18.4]) drain(6.78, z);
    for (const d of [[2.4, 8.4], [-3.4, -1.4], [0.6, 13.8], [-2.2, 16.2], [16.6, 3.2], [-16.8, -12.4]]) {
      // flush cast-iron frame ring + textured grid lid sitting in the road surface
      meshCyl(M.metalDark, 0.455, 0.016, d[0], 0.008, d[1], { geo: cylGeo16, shadow: false });
      const lid = new THREE.Mesh(new THREE.CircleGeometry(0.405, 20), M.manhole);
      lid.rotation.x = -Math.PI / 2; lid.rotation.z = d[0] * 1.3 + d[1] * 0.7;
      lid.position.set(d[0], 0.0172, d[1]); lid.receiveShadow = false; root.add(lid);
    }

    // ================================================================ BUILDINGS
    function bldg(x1, x2, z1, z2, h, styleW, styleE, styleEnd, o) {
      o = o || {};
      const w = x2 - x1, d = z2 - z1;
      function faceMat(style, width) {
        if (style === 'plain') {
          const wname = o.wall || 'Cream';
          const src = T['wall' + wname] || T.wallCream;
          return tmat({ key: 'wall' + wname, map: src.map }, width / 3, h / 3, { rough: 0.86, tint: 0x6f6a64 });
        }
        const s = { office: 'office', cream: 'cream', brick: 'brick', dark: 'dark', dusk: 'dusk' }[style] || 'cream';
        const rx = Math.max(0.5, Math.round((width / 6.8) * 4) / 4);
        const ry = Math.max(1, Math.round((h / 3.0) * 2) / 2);
        return nightFacadeMat(s, rx, ry);
      }
      const sideX = faceMat(styleE, d), sideXn = faceMat(styleW, d);
      const sideZ = faceMat(styleEnd, w);
      const top = tmat({ key: 'wallGray', map: T.wallGray.map }, w / 3, d / 3, { rough: 0.94, tint: 0x5e6268 });
      const mats = [sideX, sideXn, top, top, sideZ, sideZ];
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats);
      mesh.position.set((x1 + x2) / 2, h / 2, (z1 + z2) / 2);
      mesh.castShadow = o.shadow !== false; mesh.receiveShadow = true; root.add(mesh);
      meshBox(M.ledge, w + 0.16, 0.28, d + 0.16, (x1 + x2) / 2, h + 0.14, (z1 + z2) / 2, { shadow: false });
      if (o.collide !== false) solid(x1, x2, 0, h, z1, z2, false);
      return mesh;
    }
    function ledgesX(wallX, dir, z1, z2, h) {
      const len = z2 - z1, cz = (z1 + z2) / 2;
      for (const y of [3.05, 6.05, 9.05]) {
        if (h < y + 0.6) continue;
        meshBox(M.ledge, 0.16, 0.14, len, wallX + dir * 0.08, y, cz, { shadow: false });
      }
    }
    // v4 hanging shop board: lit face plane + dark-metal housing + protruding bezel + wall lugs + gooseneck flood lamps
    function hboard(name, w, h, x, y, z, ry, glow) {
      const cx = Math.cos(ry || 0), cz = -Math.sin(ry || 0);   // board right axis
      const nx = Math.sin(ry || 0), nz = Math.cos(ry || 0);    // outward normal
      const P = (u, v, d) => [x + cx * u + nx * d, y + v, z + cz * u + nz * d];
      let p = P(0, 0, -0.085);
      meshBox(M.signFrame, w + 0.18, h + 0.18, 0.17, p[0], p[1], p[2], { ry, shadow: false });       // housing
      p = P(0, 0, 0.004);
      const pl = atlasPanel(V.boardMat, V.boardAtlas.uv[name], w, h, p[0], p[1], p[2], ry);          // lit face (atlas)
      p = P(0, h / 2 + 0.055, 0.024); meshBox(M.signFrame2, w + 0.16, 0.055, 0.05, p[0], p[1], p[2], { ry, shadow: false });
      p = P(0, -h / 2 - 0.055, 0.024); meshBox(M.signFrame2, w + 0.16, 0.055, 0.05, p[0], p[1], p[2], { ry, shadow: false });
      p = P(-w / 2 - 0.055, 0, 0.024); meshBox(M.signFrame2, 0.055, h + 0.11, 0.05, p[0], p[1], p[2], { ry, shadow: false });
      p = P(w / 2 + 0.055, 0, 0.024); meshBox(M.signFrame2, 0.055, h + 0.11, 0.05, p[0], p[1], p[2], { ry, shadow: false });
      // steel mounting lugs clamped to both ends of the housing
      for (const sx of [-1, 1]) {
        p = P(sx * (w / 2 + 0.125), 0, -0.02);
        meshBox(M.metalDark, 0.10, Math.max(0.16, h * 0.58), 0.15, p[0], p[1], p[2], { ry, shadow: false });
        p = P(sx * (w / 2 + 0.125), h * 0.22, 0.06);
        meshBox(M.metalMid, 0.05, 0.05, 0.04, p[0], p[1], p[2], { ry, shadow: false });
        p = P(sx * (w / 2 + 0.125), -h * 0.22, 0.06);
        meshBox(M.metalMid, 0.05, 0.05, 0.04, p[0], p[1], p[2], { ry, shadow: false });
      }
      // gooseneck flood lamps along the top edge
      const lampU = w >= 2.2 ? [-w * 0.27, w * 0.27] : [0];
      for (const u of lampU) {
        p = P(u, h / 2 + 0.15, 0.06);
        meshCyl(M.metalDark, 0.016, 0.15, p[0], p[1], p[2], { geo: cylGeo, shadow: false });
        p = P(u, h / 2 + 0.225, 0.13);
        meshBox(M.metalDark, 0.21, 0.055, 0.14, p[0], p[1], p[2], { ry, shadow: false });
        p = P(u, h / 2 + 0.19, 0.135);
        meshBox(M.lampWarm, 0.16, 0.022, 0.09, p[0], p[1], p[2], { ry, shadow: false });
      }
      // conduit stub into the wall
      p = P(-w * 0.38, h / 2 + 0.02, -0.06);
      meshBox(M.metalDark, 0.025, 0.025, 0.09, p[0], p[1], p[2], { ry, shadow: false });
      return pl;
    }
    function shopLit(kind, w, h, x, y, z, ry, glow) {
      wallPanel(glowMat(V.shop[kind], glow !== undefined ? glow : 0.5, { roughness: 0.9, metalness: 0.0 }), w, h, x, y, z, ry);
    }

    // ---- outer WEST row (x -24..-21)
    bldg(-24, -21, -20, -13, 6.6, 'plain', 'dusk', 'plain', { wall: 'Warm' });
    bldg(-24, -21, -13, -5, 8.8, 'plain', 'dusk', 'plain', { wall: 'Cream' });
    bldg(-24, -21, -5, 3.5, 7.2, 'plain', 'cream', 'plain', { wall: 'Cream' });
    bldg(-24, -21, 3.5, 12, 9.4, 'plain', 'dusk', 'plain', { wall: 'Warm' });
    bldg(-24, -21, 12, 20, 7.0, 'plain', 'cream', 'plain', { wall: 'Cream' });
    ledgesX(-21, 1, -20, -13, 6.6); ledgesX(-21, 1, -13, -5, 8.8); ledgesX(-21, 1, -5, 3.5, 7.2); ledgesX(-21, 1, 3.5, 12, 9.4); ledgesX(-21, 1, 12, 20, 7.0);
    { const f = -20.96; const R = Math.PI / 2;
      hboard('cafe', 3.0, 0.82, f + 0.02, 3.55, -16.4, R);
      hboard('pocha', 2.4, 0.8, f + 0.02, 3.55, -12.4, R);
      hboard('cafe', 3.4, 0.85, f + 0.02, 3.55, -9.2, R);
      hboard('bunsik', 2.2, 0.78, f + 0.02, 3.55, -6.4, R);
      hboard('gogi', 2.8, 0.8, f + 0.02, 3.6, -3.6, R);
      hboard('bakery', 3.4, 0.85, f + 0.02, 3.6, 0.2, R);
      hboard('galbi', 2.8, 0.8, f + 0.02, 3.6, 3.6, R);
      hboard('beer', 3.0, 0.82, f + 0.02, 3.55, 7.6, R);
      hboard('pocha', 2.4, 0.8, f + 0.02, 3.55, 10.9, R);
      hboard('gamja', 3.0, 0.8, f + 0.02, 3.55, 15.2, R);
      // second floor band
      hboard('box', 2.8, 0.78, f + 0.02, 6.15, -13.2, R);
      hboard('karaoke', 2.8, 0.76, f + 0.02, 6.05, -8.6, R);
      hboard('hof', 2.6, 0.76, f + 0.02, 6.05, -2.0, R);
      hboard('cafe', 2.6, 0.76, f + 0.02, 6.15, 10.6, R);
      hboard('beer', 2.6, 0.76, f + 0.02, 6.05, 17.6, R);
      hboard('danggu', 2.6, 0.74, f + 0.02, 8.35, 7.6, R);
      // lit / dark shop windows
      shopLit('warm', 3.0, 2.2, f + 0.015, 1.35, -16.4, R);
      shopLit('pink', 2.4, 2.1, f + 0.015, 1.35, -12.4, R);
      shopLit('warm2', 3.2, 2.2, f + 0.015, 1.35, -9.2, R);
      wallPanel(M.glassDark, 2.4, 2.1, f + 0.015, 1.35, -6.4, R);
      shopLit('warm', 2.8, 2.1, f + 0.015, 1.35, -3.6, R);
      shopLit('warm2', 3.4, 2.2, f + 0.015, 1.35, 0.2, R);
      shopLit('warm', 2.8, 2.1, f + 0.015, 1.35, 3.6, R);
      wallPanel(M.glassDark, 2.8, 2.1, f + 0.015, 1.35, 7.6, R);
      shopLit('cool', 2.4, 2.1, f + 0.015, 1.35, 10.9, R);
      shopLit('green', 3.0, 2.0, f + 0.015, 1.35, 15.2, R);
      const awn = (z, len, mat, y) => { const m = meshBox(mat, 0.95, 0.055, len, -21 + 0.47, y || 2.95, z, { shadow: true }); m.rotation.z = 0.42; };
      awn(-9.2, 3.4, M.awningRed); awn(0.2, 3.6, M.awningGreen); awn(7.6, 2.9, M.awningNavy); awn(-16.4, 3.0, M.awningOrange, 2.9); awn(15.2, 3.0, M.awningRed, 2.9);
    }

    // ---- outer EAST row (x 21..24)
    bldg(21, 24, -20, -12.5, 8.6, 'dark', 'plain', 'plain', { wall: 'Dark' });
    bldg(21, 24, -12.5, -3.5, 10.2, 'dusk', 'plain', 'plain', { wall: 'Dark' });
    bldg(21, 24, -3.5, 5.0, 8.2, 'dark', 'plain', 'plain', { wall: 'Dark' });
    bldg(21, 24, 5.0, 13.0, 7.4, 'dusk', 'plain', 'plain', { wall: 'Dark' });
    bldg(21, 24, 13.0, 20, 6.6, 'dark', 'plain', 'plain', { wall: 'Dark' });
    ledgesX(21, -1, -20, -12.5, 8.6); ledgesX(21, -1, -12.5, -3.5, 10.2); ledgesX(21, -1, -3.5, 5.0, 8.2); ledgesX(21, -1, 5.0, 13.0, 7.4); ledgesX(21, -1, 13.0, 20, 6.6);

    // ---- inner WEST strip (x -11.5..-8.5)
    bldg(-11.5, -8.5, -20, -15.6, 6.4, 'brick', 'cream', 'plain', { wall: 'Warm' });
    bldg(-11.5, -8.5, -12.4, -11.5, 4.6, 'brick', 'cream', 'plain', { wall: 'Warm' });
    bldg(-11.5, -8.5, -8.5, 8.5, 7.8, 'brick', 'cream', 'dusk', { wall: 'Warm' });
    bldg(-11.5, -8.5, 11.5, 12.4, 4.6, 'brick', 'cream', 'plain', { wall: 'Warm' });
    bldg(-11.5, -8.5, 12.4, 20, 6.6, 'brick', 'cream', 'plain', { wall: 'Warm' });
    ledgesX(-11.5, -1, -20, -15.6, 6.4); ledgesX(-11.5, -1, -12.4, -11.5, 4.6); ledgesX(-11.5, -1, -8.5, 8.5, 7.8); ledgesX(-11.5, -1, 11.5, 12.4, 4.6); ledgesX(-11.5, -1, 12.4, 20, 6.6);
    ledgesX(-8.5, 1, -20, -15.6, 6.4); ledgesX(-8.5, 1, -12.4, -11.5, 4.6); ledgesX(-8.5, 1, -8.5, 8.5, 7.8); ledgesX(-8.5, 1, 11.5, 12.4, 4.6); ledgesX(-8.5, 1, 12.4, 20, 6.6);

    // west strip storefronts along Nahye-seok side (x=-11.5 face, facing -x → rotation -PI/2)
    { const f = -11.54; const R = -Math.PI / 2;
      hboard('chicken', 2.0, 0.72, f - 0.02, 3.6, -13.0, R);
      hboard('box', 3.0, 0.82, f - 0.02, 3.6, -17.8, R);
      hboard('cafe', 3.4, 0.85, f - 0.02, 3.55, -4.8, R);
      hboard('bakery', 3.2, 0.85, f - 0.02, 3.6, 1.2, R);
      hboard('galbi', 2.2, 0.74, f - 0.02, 3.6, -7.4, R);
      hboard('gogi', 2.4, 0.76, f - 0.02, 3.6, 4.8, R);
      hboard('gamja', 2.6, 0.78, f - 0.02, 3.6, 13.2, R);
      hboard('pocha', 3.0, 0.82, f - 0.02, 3.55, 15.4, R);
      hboard('beer', 2.4, 0.74, f - 0.02, 6.1, 8.0, R);
      hboard('cafe', 2.6, 0.76, f - 0.02, 6.0, 17.8, R);
      hboard('coffee', 2.4, 0.74, f - 0.02, 6.0, 16.4, R);
      shopLit('warm2', 3.2, 2.2, f - 0.015, 1.35, -4.6, R);
      shopLit('warm', 3.1, 2.2, f - 0.015, 1.35, 1.6, R);
      shopLit('pink', 2.6, 2.0, f - 0.015, 1.35, 7.8, R);
      wallPanel(M.glassDark, 2.8, 2.0, f - 0.015, 1.3, -17.8, R);
      shopLit('green', 3.0, 2.0, f - 0.015, 1.3, 15.4, R);
      shopLit('warm', 2.2, 2.0, f - 0.015, 1.3, -13.0, R);
      const awn = (z, len, mat, y) => { const m = meshBox(mat, 0.95, 0.055, len, -11.5 + 0.47, y || 2.92, z, { shadow: true }); m.rotation.z = -0.42; };
      awn(-4.6, 3.6, M.awningNavy); awn(1.6, 3.4, M.awningGreen); awn(-17.8, 3.0, M.awningRed, 2.9); awn(15.4, 3.1, M.awningOrange, 2.9);
    }
    // mid-facing panels on west strip east face (x=-8.5 facing +x)
    { const f = -8.46; const R = Math.PI / 2;
      shopLit('warm', 3.4, 2.3, f + 0.015, 1.4, -3.2, R);
      shopLit('cool', 3.2, 2.3, f + 0.015, 1.4, 3.2, R);
      shopLit('warm2', 3.0, 2.2, f + 0.015, 1.35, 13.6, R);
      shopLit('pink', 3.0, 2.2, f + 0.015, 1.35, 17.0, R);
      wallPanel(M.glassDark, 3.0, 2.1, f + 0.015, 1.35, -17.6, R);
      const midW = [
        ['gamja', 5.9, 3.78, 3.3, 0.86], ['pocha', 2.0, 3.78, 3.1, 0.84], ['gogi', -2.6, 3.78, 3.4, 0.88],
        ['box', -6.4, 3.78, 3.0, 0.82], ['chicken', -17.7, 3.62, 3.0, 0.8],
        ['galbi', 4.2, 6.15, 2.9, 0.82], ['pc', -0.6, 6.15, 2.4, 0.74], ['cafe', -4.9, 6.15, 2.8, 0.8],
        ['beer', 7.9, 6.15, 2.4, 0.74], ['bakery', 14.0, 3.62, 2.8, 0.8]
      ];
      for (const b of midW) hboard(b[0], b[3], b[4], f + 0.02, b[2], b[1], R);
    }

    // ---- inner EAST strip (x 8.5..11.5)
    bldg(8.5, 11.5, -20, -15.6, 7.0, 'office', 'dusk', 'plain', { wall: 'Gray' });
    bldg(8.5, 11.5, -12.4, -11.5, 4.8, 'office', 'dusk', 'plain', { wall: 'Gray' });
    bldg(8.5, 11.5, -8.5, 8.5, 8.2, 'office', 'dusk', 'dusk', { wall: 'Gray' });
    bldg(8.5, 11.5, 11.5, 12.4, 4.8, 'office', 'dusk', 'plain', { wall: 'Gray' });
    bldg(8.5, 11.5, 12.4, 20, 7.2, 'cream', 'dusk', 'plain', { wall: 'Gray' });
    ledgesX(8.5, -1, -20, -15.6, 7.0); ledgesX(8.5, -1, -12.4, -11.5, 4.8); ledgesX(8.5, -1, -8.5, 8.5, 8.2); ledgesX(8.5, -1, 11.5, 12.4, 4.8); ledgesX(8.5, -1, 12.4, 20, 7.2);
    ledgesX(11.5, 1, -20, -15.6, 7.0); ledgesX(11.5, 1, -12.4, -11.5, 4.8); ledgesX(11.5, 1, -8.5, 8.5, 8.2); ledgesX(11.5, 1, 11.5, 12.4, 4.8); ledgesX(11.5, 1, 12.4, 20, 7.2);

    // convenience store corner on inner-east strip east face (x=11.5), z 3.6..8.4
    {
      wallPanel(glowMat(T.shopWindow, 1.0, { roughness: 0.9, metalness: 0.0 }), 4.7, 2.55, 11.53, 1.72, 5.95, Math.PI / 2);
      // v4 board sits ABOVE the striped awning so no letter is ever covered ("편의점" fully legible)
      hboard('mart', 4.7, 0.76, 11.53, 3.56, 5.95, Math.PI / 2, 0.80);
      block(11.5, 12.35, 0, 0.14, 3.5, 8.5, M.stone, { walkable: true });
      // green / white / purple striped awning sloping out from the wall, with hanging valance
      const awnCols = [M.awningG, M.awningW, M.awningP];
      const AX0 = 11.56, AX1 = 12.62, AY0 = 3.05, AY1 = 2.72;
      const nStripe = 25, zA = 3.50, zB = 8.42, segZ = (zB - zA) / nStripe;
      const slope = Math.atan2(AY1 - AY0, AX1 - AX0);
      for (let i = 0; i < nStripe; i++) {
        const zc = zA + (i + 0.5) * segZ;
        const sl = meshBox(awnCols[i % 3], 1.16, 0.035, segZ * 0.99, (AX0 + AX1) / 2, (AY0 + AY1) / 2, zc, { shadow: false });
        sl.rotation.z = slope;
        meshBox(M.signFrame, 0.03, 0.03, segZ * 0.99, AX0 + 0.01, AY0 + 0.025, zc, { shadow: false });
        // scalloped-look valance at the front lip
        meshBox(awnCols[(i + 1) % 3], 0.035, 0.18, segZ * 0.99, AX1 + 0.01, AY1 - 0.10, zc, { shadow: false });
      }
      meshBox(M.signFrame, 0.04, 0.04, zB - zA, AX1 + 0.012, AY1 - 0.005, (zA + zB) / 2, { shadow: false });
      for (const sz of [3.62, 5.95, 8.28]) {
        const arm = meshBox(M.metalDark, 1.04, 0.035, 0.035, 12.06, 2.92, sz, { shadow: false });
        arm.rotation.z = 0.29;
      }
      // ice-cream chest freezer at the corner (replaces the old floating blue panel)
      meshBox(M.metalDark, 0.66, 0.07, 0.62, 12.95, 0.07, 8.18, { ry: 0.3 });
      meshBox(M.policeWhite, 0.62, 0.72, 0.58, 12.95, 0.46, 8.18, { ry: 0.3 });
      meshBox(M.blueLight, 0.66, 0.10, 0.62, 12.95, 0.87, 8.18, { ry: 0.3 });
      meshBox(M.glass, 0.50, 0.02, 0.46, 12.99, 0.925, 8.17, { ry: 0.3, shadow: false });
      meshBox(M.cream, 0.30, 0.16, 0.02, 12.83, 0.50, 8.47, { ry: 0.3, shadow: false });
    }
    // roll shutter + pipe clutter on inner-east strip east face (z -7..-4)
    {
      for (let i = 0; i < 9; i++) meshBox(M.metalMid, 0.06, 0.085, 2.8, 11.53, 0.35 + i * 0.27, -5.8, { shadow: false });
      meshBox(M.metalDark, 0.12, 2.65, 0.14, 11.55, 1.32, -7.25, {});
      meshBox(M.metalDark, 0.12, 2.65, 0.14, 11.55, 1.32, -4.35, {});
      meshBox(M.metalMid, 0.22, 0.75, 0.55, 11.62, 1.3, -8.0, {});
      meshBox(M.metalMid, 0.22, 0.9, 0.5, 20.88, 1.5, -10.5, {});
    }
    // east-alley storefront boards (inner-east strip east face x=11.5 facing +x)
    { const f = 11.54; const R = Math.PI / 2;
      const inE = [
        ['chicken', -4.4, 3.78, 2.8, 0.8], ['beer', -0.4, 3.78, 2.6, 0.76], ['galbi', 1.9, 3.78, 2.2, 0.74],
        ['pocha', 10.3, 3.72, 2.6, 0.78], ['gamja', 12.6, 3.72, 2.6, 0.78], ['gogi', 16.8, 3.8, 3.0, 0.84],
        ['box', -13.4, 3.8, 2.8, 0.8], ['galbi', -10.4, 6.3, 2.6, 0.76], ['pocha', -1.8, 6.3, 2.6, 0.76],
        ['gamja', 6.0, 6.3, 3.0, 0.8], ['beer', 14.0, 6.2, 2.8, 0.78], ['bunsik', -17.6, 3.72, 2.4, 0.74]
      ];
      for (const b of inE) hboard(b[0], b[3], b[4], f + 0.02, b[2], b[1], R);
      shopLit('warm', 3.1, 2.15, f + 0.015, 1.35, -0.6, R);
      shopLit('pink', 2.8, 2.1, f + 0.015, 1.35, 9.9, R);
      shopLit('warm2', 2.8, 2.1, f + 0.015, 1.35, 13.4, R);
      wallPanel(M.glassDark, 2.8, 2.05, f + 0.015, 1.32, -13.4, R);
      wallPanel(M.glassDark, 2.6, 2.05, f + 0.015, 1.32, 16.8, R);
    }
    // outer-east wall boards facing the alley (x=21 → rotation -PI/2)
    { const f = 20.96; const R = -Math.PI / 2;
      const outE = [
        ['pocha', -17.6, 3.78, 2.8, 0.8], ['box', -14.6, 3.78, 2.8, 0.82], ['gamja', -11.1, 3.78, 3.0, 0.84],
        ['galbi', -7.8, 3.78, 2.8, 0.82], ['gogi', -3.7, 3.78, 3.0, 0.84], ['mart', -0.2, 3.78, 2.6, 0.8],
        ['beer', 4.2, 3.78, 2.8, 0.8], ['karaoke', 7.8, 3.78, 2.8, 0.82], ['chicken', 11.8, 3.78, 2.8, 0.8],
        ['pc', 16.2, 3.72, 2.6, 0.78],
        ['galbi', -13.0, 6.25, 2.6, 0.78], ['pocha', -5.2, 6.25, 2.6, 0.78], ['beer', 2.4, 6.25, 2.8, 0.78],
        ['gamja', 9.6, 6.25, 2.8, 0.8], ['karaoke', 15.2, 6.15, 2.6, 0.76], ['hof', 18.6, 6.15, 2.4, 0.72]
      ];
      for (const b of outE) hboard(b[0], b[3], b[4], f - 0.02, b[2], b[1], R);
      shopLit('pink', 3.0, 2.1, f - 0.015, 1.35, -2.0, R);
      shopLit('warm', 3.0, 2.1, f - 0.015, 1.35, 6.0, R);
      shopLit('pink', 3.0, 2.1, f - 0.015, 1.35, 8.6, R);
      shopLit('cool', 2.8, 2.05, f - 0.015, 1.32, 14.8, R);
      wallPanel(M.glassDark, 2.8, 2.05, f - 0.015, 1.32, -9.6, R);
      wallPanel(M.glassDark, 2.8, 2.05, f - 0.015, 1.32, 17.6, R);
    }
    // mid-facing ground floor panels + dense neon boards on inner-east strip west face (x=8.5 → rotation -PI/2)
    { const f = 8.46; const R = -Math.PI / 2;
      shopLit('warm', 3.6, 2.3, f - 0.015, 1.4, -4.2, R);
      shopLit('warm2', 3.6, 2.3, f - 0.015, 1.4, 2.4, R);
      shopLit('cool', 3.0, 2.2, f - 0.015, 1.35, 13.6, R);
      shopLit('warm', 3.0, 2.2, f - 0.015, 1.35, 17.2, R);
      wallPanel(M.glassDark, 3.0, 2.1, f - 0.015, 1.35, -17.5, R);
      const midE = [
        ['mart', 5.5, 3.78, 3.2, 0.86], ['galbi', 1.6, 3.78, 3.0, 0.84], ['gogi', -2.8, 3.78, 3.4, 0.88],
        ['beer', -6.6, 3.78, 2.8, 0.8], ['box', -17.7, 3.62, 2.9, 0.8],
        ['karaoke', 3.4, 6.15, 3.0, 0.82], ['pocha', -1.4, 6.15, 2.8, 0.8], ['gamja', -5.4, 6.15, 3.0, 0.82],
        ['pc', 7.4, 6.15, 2.4, 0.74], ['delivery', 14.6, 3.62, 2.8, 0.8]
      ];
      for (const b of midE) hboard(b[0], b[3], b[4], f - 0.02, b[2], b[1], R);
    }

    // ---- far skyline backdrops (visual only, outside playable grid)
    function skyline(zc, dir) {
      const specs = [
        [-26, -13.7, 0.5, 17, 6, 'office', 4.2], [-14, -6.9, 0.5, 26, 7, 'office', 3.6], [-3, 4.9, 0.5, 13, 8, 'cream', 3.8],
        [8, 15.7, 0.5, 22, 6.5, 'office', 4.0], [19, 31, 0.5, 30, 7, 'office', 5.2]
      ];
      for (const s of specs) {
        const x1 = s[0], x2 = s[1], h = s[3];
        const z1 = dir < 0 ? zc - 4 : zc, z2 = dir < 0 ? zc : zc + 4;
        const style = s[5];
        const w = x2 - x1;
        const mat = nightFacadeMat(style, w / 6.8, h / 3);
        const m = meshBox(mat, w, h, z2 - z1, (x1 + x2) / 2, h / 2, (z1 + z2) / 2, { shadow: false });
        m.receiveShadow = false;
      }
    }
    skyline(-26, -1);
    skyline(24, 1);
    for (const zc of [-20.15, 20.15]) {
      const style = zc < 0 ? 'dusk' : 'cream';
      for (const xa_xb of [[-21, -11.5], [11.5, 21]]) {
        const xa = xa_xb[0], xb = xa_xb[1];
        const mat = nightFacadeMat(style, (xb - xa) / 6.8, 2);
        meshBox(mat, xb - xa, 7.2, 0.4, (xa + xb) / 2, 3.6, zc, { shadow: false });
      }
    }
    // rooftop silhouettes (water tanks / rooftop boxes)
    meshCyl(M.metalDark, 0.85, 1.7, -22.6, 9.4 + 0.85, 8.0, { geo: cylGeo16 });
    meshBox(M.metalDark, 2.0, 1.2, 1.6, 22.4, 10.2 + 0.6, -8.0, { shadow: false });
    meshBox(M.metalDark, 1.8, 1.0, 1.4, -22.4, 6.6 + 0.5, -16.6, { shadow: false });
    meshCyl(M.metalDark, 0.8, 1.5, 22.6, 8.6 + 0.75, -16.4, { geo: cylGeo16 });

    // ================================================================ VERTICAL BLADE SIGNS (plane-based → merged per texture)
    const signEdge = flatMat(0x14171d, 0.5, 0.4);
    // v4 vertical blade sign: metal housing + double-sided lit faces + bezel strips + top/bottom steel brackets + hood light
    function bladeSign(name, x, z, y, w, h, o) {
      o = o || {};
      const t = o.thick || 0.14;
      const uv = V.signAtlas.uv[name];
      meshBox(M.signFrame, w + 0.10, h + 0.10, t, x, y, z, { shadow: false });
      const f1 = atlasPanel(V.signMat, uv, w - 0.04, h - 0.04, x, y, z + t / 2 + 0.004, 0);
      const f2 = atlasPanel(V.signMat, uv, w - 0.04, h - 0.04, x, y, z - t / 2 - 0.004, Math.PI);
      f1.castShadow = f2.castShadow = false;
      for (const dz of [1, -1]) {
        const zf = z + dz * (t / 2 + 0.014);
        meshBox(M.signFrame2, w + 0.08, 0.05, 0.03, x, y + h / 2 + 0.03, zf, { shadow: false });
        meshBox(M.signFrame2, w + 0.08, 0.05, 0.03, x, y - h / 2 - 0.03, zf, { shadow: false });
        meshBox(M.signFrame2, 0.05, h + 0.06, 0.03, x - w / 2 - 0.03, y, zf, { shadow: false });
        meshBox(M.signFrame2, 0.05, h + 0.06, 0.03, x + w / 2 + 0.03, y, zf, { shadow: false });
      }
      const wx = o.wallX;
      if (wx !== undefined) {
        const span = Math.abs(wx - x), dir = (x - wx) >= 0 ? 1 : -1;
        // upper & lower steel bracket arms with wall plates
        for (const vy of [h / 2 - 0.17, -h / 2 + 0.17]) {
          meshBox(M.metalDark, span + 0.06, 0.055, 0.055, (wx + x) / 2, y + vy, z, { shadow: false });
          meshBox(M.metalMid, 0.07, 0.12, 0.11, wx + dir * 0.045, y + vy, z, { shadow: false });
        }
        // diagonal tension brace (lower bracket → housing)
        const bl = Math.hypot(span * 0.78, h * 0.24);
        meshBox(M.metalDark, bl, 0.032, 0.032, wx + dir * span * 0.42, y + h / 2 - 0.17 - h * 0.12, z, { rz: dir * Math.atan2(h * 0.24, span * 0.78) * -1, shadow: false });
        // small hood light over the blade top
        meshBox(M.metalDark, 0.12, 0.04, w * 0.76, x, y + h / 2 + 0.085, z, { shadow: false });
        meshBox(M.lampWarm, 0.075, 0.02, w * 0.56, x, y + h / 2 + 0.06, z, { shadow: false });
      }
      return f1;
    }
    const eastSigns = [
      ['pocha', 20.6, -18.3, 5.9, 0.86, 3.0], ['karaoke', 20.62, -16.2, 4.4, 0.8, 2.7], ['box', 20.6, -13.9, 6.7, 0.86, 3.0],
      ['gogi', 20.62, -11.5, 4.7, 0.8, 2.6], ['pc', 20.62, -9.2, 6.6, 0.82, 2.8], ['galbi', 20.6, -6.6, 4.4, 0.84, 2.8],
      ['gamja', 20.6, -4.0, 6.5, 0.84, 2.9], ['mart', 20.62, -1.5, 5.4, 0.84, 2.8], ['beer', 20.6, 1.4, 4.6, 0.82, 2.7],
      ['chicken', 20.62, 4.6, 6.8, 0.8, 2.7], ['bunsik', 20.6, 6.8, 4.4, 0.8, 2.6], ['ingye', 20.6, 9.6, 6.6, 0.84, 2.9],
      ['hof', 20.62, 12.4, 4.4, 0.8, 2.6], ['pharmacy', 20.62, 15.4, 5.2, 0.8, 2.6], ['cafe', 20.6, 18.2, 4.2, 0.76, 2.4]
    ];
    for (const s of eastSigns) bladeSign(s[0], s[1], s[2], s[3], s[4], s[5], { wallX: 21 });
    const innerSigns = [
      ['box', 11.96, -16.2, 5.4, 0.82, 2.8], ['cafe', 11.98, -13.6, 4.3, 0.8, 2.6], ['gamja', 11.96, -11.2, 6.3, 0.82, 2.8],
      ['bunsik', 11.98, -9.0, 4.5, 0.78, 2.5], ['gogi', 11.96, -6.6, 6.2, 0.82, 2.8], ['chicken', 11.98, -4.4, 4.3, 0.8, 2.6],
      ['beer', 11.96, -1.8, 5.9, 0.8, 2.6], ['karaoke', 11.96, 0.8, 4.5, 0.82, 2.7], ['suwon', 11.96, 2.8, 6.6, 0.8, 2.7],
      ['mart', 11.96, 10.0, 4.8, 0.8, 2.6], ['pocha', 11.96, 12.6, 6.1, 0.82, 2.8], ['pc', 11.98, 15.0, 4.6, 0.8, 2.6],
      ['galbi', 11.96, 17.6, 5.6, 0.82, 2.8]
    ];
    for (const s of innerSigns) bladeSign(s[0], s[1], s[2], s[3], s[4], s[5], { wallX: 11.5 });
    const westSigns = [
      ['coffee', -20.66, -7.2, 5.6, 0.76, 2.5], ['beer', -11.84, 5.6, 5.0, 0.74, 2.4], ['cafe', -20.66, 5.2, 4.6, 0.72, 2.3],
      ['pharmacy', -11.84, -14.6, 4.4, 0.74, 2.4], ['pocha', -20.64, 13.4, 5.2, 0.78, 2.5],
      ['galbi', -20.64, -1.8, 5.3, 0.76, 2.5], ['gogi', -20.64, -11.2, 4.6, 0.74, 2.4], ['cafe', -11.84, -6.6, 4.3, 0.72, 2.3],
      ['box', -11.84, 11.2, 4.9, 0.74, 2.4], ['gamja', -20.64, 17.4, 4.6, 0.74, 2.4], ['beer', -11.84, 17.4, 5.4, 0.74, 2.4]
    ];
    for (const s of westSigns) bladeSign(s[0], s[1], s[2], s[3], s[4], s[5], { wallX: s[1] < -16 ? -21 : -11.5 });
    // NEW: mid-avenue blade signs (both walls) — placed between horizontal board bands
    const midWestBlades = [
      ['chicken', -15.95, 4.3, 0.8, 2.5], ['bakery', -7.4, 6.5, 0.8, 2.6], ['box', -2.65, 6.6, 0.82, 2.7], ['beer', 1.65, 6.4, 0.8, 2.6],
      ['gogi', 7.0, 6.5, 0.8, 2.6], ['pocha', 13.4, 6.2, 0.82, 2.7], ['galbi', 16.4, 4.4, 0.8, 2.5], ['gamja', 18.6, 6.0, 0.8, 2.5]
    ];
    for (const s of midWestBlades) bladeSign(s[0], -8.06, s[1], s[2], s[3], s[4], { wallX: -8.5 });
    const midEastBlades = [
      ['gogi', -15.95, 4.3, 0.8, 2.5], ['pocha', -7.7, 6.5, 0.8, 2.6], ['galbi', -3.35, 6.6, 0.82, 2.7], ['pc', 0.95, 6.4, 0.8, 2.6],
      ['chicken', 6.3, 6.5, 0.8, 2.6], ['mart', 13.2, 6.1, 0.8, 2.6], ['coffee', 16.2, 4.4, 0.8, 2.5], ['box', 18.8, 6.0, 0.8, 2.5]
    ];
    for (const s of midEastBlades) bladeSign(s[0], 8.06, s[1], s[2], s[3], s[4], { wallX: 8.5 });

    // AC outdoor units on alley/mid walls
    function acUnit(x, y, z, ry) {
      const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = ry || 0; root.add(g);
      const b = new THREE.Mesh(box, M.metalLight); b.scale.set(0.32, 0.62, 0.86); b.position.set(0, 0, 0); b.castShadow = true; g.add(b);
      const fan = new THREE.Mesh(cylGeo16, M.metalDark); fan.scale.set(0.25, 0.33, 0.25); fan.rotation.z = Math.PI / 2; fan.position.set(0.03, 0, 0.1); g.add(fan);
      const grille = new THREE.Mesh(box, M.smoke); grille.scale.set(0.02, 0.5, 0.07); grille.position.set(0.17, 0, -0.2); g.add(grille);
      return g;
    }
    acUnit(20.86, 5.2, -14.8, 0); acUnit(20.86, 6.8, -10.4, 0); acUnit(20.86, 4.4, -1.2, 0); acUnit(20.86, 5.8, 3.6, 0); acUnit(20.86, 4.6, 11.2, 0);
    acUnit(11.66, 5.6, -7.4, Math.PI); acUnit(11.66, 6.9, 0.0, Math.PI); acUnit(11.66, 5.2, 10.4, Math.PI); acUnit(11.66, 6.2, 14.2, Math.PI);
    // mid-facing AC units (2~3F)
    for (const a of [[-6.8, 4.4], [-2.4, 5.1], [2.9, 4.4], [6.9, 5.0], [15.4, 4.6], [-17.8, 4.4], [18.4, 5.0]]) acUnit(-8.34, a[1], a[0], 0);
    for (const a of [[-6.2, 4.4], [-1.6, 5.1], [1.4, 4.3], [6.4, 4.5], [13.4, 4.4], [17.2, 5.0], [-17.4, 4.6]]) acUnit(8.34, a[1], a[0], 0);
    // ground-standing AC outdoor units with concrete pads (east alley + west lane)
    function acFloor(x, z, ry) {
      meshBox(M.stone, 0.52, 0.1, 1.05, x, 0.05, z, { ry: ry || 0, shadow: false });
      acUnit(x, 0.47, z, ry);
      const alongX = Math.abs(Math.sin(ry || 0)) > 0.5;
      const hx = alongX ? 0.5 : 0.24, hz = alongX ? 0.24 : 0.5;
      solid(x - hx, x + hx, 0, 0.82, z - hz, z + hz, false);
    }
    acFloor(11.78, -10.9, Math.PI); acFloor(20.74, 8.8, 0); acFloor(11.78, 1.9, Math.PI); acFloor(-12.02, -11.2, 0); acFloor(-20.74, 10.8, 0);
    // drain pipes on walls
    for (const pz of [-12.6, -3.8, 4.2, 12.4]) meshCyl(M.metalDark, 0.06, 8.0, 11.44, 4.0, pz, { shadow: false });
    for (const pz of [-17, -4.5, 6.5, 14.5]) meshCyl(M.metalDark, 0.06, 8.4, 20.94, 4.2, pz, { shadow: false });
    for (const pz of [-19.4, -14.6, -11.8, -8.2, 0.6, 8.0, 11.8, 13.4, 15.4, 18.9]) meshCyl(M.metalDark, 0.055, 7.8, -8.44, 3.9, pz, { shadow: false });
    for (const pz of [-19.2, -13.4, -11.8, -5.0, 4.6, 8.7, 10.2, 11.8, 14.0, 15.0, 18.9]) meshCyl(M.metalDark, 0.055, 8.2, 8.44, 4.1, pz, { shadow: false });

    // ================================================================ MID — 수원시청 사거리
    function planter(x1, x2, z1, z2, o) {
      o = o || {};
      const h = o.h || 0.62;
      block(x1, x2, 0, h, z1, z2, M.stone, { walkable: false });
      meshBox(M.stoneDark, x2 - x1 - 0.18, 0.06, z2 - z1 - 0.18, (x1 + x2) / 2, h + 0.01, (z1 + z2) / 2, { shadow: false });
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      const n = o.bushes || 4;
      for (let i = 0; i < n; i++) {
        const bx = x1 + 0.55 + (x2 - x1 - 1.1) * ((i + 0.5) / n), bz = cz + Math.sin(i * 2.1) * ((z2 - z1) * 0.2);
        bushCluster(root, bx, h + 0.2, bz, 0.82 + (i % 2) * 0.12, i + 1);
      }
      solid(x1, x2, h, h + 0.42, z1, z2, false);
      if (o.curb) block(o.curb[0], o.curb[1], 0, 0.14, o.curb[2], o.curb[3], M.stone, { walkable: true, shadow: false });
    }
    planter(-6.9, -4.7, 5.3, 8.7, { h: 0.56, bushes: 4, curb: [-7.15, -4.45, 5.1, 8.9] });
    planter(-0.95, 0.95, -8.4, -5.2, { h: 0.55, bushes: 3 });
    planter(4.6, 6.8, -8.6, -5.6, { h: 0.56, bushes: 3, curb: [4.35, 7.05, -8.85, -5.35] });
    function bollard(x, z) {
      meshCyl(M.bollard, 0.11, 0.85, x, 0.425, z, {});
      solid(x - 0.13, x + 0.13, 0, 0.85, z - 0.13, z + 0.13, false);
    }
    bollard(-7.0, 4.6); bollard(-4.4, 8.9); bollard(5.1, -8.9); bollard(7.0, -5.5); bollard(7.6, 9.6); bollard(-7.6, 10.2);

    // ---- glass bus shelter on east sidewalk (z 1.8..6.2) · CC0 GLB (busStop 4.64×2.50×1.66m, long axis X → rotated to Z) ----
    {
      const _busGLB = addProp('busStop', 8.02, 0, 4.0, -Math.PI / 2, { scale: 0.9 });
      if (!_busGLB) {
        const g = new THREE.Group(); root.add(g);
        const fx = 7.72, bx = 8.16;
      for (const pz of [1.95, 6.05]) { meshBox(M.metalDark, 0.09, 2.5, 0.09, fx, 1.37, pz, { parent: g }); }
      meshBox(M.metalDark, 0.09, 2.5, 0.09, bx, 1.37, 1.95, { parent: g });
      meshBox(M.metalDark, 0.09, 2.5, 0.09, bx, 1.37, 6.05, { parent: g });
      meshBox(M.metalDark, 1.15, 0.09, 4.65, 7.9, 2.56, 4.0, { parent: g });
      meshBox(M.metalMid, 1.0, 0.035, 4.5, 7.86, 2.62, 4.0, { parent: g, shadow: false });
      meshBox(M.tubeCool, 0.9, 0.03, 0.08, 7.86, 2.6, 2.6, { parent: g, shadow: false });
      meshBox(M.tubeCool, 0.9, 0.03, 0.08, 7.86, 2.6, 5.4, { parent: g, shadow: false });
      const glassM = M.glass;
      meshBox(glassM, 0.035, 2.15, 4.0, bx, 1.28, 4.0, { parent: g, shadow: false });
      meshBox(glassM, 0.42, 2.15, 0.035, 7.94, 1.28, 2.0, { parent: g, shadow: false });
      meshBox(glassM, 0.42, 2.15, 0.035, 7.94, 1.28, 6.0, { parent: g, shadow: false });
      meshBox(M.metalDark, 0.05, 0.06, 4.05, bx, 2.36, 4.0, { parent: g, shadow: false });
      meshBox(M.metalDark, 0.05, 0.06, 4.05, bx, 0.2, 4.0, { parent: g, shadow: false });
      meshBox(M.wood, 0.4, 0.07, 3.0, bx - 0.24, 0.47, 3.9, { parent: g });
      for (const bz of [2.6, 5.2]) meshBox(M.metalDark, 0.34, 0.42, 0.08, bx - 0.24, 0.24, bz, { parent: g });
      meshBox(M.metalDark, 0.56, 1.36, 0.08, bx - 0.05, 1.55, 6.12, { parent: g });
      wallPanel(glowMat(T.poster, 0.85, { roughness: 0.9 }), 0.48, 1.22, bx - 0.05, 1.55, 6.165, 0);
      }
      solid(8.02, 8.3, 0, 2.55, 1.85, 6.15, false);
      solid(7.72, 8.48, 0.1, 0.55, 2.4, 5.4, false);
      solid(7.66, 7.78, 0, 2.55, 1.86, 2.04, false);
      solid(7.66, 7.78, 0, 2.55, 5.96, 6.14, false);
    }

    // ---- traffic light gantries ----
    function trafficMast(x, z, dir) {
      meshCyl(M.metalMid, 0.16, 5.9, x, 2.95, z, {});
      solid(x - 0.2, x + 0.2, 0, 5.9, z - 0.2, z + 0.2, false);
      const armLen = 6.4;
      const ax = x + dir * armLen / 2;
      meshCyl(M.metalMid, 0.09, armLen, ax, 5.6, z, { rz: Math.PI / 2, geo: cylGeo });
      meshCyl(M.metalMid, 0.05, 1.6, x + dir * 1.2, 5.05, z, { rz: dir * 0.5, geo: cylGeo });
      for (const off of [2.2, 4.8]) {
        const hx = x + dir * off;
        meshBox(M.metalDark, 0.4, 0.3, 0.22, hx, 5.36, z, {});
        meshBox(M.smoke, 1.22, 0.44, 0.3, hx, 5.42, z, {});
        for (const fz of [0.17, -0.17]) {
          const cols = [M.signalRed, M.signalAmber, M.signalGreen];
          for (let i = 0; i < 3; i++) {
            meshCyl(cols[i], 0.12, 0.04, hx - 0.36 + i * 0.36, 5.42, z + fz, { rx: Math.PI / 2, shadow: false, geo: cylGeo16 });
          }
        }
      }
    }
    trafficMast(7.85, 3.2, -1);
    trafficMast(-7.85, -9.9, 1);

    // ---- street lamps + ground light pools + halos ----
    const haloMats = {
      warm: new THREE.SpriteMaterial({ map: V.glow, color: 0xffc070, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      cool: new THREE.SpriteMaterial({ map: V.glow, color: 0xbcd6ff, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      red: new THREE.SpriteMaterial({ map: V.glow, color: 0xff3a3a, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      blue: new THREE.SpriteMaterial({ map: V.glow, color: 0x3a72ff, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      pink: new THREE.SpriteMaterial({ map: V.glow, color: 0xff5aa8, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }),
      neon: new THREE.SpriteMaterial({ map: V.glow, color: 0x6fd8ff, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })
    };
    function halo(mat, x, y, z, s, sy) {
      const sp = new THREE.Sprite(mat); sp.position.set(x, y, z); sp.scale.set(s, sy || s, 1); root.add(sp); return sp;
    }
    function poolMat(color, opacity) {
      const key = 'pool|' + color + '|' + opacity;
      if (matCache[key]) return matCache[key];
      const m = new THREE.MeshBasicMaterial({ map: V.pool, color: color, transparent: true, opacity: opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false });
      m.userData.batchable = true;
      matCache[key] = m; return m;
    }
    const P_WARM = poolMat(0xffb45c, 0.66), P_COOL = poolMat(0xbcd6ff, 0.28), P_PINK = poolMat(0xff5aa0, 0.46), P_RED = poolMat(0xff3a3a, 0.42), P_BLUE = poolMat(0x3a6cff, 0.42);
    let poolN = 0;
    function pool(mat, x, z, sx, sz) {
      const m = new THREE.Mesh(poolGeo, mat);
      m.rotation.x = -Math.PI / 2; m.rotation.z = (poolN % 3) * 0.7;
      m.scale.set(sx, sz, 1); m.position.set(x, 0.135 + (poolN % 7) * 0.002, z);
      m.castShadow = false; m.receiveShadow = false; poolN++;
      root.add(m); return m;
    }

    function lamp(x, z, dir, withHalo) {
      meshCyl(M.metalMid, 0.09, 5.3, x, 2.65, z, {});
      meshCyl(M.metalMid, 0.05, 1.5, x + dir * 0.65, 5.25, z, { rz: dir * 1.15, geo: cylGeo });
      const hx = x + dir * 1.3;
      meshBox(M.metalDark, 0.62, 0.12, 0.26, hx, 5.42, z, {});
      meshBox(M.lampWarm, 0.5, 0.04, 0.2, hx, 5.35, z, { shadow: false });
      solid(x - 0.14, x + 0.14, 0, 5.3, z - 0.14, z + 0.14, false);
      pool(P_WARM, hx, z, 6.6, 8.2);
      if (withHalo) halo(haloMats.warm, hx, 5.32, z, 1.35);
    }
    lamp(-7.75, 12.5, 1, true); lamp(7.75, 14.0, -1, true); lamp(-7.75, 1.0, 1, true); lamp(7.75, -3.6, -1, true); lamp(-7.75, -12.6, 1, true); lamp(7.75, -11.0, -1, true);
    function laneLamp(x, z, dir) {
      meshCyl(M.metalMid, 0.07, 4.6, x, 2.3, z, {});
      meshCyl(M.metalMid, 0.04, 0.9, x + dir * 0.4, 4.55, z, { rz: dir * 1.1, geo: cylGeo });
      meshBox(M.metalDark, 0.42, 0.1, 0.2, x + dir * 0.8, 4.68, z, {});
      meshBox(M.lampWarm, 0.32, 0.035, 0.15, x + dir * 0.8, 4.62, z, { shadow: false });
      solid(x - 0.11, x + 0.11, 0, 4.6, z - 0.11, z + 0.11, false);
      pool(P_WARM, x + dir * 0.8, z, 4.2, 4.2);
      halo(haloMats.warm, x + dir * 0.8, 4.6, z, 0.92);   // v6: light additive halo (shared warm material)
    }
    laneLamp(-11.85, -8, -1); laneLamp(-20.6, -1, 1); laneLamp(-11.85, 9, -1); laneLamp(-20.6, 16, 1);
    laneLamp(11.85, -11, 1); laneLamp(20.6, -7, -1); laneLamp(11.85, 2, 1); laneLamp(20.6, 12, -1);

    // v6 atmosphere: traffic-signal red lamp halos (both masts × two heads) + hero neon blade signs
    // every halo below reuses haloMats (no new textures/materials per sprite, +1 draw call each)
    for (const s of [[7.85 - 2.2 - 0.36, 3.2], [7.85 - 4.8 - 0.36, 3.2], [-7.85 + 2.2 - 0.36, -9.9], [-7.85 + 4.8 - 0.36, -9.9]])
      halo(haloMats.red, s[0], 5.42, s[1] + 0.24, 0.72);
    halo(haloMats.cool, 11.36, 3.56, 5.95, 2.2);     // 편의점 lit shopfront
    halo(haloMats.warm, 11.96, 5.9, -1.64, 2.2);     // 인계동 맥주 (east inner blade)
    halo(haloMats.pink, 11.96, 4.5, 0.96, 2.1);      // 노래방 (east inner blade)
    halo(haloMats.neon, 11.96, 6.6, 2.96, 2.1);      // 수원 (east inner blade)
    halo(haloMats.neon, 8.06, 6.4, 1.11, 2.1);       // PC방 (mid east blade)
    halo(haloMats.warm, -8.06, 6.4, 1.81, 2.1);      // 맥주 (mid west blade)
    halo(haloMats.warm, -11.84, 5.0, 5.76, 2.0);     // 맥주 (west inner blade)
    halo(haloMats.warm, 20.6, 4.6, 1.56, 2.0);       // 맥주 (east outer blade)
    halo(haloMats.warm, 20.62, 4.4, 12.56, 2.0);     // 호프 (east outer blade)

    // ================================================================ NEW v3 LANDMARK — 수원시청역 8·9번 출구 (near player spawn)
    (function subwayExit() {
      const x1 = 4.95, x2 = 7.0, z1 = 12.8, z2 = 16.0;
      const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
      const pitFloor = -1.55, wallT = 0.24;
      // pit floor
      meshBox(M.concDark, x2 - x1, 0.06, z2 - z1, cx, pitFloor, cz, { shadow: false });
      // descending stairs (9 steps, toward +x)
      for (let i = 0; i < 9; i++) {
        const sx1 = 5.0 + i * (1.76 / 9), sx2 = 5.0 + (i + 1) * (1.76 / 9);
        const top = -0.17 * (i + 1);
        meshBox(flatMat(0x5f6470, 0.86, 0.02), sx2 - sx1, top - (pitFloor + 0.03), 2.72, (sx1 + sx2) / 2, (top + pitFloor + 0.03) / 2, cz, { shadow: false });
        meshBox(M.metalMid, 0.04, 0.02, 2.72, sx1 + 0.02, top + 0.012, cz, { shadow: false }); // nosing strip
      }
      // interior walls below ground (darker tile so the canopy light reads as a lit stairwell)
      const pitMat = flatMat(0x272c35, 0.92, 0.02);
      meshBox(pitMat, x2 - x1, 0.9 - pitFloor, wallT, cx, (0.9 + pitFloor) / 2, z1 + wallT / 2, { shadow: false });
      meshBox(pitMat, x2 - x1, 0.9 - pitFloor, wallT, cx, (0.9 + pitFloor) / 2, z2 - wallT / 2, { shadow: false });
      meshBox(pitMat, wallT, 0.9 - pitFloor, z2 - z1, x2 - wallT / 2, (0.9 + pitFloor) / 2, cz, { shadow: false });
      meshBox(M.concDark, x2 - x1, 0.26, wallT, cx, 0.78, z1 + wallT / 2, { shadow: false });
      meshBox(M.concDark, x2 - x1, 0.26, wallT, cx, 0.78, z2 - wallT / 2, { shadow: false });
      meshBox(M.concDark, wallT, 0.26, z2 - z1, x2 - wallT / 2, 0.78, cz, { shadow: false });
      // above-ground wall caps + glass balustrade + stainless rails (north / south / east)
      meshBox(M.metalLight, x2 - x1 + 0.12, 0.09, wallT + 0.1, cx, 0.95, z1 + wallT / 2, { shadow: false });
      meshBox(M.metalLight, x2 - x1 + 0.12, 0.09, wallT + 0.1, cx, 0.95, z2 - wallT / 2, { shadow: false });
      meshBox(M.metalLight, wallT + 0.1, 0.09, z2 - z1 + 0.12, x2 - wallT / 2, 0.95, cz, { shadow: false });
      meshBox(M.glass, x2 - x1 - 0.1, 0.62, 0.03, cx, 1.32, z1 + wallT / 2, { shadow: false });
      meshBox(M.glass, x2 - x1 - 0.1, 0.62, 0.03, cx, 1.32, z2 - wallT / 2, { shadow: false });
      meshBox(M.glass, 0.03, 0.62, z2 - z1 - 0.1, x2 - wallT / 2, 1.32, cz, { shadow: false });
      meshCyl(M.metalLight, 0.035, x2 - x1 + 0.1, cx, 1.66, z1 + wallT / 2, { rz: Math.PI / 2, geo: cylGeo });
      meshCyl(M.metalLight, 0.035, x2 - x1 + 0.1, cx, 1.66, z2 - wallT / 2, { rz: Math.PI / 2, geo: cylGeo });
      meshCyl(M.metalLight, 0.035, z2 - z1 + 0.1, x2 - wallT / 2, 1.66, cz, { rx: Math.PI / 2, geo: cylGeo });
      // canopy columns (4)
      for (const px of [x1 + 0.06, x2 - 0.06]) for (const pz of [z1 + 0.12, z2 - 0.12]) meshBox(M.metalDark, 0.11, 2.95, 0.11, px, 1.475, pz, {});
      // roof frame
      meshBox(M.metalDark, 0.12, 0.14, z2 - z1 + 0.55, x1 - 0.12, 2.95, cz, {});
      meshBox(M.metalDark, 0.12, 0.14, z2 - z1 + 0.55, x2 + 0.12, 2.95, cz, {});
      for (const pz of [z1 - 0.2, cz, z2 + 0.2]) meshBox(M.metalDark, x2 - x1 + 0.5, 0.12, 0.1, cx, 2.95, pz, {});
      for (const rz of [13.45, 14.05, 14.75, 15.4]) meshBox(M.metalMid, x2 - x1 - 0.1, 0.06, 0.08, cx, 2.99, rz, { shadow: false });
      // glass roof
      meshBox(M.glass, x2 - x1 + 0.36, 0.035, z2 - z1 + 0.5, cx, 3.03, cz, { shadow: false });
      // fluorescent tubes under canopy + point light (see LIGHTS)
      meshBox(M.tubeCool, 0.08, 0.05, 2.0, cx - 0.36, 2.84, cz, { shadow: false });
      meshBox(M.tubeCool, 0.08, 0.05, 2.0, cx + 0.36, 2.84, cz, { shadow: false });
      // blue exit boards — west fascia (faces -x, toward the avenue) & south fascia (faces +z, toward player spawn)
      meshBox(M.metalDark, 0.07, 0.46, 2.24, x1 - 0.14, 2.66, cz, { shadow: false });
      atlasPanel(V.boardMat, V.boardAtlas.uv.subway, 2.16, 0.4, x1 - 0.19, 2.66, cz, -Math.PI / 2);
      meshBox(M.metalDark, 2.24, 0.42, 0.07, cx, 2.66, z2 + 0.2, { shadow: false });
      atlasPanel(V.boardMat, V.boardAtlas.uv.subwayS, 2.16, 0.36, cx, 2.66, z2 + 0.24, 0);
      // blue pylon sign at the SW corner (faces south, toward player spawn)
      meshCyl(M.metalDark, 0.05, 2.7, 4.72, 1.35, 16.38, {});
      meshBox(M.metalDark, 0.46, 1.76, 0.13, 4.72, 2.2, 16.38, {});
      wallPanel(glowMat(V.subwayPylon, 0.82), 0.4, 1.66, 4.72, 2.2, 16.455, 0);
      wallPanel(glowMat(V.subwayPylon, 0.82), 0.4, 1.66, 4.72, 2.2, 16.305, Math.PI);
      solid(4.42, 5.02, 0, 3.1, 16.1, 16.66, false);
      // tactile paving strip leading to the stairs
      meshBox(M.tactile, 1.0, 0.02, 1.7, 4.42, 0.03, cz, { shadow: false });
      meshBox(M.tactile, 2.72, 0.02, 0.32, cx, 0.03, z1 + 0.05, { shadow: false });
      // full pit + structure collider (blocks players, bots and bullets)
      solid(x1 - 0.1, x2 + 0.1, 0, 3.05, z1 - 0.1, z2 + 0.1, false);
      // canopy light pool on the road in front (west) of the stairs
      pool(P_COOL, 3.7, cz, 2.8, 3.6);
      halo(haloMats.cool, cx, 2.78, cz, 1.3, 0.75);
    })();

    // ================================================================ NEW v3 PROPS — 전술 엄폐물 / 거리 소품
    // ---- concrete jersey barriers ----
    function jerseyBarrier(cx, cz) {
      meshBox(M.jersey, 1.9, 0.2, 0.58, cx, 0.1, cz, {});
      meshBox(M.jersey, 1.9, 0.52, 0.36, cx, 0.46, cz, {});
      meshBox(M.jersey, 1.9, 0.34, 0.2, cx, 0.89, cz, {});
      wallPanel(M.barrierHazard, 1.3, 0.16, cx, 0.82, cz + 0.105, 0);
      wallPanel(M.barrierHazard, 1.3, 0.16, cx, 0.82, cz - 0.105, Math.PI);
      // small amber reflectors at the ends
      for (const sx of [-0.86, 0.86]) meshBox(M.coneBand, 0.08, 0.07, 0.06, cx + sx, 0.98, cz + 0.11, { shadow: false });
      solid(cx - 0.98, cx + 0.98, 0, 1.06, cz - 0.34, cz + 0.34, false);
    }
    jerseyBarrier(-5.8, 9.6);
    jerseyBarrier(1.6, 3.6);
    jerseyBarrier(-1.8, -3.0);
    jerseyBarrier(-4.8, -8.0);
    jerseyBarrier(5.9, 3.1);

    // ---- sandbag piles (stacked squashed spheres) ----
    function sandbagWall(cx, cz, alongX, cols, rows) {
      for (let r = 0; r < rows; r++) {
        const n = Math.max(1, cols - r);
        for (let i = 0; i < n; i++) {
          const t = (i - (n - 1) / 2) * 0.56;
          const off = (r % 2 ? 0.06 : -0.06);
          const m = new THREE.Mesh(bagGeo, (i + r) % 2 ? M.sandbag2 : M.sandbag);
          const bx = cx + (alongX ? t : off), bz = cz + (alongX ? off : t), by = 0.12 + r * 0.21;
          const ry = (alongX ? 0 : Math.PI / 2) + Math.sin(i * 1.7 + r) * 0.12;
          m.position.set(bx, by, bz);
          m.scale.set(alongX ? 0.34 : 0.27, 0.15, alongX ? 0.27 : 0.34);
          m.rotation.y = ry; m.castShadow = true; m.receiveShadow = false;
          root.add(m);
          // tie seam across the top of each burlap bag
          meshBox(M.sandbag2, alongX ? 0.07 : 0.30, 0.022, alongX ? 0.30 : 0.07, bx, by + 0.132, bz, { ry, shadow: false });
        }
      }
      const halfL = cols * 0.28, halfD = 0.3;
      const hx = alongX ? halfL : halfD, hz = alongX ? halfD : halfL;
      solid(cx - hx - 0.04, cx + hx + 0.04, 0, rows * 0.235 + 0.11, cz - hz - 0.04, cz + hz + 0.04, false);
    }
    sandbagWall(5.6, 1.35, true, 4, 3);    // in front of the patrol car
    sandbagWall(-6.4, 2.4, true, 3, 3);    // west corner pile
    sandbagWall(2.6, -6.4, true, 3, 2);    // mid-road cover north of intersection
    sandbagWall(17.6, 4.9, true, 2, 2);    // east box alley cover

    // ---- traffic cones + hazard tape ----
    function trafficCone(x, z) {
      meshBox(M.smoke, 0.42, 0.035, 0.42, x, 0.0175, z, { shadow: false });
      meshBox(M.coneOrange, 0.36, 0.04, 0.36, x, 0.05, z, { shadow: false });
      const m = new THREE.Mesh(coneGeo, M.coneOrange);
      m.scale.set(0.19, 0.60, 0.19); m.position.set(x, 0.345, z); m.castShadow = true; root.add(m);
      meshCyl(M.coneBand, 0.125, 0.075, x, 0.27, z, { geo: cylGeo16, shadow: false });
      meshCyl(M.coneBand, 0.092, 0.055, x, 0.42, z, { geo: cylGeo16, shadow: false });
      meshCyl(M.coneOrange, 0.045, 0.05, x, 0.62, z, { geo: cylGeo16, shadow: false });
    }
    function tape(x1, z1, x2, z2, y) {
      y = y || 0.92;
      const dx = x2 - x1, dz = z2 - z1, L = Math.hypot(dx, dz), a = Math.atan2(dx, dz);
      return meshBox(M.hazardTape, 0.03, 0.11, L, (x1 + x2) / 2, y, (z1 + z2) / 2, { ry: a, shadow: false });
    }
    const coneAt = [[4.55, 16.35], [7.25, 16.3], [4.55, 12.55], [3.45, 3.58], [7.3, 0.55], [16.0, 3.2], [3.3, -0.6], [-4.6, 9.05], [-7.3, 2.2], [18.9, 4.4]];
    for (const c of coneAt) trafficCone(c[0], c[1]);
    // tapes strung between cones / cover
    tape(4.55, 16.35, 7.25, 16.3, 0.86);      // subway pit south edge
    tape(4.55, 16.35, 4.55, 12.55, 0.86);     // subway pit west edge
    tape(3.45, 3.58, 1.6 + 0.95, 3.6, 0.9);   // barrier 2 → cone
    tape(7.3, 0.55, 5.6 + 1.24, 1.35, 0.92);  // sandbag → cone (right corner)
    tape(-7.3, 2.2, -6.4 - 0.93, 2.4, 0.9);   // lamp-side cone → west sandbags
    tape(3.3, -0.6, -1.8 + 0.95, -3.0, 0.95); // barrier 3 → cone
    tape(16.0, 3.2, 17.6 - 0.62, 4.9, 0.88);  // box alley sandbags → cone
    tape(18.9, 4.4, 17.6 + 0.62, 4.9, 0.9);

    // ---- patrol car (경찰 순찰차) — right corner of intersection · CC0 GLB (policeCar 1.79×1.35×4.40m, front +Z) ----
    (function policeCar() {
      const cx = 6.25, cz = -1.9, W = 1.78, L = 4.3;
      if (addProp('policeCar', cx, 0, cz, 0)) {
        // keep the emergency roof strobes (halo sprites + ground pools) and the exact v3 collider
        halo(haloMats.red, cx - 0.30, 1.33, cz - 0.1, 1.4);
        halo(haloMats.blue, cx + 0.30, 1.33, cz - 0.1, 1.4);
        pool(P_RED, cx - 0.42, cz - 0.4, 2.6, 3.6);
        pool(P_BLUE, cx + 0.42, cz - 0.4, 2.6, 3.6);
        solid(cx - W / 2 - 0.02, cx + W / 2 - 0.01, 0, 1.68, cz - L / 2, cz + L / 2, false);
        return;
      }
      const sideMat = new THREE.MeshStandardMaterial({ map: V.policeSide, roughness: 0.38, metalness: 0.2, envMapIntensity: 0.5, emissiveMap: V.policeSide, emissive: 0xffffff, emissiveIntensity: 0.1 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(W, 0.66, L), [sideMat, sideMat, M.policeWhite, M.policeWhite, M.policeWhite, M.policeWhite]);
      body.position.set(cx, 0.72, cz); body.castShadow = true; body.receiveShadow = true; root.add(body);
      // hood top & trunk top
      meshBox(M.policeWhite, W - 0.14, 0.12, 1.1, cx, 1.07, cz + 1.5, {});
      meshBox(M.policeWhite, W - 0.14, 0.1, 0.7, cx, 1.06, cz - 1.75, {});
      // cabin (glass sides, white roof)
      const cab = new THREE.Mesh(new THREE.BoxGeometry(W - 0.18, 0.56, 2.25), [M.glassDark, M.glassDark, M.policeWhite, M.policeWhite, M.glassDark, M.glassDark]);
      cab.position.set(cx, 1.33, cz - 0.1); cab.castShadow = true; root.add(cab);
      for (const pz of [cz - 1.16, cz - 0.12, cz + 0.9]) for (const sx of [-1, 1]) meshBox(M.policeWhite, 0.08, 0.6, 0.12, cx + sx * (W / 2 - 0.1), 1.33, pz, {});
      meshBox(M.policeWhite, W - 0.2, 0.08, 2.3, cx, 1.64, cz - 0.1, {});
      // slanted windshield & rear glass
      meshBox(M.glassDark, W - 0.34, 0.56, 0.05, cx, 1.34, cz + 1.03, { rx: -0.52 });
      meshBox(M.glassDark, W - 0.34, 0.56, 0.05, cx, 1.34, cz - 1.24, { rx: 0.52 });
      // bumpers, grille, lights
      meshBox(M.metalDark, W + 0.06, 0.22, 0.18, cx, 0.5, cz + L / 2 - 0.02, {});
      meshBox(M.metalDark, W + 0.06, 0.22, 0.18, cx, 0.5, cz - L / 2 + 0.02, {});
      meshBox(M.smoke, 0.9, 0.16, 0.05, cx, 0.8, cz + L / 2 + 0.075, { shadow: false });
      for (const sx of [-0.62, 0.62]) {
        meshBox(M.headlight, 0.36, 0.15, 0.05, cx + sx, 0.82, cz + L / 2 + 0.075, { shadow: false });
        meshBox(M.beaconRed, 0.34, 0.12, 0.05, cx + sx, 0.86, cz - L / 2 - 0.075, { shadow: false });
      }
      meshBox(M.cream, 0.52, 0.13, 0.03, cx, 0.52, cz + L / 2 + 0.1, { shadow: false }); // plate
      // roof lightbar (red / blue glow)
      meshBox(M.metalDark, 1.12, 0.07, 0.26, cx, 1.71, cz - 0.1, {});
      meshBox(M.beaconRed, 0.46, 0.15, 0.24, cx - 0.3, 1.82, cz - 0.1, { shadow: false });
      meshBox(M.beaconBlue, 0.46, 0.15, 0.24, cx + 0.3, 1.82, cz - 0.1, { shadow: false });
      halo(haloMats.red, cx - 0.3, 1.86, cz - 0.1, 1.6);
      halo(haloMats.blue, cx + 0.3, 1.86, cz - 0.1, 1.6);
      pool(P_RED, cx - 0.42, cz - 0.4, 2.6, 3.6);
      pool(P_BLUE, cx + 0.42, cz - 0.4, 2.6, 3.6);
      // wheels (tyre + rim + hub cap) with wheel-arch flares
      function wheel(wx, wz) {
        meshCyl(M.smoke, 0.40, 0.15, wx, 0.36, wz, { rz: Math.PI / 2, geo: cylGeo16 });
        meshCyl(M.black, 0.36, 0.24, wx, 0.36, wz, { rz: Math.PI / 2, geo: cylGeo16 });
        meshCyl(M.metalLight, 0.20, 0.25, wx, 0.36, wz, { rz: Math.PI / 2, geo: cylGeo16 });
        meshCyl(M.metalDark, 0.085, 0.265, wx, 0.36, wz, { rz: Math.PI / 2, geo: cylGeo });
      }
      wheel(cx - 0.82, cz + 1.35); wheel(cx + 0.82, cz + 1.35); wheel(cx - 0.82, cz - 1.35); wheel(cx + 0.82, cz - 1.35);
      for (const sx of [-1, 1]) for (const wz of [cz + 1.35, cz - 1.35]) {
        meshBox(M.smoke, 0.07, 0.09, 0.92, cx + sx * (W / 2 + 0.005), 0.70, wz, { shadow: false });
        meshBox(M.smoke, 0.07, 0.26, 0.10, cx + sx * (W / 2 + 0.005), 0.60, wz + 0.44, { shadow: false });
        meshBox(M.smoke, 0.07, 0.26, 0.10, cx + sx * (W / 2 + 0.005), 0.60, wz - 0.44, { shadow: false });
      }
      // side trim, door handles, mirrors, A-pillar spotlights, antenna
      for (const sx of [-1, 1]) {
        const bx = cx + sx * (W / 2 + 0.008);
        meshBox(M.metalDark, 0.025, 0.09, L - 1.1, bx, 0.60, cz, { shadow: false });
        meshBox(M.metalMid, 0.045, 0.045, 0.17, bx + sx * 0.012, 0.98, cz + 0.10, { shadow: false });
        meshBox(M.metalMid, 0.045, 0.045, 0.17, bx + sx * 0.012, 0.98, cz - 0.72, { shadow: false });
        meshBox(M.metalDark, 0.20, 0.035, 0.035, cx + sx * (W / 2 + 0.10), 1.22, cz + 0.74, { shadow: false });
        meshBox(M.metalDark, 0.07, 0.15, 0.20, cx + sx * (W / 2 + 0.19), 1.16, cz + 0.74, {});
        meshBox(M.headlight, 0.05, 0.075, 0.075, cx + sx * (W / 2 - 0.05), 1.46, cz + 0.86, { shadow: false });
      }
      meshCyl(M.metalDark, 0.012, 0.9, cx + 0.55, 1.70, cz - 1.35, { geo: cylGeo });
      meshCyl(M.metalDark, 0.010, 0.45, cx - 0.45, 1.68, cz - 1.25, { geo: cylGeo });
      // front push bar + grille slats + rear plate/exhaust
      for (const px of [-0.42, 0.42]) meshBox(M.metalDark, 0.07, 0.56, 0.07, cx + px, 0.72, cz + L / 2 + 0.13, { shadow: false });
      meshBox(M.metalDark, 1.0, 0.06, 0.06, cx, 0.92, cz + L / 2 + 0.13, { shadow: false });
      meshBox(M.metalDark, 1.0, 0.06, 0.06, cx, 0.68, cz + L / 2 + 0.13, { shadow: false });
      for (let i = 0; i < 3; i++) meshBox(M.metalMid, 0.86, 0.022, 0.05, cx, 0.78 + i * 0.04, cz + L / 2 + 0.11, { shadow: false });
      meshBox(M.metalDark, 1.05, 0.07, 0.07, cx, 0.50, cz - L / 2 - 0.11, { shadow: false });
      meshBox(M.cream, 0.46, 0.13, 0.03, cx, 0.56, cz - L / 2 - 0.16, { shadow: false });
      meshCyl(M.metalDark, 0.035, 0.22, cx - 0.55, 0.33, cz - L / 2 - 0.02, { geo: cylGeo, rx: Math.PI / 2 });
      meshBox(M.beaconRed, 0.30, 0.10, 0.04, cx - 0.62, 0.86, cz - L / 2 - 0.085, { shadow: false });
      meshBox(M.beaconRed, 0.30, 0.10, 0.04, cx + 0.62, 0.86, cz - L / 2 - 0.085, { shadow: false });
      // collider (maxX kept at 7.12 so the narrow east sidewalk nav cell stays open)
      solid(cx - W / 2 - 0.02, cx + W / 2 - 0.01, 0, 1.68, cz - L / 2, cz + L / 2, false);
    })();

    // ---- delivery scooters (one upright, one fallen) · CC0 GLB (scooter 0.67×1.48×1.85m, front +Z) ----
    function scooter(x, z, rotY, fallen) {
      if (addProp('scooter', x, fallen ? 0.30 : 0, z, rotY || 0, { rz: fallen ? 1.47 : 0 })) {
        const hx = fallen ? 0.64 : 0.4, hz = fallen ? 1.02 : 1.02;
        const topY = fallen ? 0.78 : 1.38;
        solid(x - hx, x + hx, 0, topY, z - hz, z + hz, false);
        return;
      }
      const g = new THREE.Group(); g.position.set(x, fallen ? 0.26 : 0, z);
      g.rotation.set(0, rotY || 0, fallen ? 1.47 : 0, 'YXZ');
      root.add(g);
      // deck + rear body + front shield
      meshBox(M.scooterDark, 0.34, 0.08, 0.95, 0, 0.32, -0.05, { parent: g });
      meshBox(M.scooterWhite, 0.4, 0.36, 0.64, 0, 0.52, -0.42, { parent: g });
      meshBox(M.scooterWhite, 0.42, 0.74, 0.14, 0, 0.84, 0.48, { parent: g, rx: -0.24 });
      meshBox(M.scooterWhite, 0.22, 0.14, 0.52, 0, 0.62, 0.62, { parent: g });
      // seat
      meshBox(M.black, 0.32, 0.1, 0.62, 0, 0.78, -0.34, { parent: g });
      // handlebar + grips + mirrors
      meshCyl(M.metalDark, 0.025, 0.58, 0, 1.19, 0.42, { parent: g, rz: Math.PI / 2 });
      meshCyl(M.black, 0.035, 0.14, -0.24, 1.19, 0.42, { parent: g, rz: Math.PI / 2 });
      meshCyl(M.black, 0.035, 0.14, 0.24, 1.19, 0.42, { parent: g, rz: Math.PI / 2 });
      for (const sx of [-0.26, 0.26]) {
        meshCyl(M.metalDark, 0.012, 0.22, sx, 1.3, 0.42, { parent: g, rz: sx * 1.1 });
        meshBox(M.black, 0.12, 0.08, 0.03, sx * 1.45, 1.42, 0.42, { parent: g });
      }
      // headlight + front fender
      meshBox(M.headlight, 0.16, 0.12, 0.05, 0, 1.02, 0.57, { parent: g, shadow: false });
      // wheels
      meshCyl(M.black, 0.26, 0.12, 0, 0.26, 0.68, { parent: g, rz: Math.PI / 2, geo: cylGeo16 });
      meshCyl(M.metalLight, 0.11, 0.13, 0, 0.26, 0.68, { parent: g, rz: Math.PI / 2, geo: cylGeo16 });
      meshCyl(M.black, 0.26, 0.13, 0, 0.26, -0.64, { parent: g, rz: Math.PI / 2, geo: cylGeo16 });
      meshCyl(M.metalLight, 0.11, 0.14, 0, 0.26, -0.64, { parent: g, rz: Math.PI / 2, geo: cylGeo16 });
      // delivery box on rear rack + glowing "배달" sides
      meshBox(M.delivBox, 0.5, 0.46, 0.46, 0, 1.02, -0.76, { parent: g });
      for (const sx of [-0.254, 0.254]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.38), M.delivGlow);
        p.position.set(sx, 1.02, -0.76); p.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2; g.add(p);
      }
      // kickstand
      meshBox(M.metalDark, 0.04, 0.34, 0.04, -0.16, 0.17, -0.1, { parent: g, rz: 0.35 });
      // collider
      const hx = fallen ? 0.64 : 0.4, hz = fallen ? 1.02 : 1.02;
      const topY = fallen ? 0.78 : 1.38;
      solid(x - hx, x + hx, 0, topY, z - hz, z + hz, false);
    }
    scooter(-4.25, -6.2, 0.1, false);    // upright delivery scooter on the avenue
    scooter(-6.4, 13.15, 0.0, true);     // fallen scooter near the west curb (spawn view)

    // ---- vending machines · CC0 GLB (vending 1.00×1.83×0.77m, front +Z) ----
    function vending(x, z, ry, flipped) {
      if (addProp('vending', x, 0, z, (ry || 0) + (flipped ? Math.PI : 0), { scale: 0.98 })) {
        const alongX = Math.abs(Math.sin(ry || 0)) > 0.5;
        const hx = alongX ? 0.38 : 0.49, hz = alongX ? 0.49 : 0.38;
        solid(x - hx, x + hx, 0, 1.9, z - hz, z + hz, false);
        return;
      }
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0; root.add(g);
      meshBox(M.vendBody, 0.95, 1.86, 0.72, 0, 0.93, 0, { parent: g });
      meshBox(M.tubeCool, 0.86, 0.05, 0.07, 0, 1.83, 0.34, { parent: g, shadow: false });
      const p = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 1.72), M.vendGlow);
      if (flipped) { p.position.set(0, 0.95, -0.365); p.rotation.y = Math.PI; } else { p.position.set(0, 0.95, 0.365); }
      g.add(p);
      const alongX = Math.abs(Math.sin(ry || 0)) > 0.5;
      const hx = alongX ? 0.38 : 0.49, hz = alongX ? 0.49 : 0.38;
      solid(x - hx, x + hx, 0, 1.9, z - hz, z + hz, false);
      return g;
    }
    vending(20.56, 1.0, -Math.PI / 2, false);   // outer east alley wall (front faces -x)
    vending(-11.9, 6.9, Math.PI / 2, true);     // Nahye lane inner wall (front faces -x via flipped)
    pool(P_COOL, 20.14, 1.0, 2.0, 2.0); pool(P_COOL, -12.3, 6.9, 2.0, 2.0);
    halo(haloMats.cool, 20.16, 1.2, 1.0, 0.7); halo(haloMats.cool, -12.32, 1.2, 6.9, 0.7);

    // ---- trash cans / distribution boxes / ground AC pads ----
    function trashCan(x, z) {
      meshCyl(M.trashBody, 0.26, 0.8, x, 0.4, z, { geo: cylGeo16 });
      meshCyl(M.metalDark, 0.28, 0.07, x, 0.84, z, { geo: cylGeo16 });
      meshCyl(M.metalDark, 0.1, 0.04, x, 0.9, z, { geo: cylGeo });
      solid(x - 0.26, x + 0.26, 0, 0.9, z - 0.26, z + 0.26, false);
    }
    trashCan(12.1, 10.9); trashCan(20.35, -2.7); trashCan(-20.45, 3.2); trashCan(-12.1, -9.4); trashCan(12.1, -9.4); trashCan(20.4, 13.4);
    function distBox(x, z, ry) {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry || 0; root.add(g);
      meshBox(M.stone, 1.0, 0.14, 0.56, 0, 0.07, 0, { parent: g, shadow: false });
      meshBox(M.distBody, 0.9, 1.3, 0.46, 0, 0.79, 0, { parent: g });
      meshBox(M.distBody, 0.98, 0.08, 0.54, 0, 1.48, 0, { parent: g });
      for (let i = 0; i < 5; i++) meshBox(M.metalDark, 0.6, 0.03, 0.02, 0, 1.15 - i * 0.07, 0.235, { parent: g, shadow: false });
      const lbl = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.2), M.hazardLabel);
      lbl.position.set(0.24, 1.0, 0.236); g.add(lbl);
      const alongX = Math.abs(Math.sin(ry || 0)) > 0.5;
      const hx = alongX ? 0.28 : 0.5, hz = alongX ? 0.5 : 0.28;
      solid(x - hx, x + hx, 0, 1.52, z - hz, z + hz, false);
    }
    distBox(-11.88, -18.9, -Math.PI / 2); distBox(20.62, -15.4, Math.PI / 2); distBox(11.78, 2.3, Math.PI / 2);

    // ================================================================ WEST LANE — 나혜석거리
    // ginkgo street tree · CC0 GLB (tree 3.10×5.60×3.10m incl. 0.9m tree grate, base at y=0)
    function tree(x, z, s) {
      s = s || 1;
      if (addProp('tree', x, 0, z, ((x * 1.7 + z * 0.9) % 6.28), { scale: [s, s * 0.98, s] })) {
        solid(x - 0.18 * s, x + 0.18 * s, 0, 2.7 * s, z - 0.18 * s, z + 0.18 * s, false);
        return;
      }
      // stone tree-pit curb + soil + iron grate bars
      meshBox(M.stoneDark, 1.20, 0.11, 0.11, x, 0.055, z - 0.56, {});
      meshBox(M.stoneDark, 1.20, 0.11, 0.11, x, 0.055, z + 0.56, {});
      meshBox(M.stoneDark, 0.11, 0.11, 1.02, x - 0.56, 0.055, z, {});
      meshBox(M.stoneDark, 0.11, 0.11, 1.02, x + 0.56, 0.055, z, {});
      meshBox(M.soil, 1.0, 0.045, 1.0, x, 0.022, z, { shadow: false });
      for (const gz of [-0.28, 0, 0.28]) meshBox(M.metalDark, 0.9, 0.018, 0.045, x, 0.052, z + gz, { shadow: false });
      // trunk (tapered, two segments) + root collar
      meshCyl(M.trunk, 0.155 * s, 0.16 * s, x, 0.10 * s, z, { geo: cylGeo });
      meshCyl(M.trunk, 0.14 * s, 1.45 * s, x, 0.72 * s, z, { geo: cylGeo });
      meshCyl(M.trunk, 0.11 * s, 1.35 * s, x + 0.03 * s, 2.05 * s, z - 0.02 * s, { geo: cylGeo, rz: -0.05 });
      // main branches
      meshCyl(M.trunk, 0.055 * s, 1.0 * s, x - 0.30 * s, 2.78 * s, z + 0.05 * s, { geo: cylGeo, rz: 0.78 });
      meshCyl(M.trunk, 0.05 * s, 0.95 * s, x + 0.32 * s, 2.84 * s, z - 0.08 * s, { geo: cylGeo, rz: -0.74 });
      meshCyl(M.trunk, 0.045 * s, 0.9 * s, x + 0.02 * s, 2.86 * s, z - 0.30 * s, { geo: cylGeo, rx: -0.72 });
      // layered canopy: smooth core clusters (ico level 2) + faceted outer leaf puffs
      const core = [[0, 3.58, 0, 1.00, 0], [0.52, 3.28, 0.34, 0.74, 1], [-0.54, 3.32, -0.30, 0.78, 2], [0.08, 4.24, -0.10, 0.72, 0]];
      core.forEach((b, i) => {
        const m = new THREE.Mesh(icoMid, [M.green, M.green3, M.green2][b[4]]);
        m.position.set(x + b[0] * s, b[1] * s, z + b[2] * s);
        m.scale.set(b[3] * s * 1.10, b[3] * s * 0.86, b[3] * s * 1.04); m.rotation.set(i * 0.8, i * 1.3, i * 0.3);
        m.castShadow = true; root.add(m);
      });
      const puffs = [[0.74, 2.98, -0.10, 0.46], [-0.76, 3.02, 0.28, 0.48], [-0.12, 3.10, 0.68, 0.44], [0.28, 3.02, -0.64, 0.45],
        [0.60, 3.80, 0.42, 0.47], [-0.50, 3.88, -0.46, 0.45], [-0.34, 3.66, 0.60, 0.40], [0.46, 3.72, -0.44, 0.42],
        [0.02, 4.66, 0.12, 0.42], [-0.10, 4.44, -0.28, 0.37], [0.24, 4.42, 0.24, 0.37], [0.0, 4.10, 0.44, 0.38]];
      puffs.forEach((b, i) => {
        const m = new THREE.Mesh(icoLow, [M.green2, M.green, M.green3][(i + 1) % 3]);
        m.position.set(x + b[0] * s, b[1] * s, z + b[2] * s);
        m.scale.set(b[3] * s * 1.12, b[3] * s * 0.82, b[3] * s * 1.04); m.rotation.set(i * 0.9, i * 1.7, i * 0.5);
        m.castShadow = true; root.add(m);
      });
      solid(x - 0.18 * s, x + 0.18 * s, 0, 2.7 * s, z - 0.18 * s, z + 0.18 * s, false);
    }
    // relocated to the café-side curbs so the central walking / sight line to the arch stays clear
    tree(-13.45, -16.9, 1.0); tree(-13.45, -10.3, 0.95); tree(-13.45, 6.8, 1.02); tree(-13.45, 17.8, 0.88); tree(-18.9, 18.4, 0.9);
    function parasol(x, z, r) {
      r = r || 1.3;
      meshCyl(M.metalDark, 0.26, 0.06, x, 0.03, z, { geo: cylGeo16 });
      meshCyl(M.metalLight, 0.035, 2.35, x, 1.17, z, {});
      const c = new THREE.Mesh(new THREE.ConeGeometry(r, 0.50, 12), M.parasol);
      c.position.set(x, 2.42, z); c.castShadow = true; root.add(c);
      // rim valance + vent cap so it reads as fabric, not a paper sheet
      meshCyl(M.parasol, r * 0.985, 0.09, x, 2.19, z, { geo: cylGeo16, shadow: false });
      const cap = new THREE.Mesh(new THREE.ConeGeometry(r * 0.32, 0.17, 12), M.parasol);
      cap.position.set(x, 2.73, z); cap.castShadow = true; root.add(cap);
      meshCyl(M.metalLight, 0.045, 0.12, x, 2.83, z, { geo: cylGeo });
    }
    function cafeTable(x, z) {
      meshCyl(M.woodLight, 0.52, 0.06, x, 0.74, z, {});
      meshCyl(M.metalDark, 0.06, 0.74, x, 0.37, z, {});
      meshCyl(M.metalDark, 0.26, 0.05, x, 0.03, z, {});
      solid(x - 0.5, x + 0.5, 0, 0.78, z - 0.5, z + 0.5, false);
      for (const s of [-1, 1]) {
        const cx = x + s * 0.82, cz = z;
        meshBox(M.wood, 0.42, 0.05, 0.42, cx, 0.46, cz, {});
        meshBox(M.wood, 0.42, 0.5, 0.05, cx + s * 0.19, 0.7, cz, {});
        for (const lx of [-0.16, 0.16]) for (const lz of [-0.16, 0.16]) meshBox(M.metalDark, 0.04, 0.45, 0.04, cx + lx, 0.225, cz + lz, { shadow: false });
      }
    }
    function woodPlanter(x, z, len, alongZ) {
      const w = alongZ ? 0.55 : len, d = alongZ ? len : 0.55;
      block(x - w / 2, x + w / 2, 0, 0.55, z - d / 2, z + d / 2, M.wood, {});
      meshBox(M.soil, w - 0.1, 0.04, d - 0.1, x, 0.56, z, { shadow: false });
      meshBox(M.woodLight, w + 0.02, 0.06, d + 0.02, x, 0.52, z, { shadow: false });
      const n = Math.max(2, Math.round(len / 0.75));
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const bx = x + (alongZ ? 0 : t * (len - 0.6)), bz = z + (alongZ ? t * (len - 0.6) : 0);
        bushCluster(root, bx, 0.74, bz, 0.72 + (i % 2) * 0.1, i + 3);
      }
      solid(x - w / 2, x + w / 2, 0.55, 1.0, z - d / 2, z + d / 2, false);
    }
    parasol(-19.2, -8.3); cafeTable(-19.3, -8.3); woodPlanter(-18.2, -6.4, 2.6, true);
    parasol(-19.1, -3.0); cafeTable(-19.2, -3.0); woodPlanter(-18.2, -0.6, 2.2, true);
    parasol(-19.2, 2.0); cafeTable(-19.3, 2.0); woodPlanter(-18.2, 4.4, 2.4, true);
    parasol(-19.2, 8.6); cafeTable(-19.3, 8.6); woodPlanter(-18.3, 6.6, 2.0, true);
    parasol(-19.2, 15.0); cafeTable(-19.3, 15.0); woodPlanter(-18.2, 12.6, 2.2, true);
    parasol(-12.9, -5.2); cafeTable(-13.0, -5.2); woodPlanter(-12.25, -2.6, 2.2, true);
    parasol(-12.9, 1.4); cafeTable(-13.0, 1.4); woodPlanter(-12.25, 3.8, 2.2, true);
    parasol(-13.0, 15.2); cafeTable(-13.1, 15.2); woodPlanter(-12.3, 13.0, 2.0, true);
    function railing(x, z, len, alongZ) {
      const w = alongZ ? 0.08 : len, d = alongZ ? len : 0.08;
      meshBox(M.wood, w, 0.08, d, x, 0.95, z, {});
      meshBox(M.wood, w, 0.06, d, x, 0.52, z, {});
      const n = Math.round(len);
      for (let i = 0; i <= n; i++) {
        const t = i / n - 0.5;
        meshBox(M.woodDark, 0.07, 0.95, 0.07, x + (alongZ ? 0 : t * len), 0.48, z + (alongZ ? t * len : 0), {});
      }
      solid(x - w / 2, x + w / 2, 0, 1.0, z - d / 2, z + d / 2, false);
    }
    railing(-17.55, -8.3, 3.0, false);
    railing(-17.55, 2.0, 3.0, false);
    for (const bz of [10.4, -10.4]) {
      meshBox(M.cream, 1.35, 0.72, 0.5, -15.2, 0.36, bz, { ry: 0.12 });
      solid(-15.9, -14.5, 0, 0.75, bz - 0.35, bz + 0.35, false);
      meshBox(M.red, 1.0, 0.12, 0.52, -15.2, 0.62, bz, { ry: 0.12, shadow: false });
    }
    meshBox(M.woodDark, 0.62, 1.05, 0.06, -14.3, 0.55, -12.0, { rx: -0.14, ry: 0.4 });
    meshBox(M.woodDark, 0.62, 1.05, 0.06, -14.3, 0.55, -11.5, { rx: 0.14, ry: 0.4 });

    // ---- overhead road signs ----
    function overheadRoadSign(cx, cy, cz, w, h, flip) {
      const tex = T.roadSign;
      const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.42, metalness: 0.1, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.82, envMapIntensity: 0.6 });
      const backMat = flatMat(0x4d5661, 0.5, 0.5);
      const sg = flip ? -1 : 1;               // which way the lit face points (flip = face -z, back +z)
      meshBox(backMat, w, h, 0.07, cx, cy, cz - sg * 0.04, { shadow: true });
      const pl = wallPanel(faceMat, w - 0.04, h - 0.04, cx, cy, cz + sg * 0.002, flip ? Math.PI : 0);
      meshBox(flatMat(0xf0f3f6, 0.6, 0.2), w + 0.06, 0.06, 0.1, cx, cy + h / 2, cz - sg * 0.01, { shadow: false });
      meshBox(flatMat(0xf0f3f6, 0.6, 0.2), w + 0.06, 0.06, 0.1, cx, cy - h / 2, cz - sg * 0.01, { shadow: false });
      for (const sx of [-w * 0.34, w * 0.34]) meshBox(M.metalMid, 0.07, 1.1, 0.07, cx + sx, cy - h / 2 - 0.45, cz - sg * 0.02, { shadow: false });
      if (flip) {
        // frame + cross braces on the grey back so it reads as the rear of a road sign, not a blank billboard
        for (const sy of [-h * 0.34, h * 0.34]) meshBox(M.metalMid, w - 0.1, 0.07, 0.05, cx, cy + sy, cz + 0.012, { shadow: false });
        meshBox(M.metalMid, 0.07, h - 0.2, 0.05, cx - w * 0.26, cy, cz + 0.012, { shadow: false });
        meshBox(M.metalMid, 0.07, h - 0.2, 0.05, cx + w * 0.26, cy, cz + 0.012, { shadow: false });
        const br = meshBox(M.metalMid, Math.hypot(w * 0.52, h * 0.68), 0.06, 0.04, cx, cy, cz + 0.014, { shadow: false });
        br.rotation.z = Math.atan2(h * 0.68, w * 0.52);
      }
      return pl;
    }
    overheadRoadSign(3.55, 6.78, 3.16, 4.3, 2.15);
    overheadRoadSign(-4.6, 6.78, -10.4, 4.3, 2.15, true); // northbound sign: back faces the spawn view
    { const poleX = -7.85, poleZ = 11.4;
      meshCyl(M.metalMid, 0.06, 3.6, poleX, 1.8, poleZ, {});
      meshBox(flatMat(0x4d5661, 0.5, 0.5), 2.24, 1.14, 0.05, poleX, 3.3, poleZ + 0.02, { shadow: false });
      wallPanel(glowMat(T.roadSign, 0.4), 2.2, 1.1, poleX, 3.3, poleZ + 0.06, 0);
      solid(poleX - 0.1, poleX + 0.1, 0, 3.6, poleZ - 0.1, poleZ + 0.1, false);
    }
    { // second ground road sign on the east sidewalk near the subway exit
      const poleX = 8.0, poleZ = 16.5;
      meshCyl(M.metalMid, 0.06, 3.6, poleX, 1.8, poleZ, {});
      meshBox(flatMat(0x4d5661, 0.5, 0.5), 2.24, 1.14, 0.05, poleX - 0.7, 3.3, poleZ, { shadow: false });
      wallPanel(glowMat(T.roadSign, 0.4), 2.2, 1.1, poleX - 0.7, 3.3, poleZ + 0.06, 0);
      solid(poleX - 0.1, poleX + 0.1, 0, 3.6, poleZ - 0.1, poleZ + 0.1, false);
    }

    // ---- Nahye-seok street stone arch (upgraded double-sided glow + lighting) ----
    function nahyeArch(zc) {
      const stone = tmat(T.wallWarm, 1.2, 1.8, { rough: 0.9, tint: 0x9c9288 });
      const stoneB = tmat(T.sand, 0.8, 0.8, { rough: 0.92, bumpScale: 0.6, tint: 0xa89f92 });
      for (const px of [-20.55, -12.05]) {
        block(px - 0.36, px + 0.36, 0, 4.45, zc - 0.42, zc + 0.42, stone, {});
        meshBox(stoneB, 0.98, 0.5, 1.08, px, 0.25, zc, {});
        solid(px - 0.49, px + 0.49, 0, 0.5, zc - 0.54, zc + 0.54, false);
        meshBox(stoneB, 0.94, 0.34, 1.04, px, 4.62, zc, {});
        meshBox(stoneB, 0.86, 0.22, 0.96, px, 4.9, zc, {});
        meshBox(stoneB, 0.78, 0.12, 0.92, px, 1.3, zc, { shadow: false });
        meshBox(stoneB, 0.78, 0.12, 0.92, px, 3.2, zc, { shadow: false });
        meshBox(M.lampWarm, 0.06, 0.6, 0.16, px + (px < -16 ? 0.39 : -0.39), 2.6, zc, { shadow: false });
        meshBox(M.lampWarm, 0.06, 0.6, 0.16, px + (px < -16 ? 0.39 : -0.39), 3.7, zc, { shadow: false });
        meshBox(M.lampWarm, 0.14, 0.34, 0.06, px, 1.9, zc + (zc > -10 ? 0.43 : 0.43), { shadow: false });
        meshBox(M.lampWarm, 0.14, 0.34, 0.06, px, 1.9, zc - 0.43, { shadow: false });
      }
      block(-21.1, -11.5, 5.02, 6.02, zc - 0.4, zc + 0.4, stone, { collide: false });
      meshBox(stoneB, 9.9, 0.18, 1.0, -16.3, 6.11, zc, {});
      meshBox(stoneB, 9.9, 0.14, 0.92, -16.3, 4.90, zc, { shadow: false });
      // coffered underside (stone ribs + cornice rails) so the beam reads as structure, not a flat slab
      for (const cx of [-19.6, -18.2, -16.3, -14.4, -13.0]) meshBox(M.stoneDark, 0.16, 0.11, 0.80, cx, 4.975, zc, { shadow: false });
      meshBox(M.stoneDark, 8.6, 0.09, 0.12, -16.3, 4.98, zc - 0.30, { shadow: false });
      meshBox(M.stoneDark, 8.6, 0.09, 0.12, -16.3, 4.98, zc + 0.30, { shadow: false });
      meshBox(stoneB, 8.6, 0.05, 0.78, -16.3, 5.005, zc, { shadow: false });
      const archMat = new THREE.MeshStandardMaterial({ map: V.archSign, roughness: 0.45, metalness: 0.08, emissive: 0xffffff, emissiveMap: V.archSign, emissiveIntensity: 1.35, envMapIntensity: 0.5 });
      wallPanel(archMat, 6.2, 0.92, -16.3, 5.50, zc + 0.44, 0);
      wallPanel(archMat, 6.2, 0.92, -16.3, 5.50, zc - 0.44, Math.PI);
      for (const sx of [-1, 1]) meshBox(M.metalMid, 0.42, 0.80, 0.05, -16.3 + sx * 3.42, 5.50, zc + 0.43 * (sx > 0 ? 1 : 1), { shadow: false });
      for (const sx of [-1, 1]) meshBox(M.metalMid, 0.42, 0.80, 0.05, -16.3 + sx * 3.42, 5.50, zc - 0.43, { shadow: false });
      // glowing underside strips + lanterns
      meshBox(M.tubeCool, 6.3, 0.05, 0.06, -16.3, 4.85, zc + 0.3, { shadow: false });
      meshBox(M.tubeCool, 6.3, 0.05, 0.06, -16.3, 4.85, zc - 0.3, { shadow: false });
      for (const lx of [-19.4, -17.6, -15.0, -13.2]) {
        meshCyl(M.metalDark, 0.02, 0.35, lx, 4.78, zc, { shadow: false });
        meshBox(M.lampWarm, 0.22, 0.3, 0.22, lx, 4.5, zc, { shadow: false });
        halo(haloMats.warm, lx, 4.5, zc, 0.6);
      }
      pool(P_WARM, -16.3, zc, 4.0, 4.0);
    }
    nahyeArch(-2.0);

    // ================================================================ EAST LANE — 인계동 박스 상가 골목 (1-ton box truck, v4 detail pass)
    {
      const tx1 = 12.05, tx2 = 15.15, tz1 = -4.6, tz2 = 1.45;
      const cx = (tx1 + tx2) / 2, cw = tx2 - tx1;                  // 13.6 / 3.10
      // CC0 GLB box van (boxTruck 2.15×2.23×5.20m, front +Z) scaled to the 1-ton truck bay (≈2.7×2.9×6.0m)
      const _truckGLB = addProp('boxTruck', cx, 0, -1.79, 0, { scale: [1.26, 1.30, 1.16] });
      if (!_truckGLB) {
      const sideMat = new THREE.MeshStandardMaterial({ map: T.truckSide, roughness: 0.5, metalness: 0.15, envMapIntensity: 0.5, emissive: 0xffffff, emissiveMap: T.truckSide, emissiveIntensity: 0.08 });
      const white = M.white, alum = M.metalLight, dk = M.smoke;
      // ---- chassis rails & side guards
      meshBox(dk, 1.7, 0.24, 5.7, cx, 0.64, -1.80, { shadow: false });
      meshBox(M.metalMid, 0.12, 0.14, 5.0, tx1 + 0.42, 0.55, -1.95, { shadow: false });
      meshBox(M.metalMid, 0.12, 0.14, 5.0, tx2 - 0.42, 0.55, -1.95, { shadow: false });
      for (const px of [tx1 - 0.02, tx2 + 0.02]) {
        meshBox(M.metalMid, 0.04, 0.075, 2.0, px, 0.60, -1.80, { shadow: false });
        for (const pz of [-2.65, -1.80, -0.95]) meshBox(M.metalDark, 0.04, 0.34, 0.05, px, 0.70, pz, { shadow: false });
      }
      // ---- cargo box (y 1.06..3.10)
      const by1 = 1.06, by2 = 3.10, bz1 = -4.58, bz2 = -0.78;
      const cargo = new THREE.Mesh(new THREE.BoxGeometry(cw, by2 - by1, bz2 - bz1), [sideMat, sideMat, white, dk, white, white]);
      cargo.position.set(cx, (by1 + by2) / 2, (bz1 + bz2) / 2); cargo.castShadow = true; cargo.receiveShadow = true; root.add(cargo);
      // aluminium corner posts + edge frame
      for (const px of [tx1 + 0.035, tx2 - 0.035]) for (const pz of [bz1 + 0.035, bz2 - 0.035]) meshBox(alum, 0.075, by2 - by1 + 0.02, 0.075, px, (by1 + by2) / 2, pz, { shadow: false });
      for (const pz of [bz1 + 0.03, bz2 - 0.03]) for (const py of [by2 - 0.035, by1 + 0.04]) meshBox(alum, cw + 0.04, 0.08, 0.085, cx, py, pz, { shadow: false });
      for (const px of [tx1 + 0.03, tx2 - 0.03]) for (const py of [by2 - 0.035, by1 + 0.04]) meshBox(alum, 0.07, 0.08, bz2 - bz1, px, py, (bz1 + bz2) / 2, { shadow: false });
      // roof ribs
      for (let i = 0; i < 5; i++) meshBox(alum, cw - 0.12, 0.035, 0.06, cx, by2 + 0.018, bz1 + 0.5 + i * 0.70, { shadow: false });
      // side rub rails + amber marker lights
      for (const px of [tx1 - 0.014, tx2 + 0.014]) {
        meshBox(M.metalMid, 0.028, 0.09, bz2 - bz1 - 0.24, px, by1 + 0.24, (bz1 + bz2) / 2, { shadow: false });
        meshBox(M.metalMid, 0.028, 0.055, bz2 - bz1 - 0.24, px, by1 + 0.56, (bz1 + bz2) / 2, { shadow: false });
        for (const lz of [-4.15, -3.0, -1.9, -0.95]) meshBox(M.signalAmber, 0.02, 0.05, 0.10, px, by1 + 0.10, lz, { shadow: false });
      }
      // rear doors: centre seam, lock rods, hinges, tail lights, underride bar, plate
      meshBox(M.metalDark, 0.03, by2 - by1 - 0.14, 0.02, cx, (by1 + by2) / 2, bz1 - 0.012, { shadow: false });
      for (const px of [cx - 0.95, cx + 0.95]) {
        meshCyl(M.metalMid, 0.018, by2 - by1 - 0.22, px, (by1 + by2) / 2, bz1 - 0.03, { geo: cylGeo, shadow: false });
        meshBox(M.metalMid, 0.17, 0.04, 0.04, px, by1 + 0.72, bz1 - 0.03, { shadow: false });
      }
      for (const hx of [cx - 1.3, cx + 1.3]) for (const hy of [by1 + 0.32, by2 - 0.32]) meshBox(M.metalDark, 0.09, 0.15, 0.03, hx, hy, bz1 - 0.02, { shadow: false });
      meshBox(M.metalMid, cw - 0.3, 0.12, 0.08, cx, 0.60, bz1 - 0.02, { shadow: false });
      for (const px of [tx1 + 0.4, tx2 - 0.4]) meshBox(M.beaconRed, 0.34, 0.12, 0.04, px, 0.86, bz1 - 0.03, { shadow: false });
      meshBox(M.cream, 0.44, 0.12, 0.02, cx, 0.62, bz1 - 0.04, { shadow: false });

      // ---- cab (cab-over, z -0.74..1.00, y 0.74..2.22)
      const cabX1 = tx1 + 0.12, cabX2 = tx2 - 0.12, cabW = cabX2 - cabX1; // 2.86
      const cb1 = -0.74, cb2 = 1.00, cy1 = 0.74, cy2 = 2.22;
      meshBox(white, cabW, cy2 - cy1, cb2 - cb1, cx, (cy1 + cy2) / 2, (cb1 + cb2) / 2, {});
      meshBox(white, cabW + 0.04, 0.22, cb2 - cb1 + 0.04, cx, cy1 + 0.02, (cb1 + cb2) / 2 + 0.015, {});
      // windshield: recessed dark glass + A-pillars + top header + wipers
      meshBox(M.truckGlass, cabW - 0.36, 0.70, 0.04, cx, 1.67, cb2 + 0.012, { rx: -0.10 });
      meshBox(white, 0.12, 0.82, 0.08, cx - cabW / 2 + 0.06, 1.67, cb2 - 0.01, {});
      meshBox(white, 0.12, 0.82, 0.08, cx + cabW / 2 - 0.06, 1.67, cb2 - 0.01, {});
      meshBox(white, cabW, 0.09, 0.08, cx, 2.095, cb2 - 0.02, {});
      for (const wx of [-0.52, 0.26]) { const w = meshBox(M.metalDark, 0.028, 0.34, 0.028, cx + wx, 1.41, cb2 + 0.035, { shadow: false }); w.rotation.z = 0.95; }
      // cab side: windows, door seams, handles, steps, mirrors
      for (const sx of [-1, 1]) {
        const wx = cx + sx * (cabW / 2 + 0.006);
        meshBox(M.truckGlass, 0.03, 0.54, 0.90, wx, 1.66, 0.26, {});
        meshBox(white, 0.045, 0.56, 0.07, wx, 1.66, -0.22, {});
        meshBox(M.metalDark, 0.02, 0.96, 0.03, wx + sx * 0.006, 1.30, -0.11, { shadow: false });
        meshBox(M.metalDark, 0.02, 0.96, 0.03, wx + sx * 0.006, 1.30, 0.86, { shadow: false });
        meshBox(M.metalDark, 0.035, 0.045, 0.15, wx + sx * 0.012, 1.18, 0.58, { shadow: false });
        // cab step
        meshBox(white, 0.12, 0.06, 0.62, cx + sx * (cabW / 2 - 0.08), 0.52, 0.16, {});
        meshBox(M.metalDark, 0.13, 0.03, 0.62, cx + sx * (cabW / 2 - 0.08), 0.55, 0.16, { shadow: false });
        // mirror arm + head
        meshBox(M.metalDark, 0.24, 0.035, 0.035, cx + sx * (cabW / 2 + 0.11), 1.90, 0.84, { shadow: false });
        meshBox(M.metalDark, 0.035, 0.32, 0.035, cx + sx * (cabW / 2 + 0.22), 1.74, 0.84, { shadow: false });
        meshBox(M.metalDark, 0.075, 0.36, 0.18, cx + sx * (cabW / 2 + 0.235), 1.54, 0.84, {});
        meshBox(M.truckGlass, 0.02, 0.30, 0.14, cx + sx * (cabW / 2 + 0.195), 1.54, 0.84, { shadow: false });
      }
      // front: grille bars, headlights, indicators, bumper, plate, lower lip
      meshBox(M.smoke, cabW - 1.9, 0.16, 0.05, cx, 1.09, cb2 + 0.02, { shadow: false });
      for (let i = 0; i < 3; i++) meshBox(M.metalMid, cabW - 1.9, 0.024, 0.06, cx, 1.04 + i * 0.05, cb2 + 0.032, { shadow: false });
      const hlm = flatMat(0xf6efd2, 0.25, 0.1, { emissive: 0xfff0c8, emissiveIntensity: 0.85 });
      for (const sx of [-1, 1]) {
        meshBox(hlm, 0.42, 0.20, 0.05, cx + sx * 0.96, 1.07, cb2 + 0.03, { shadow: false });
        meshBox(M.signalAmber, 0.16, 0.08, 0.05, cx + sx * 1.15, 0.95, cb2 + 0.035, { shadow: false });
      }
      meshBox(M.metalMid, cabW + 0.08, 0.26, 0.18, cx, 0.62, cb2 + 0.10, {});
      meshBox(M.smoke, cabW - 0.5, 0.10, 0.06, cx, 0.50, cb2 + 0.16, { shadow: false });
      meshBox(M.cream, 0.50, 0.14, 0.03, cx, 0.62, cb2 + 0.20, { shadow: false });
      meshBox(M.metalDark, 0.42, 0.028, 0.012, cx, 0.648, cb2 + 0.219, { shadow: false });
      meshBox(M.metalDark, 0.30, 0.028, 0.012, cx, 0.598, cb2 + 0.219, { shadow: false });
      // roof: marker lamps + antenna
      for (const mx of [-0.8, 0, 0.8]) meshBox(M.signalAmber, 0.14, 0.035, 0.05, cx + mx, cy2 + 0.02, cb2 - 0.06, { shadow: false });
      meshCyl(M.metalDark, 0.008, 0.7, cx - cabW / 2 + 0.25, cy2 + 0.35, cb1 + 0.15, { geo: cylGeo });
      // cab/cargo gap trim
      meshBox(M.smoke, cabW - 0.1, 0.10, 0.06, cx, 1.30, cb1 - 0.02, { shadow: false });

      // ---- wheels (axle along x, correct orientation) + arches + mud flaps + tank/battery
      function wheel(wx, wz, dual) {
        const wdt = dual ? 0.42 : 0.30;
        meshCyl(M.black, 0.45, wdt, wx, 0.45, wz, { rz: Math.PI / 2, geo: cylGeo16 });
        meshCyl(M.metalLight, 0.21, wdt + 0.02, wx, 0.45, wz, { rz: Math.PI / 2, geo: cylGeo16 });
        meshCyl(M.metalDark, 0.09, wdt + 0.05, wx, 0.45, wz, { rz: Math.PI / 2, geo: cylGeo });
      }
      wheel(tx1 + 0.15, -3.4, true); wheel(tx2 - 0.15, -3.4, true);
      wheel(tx1 + 0.16, -0.10, false); wheel(tx2 - 0.16, -0.10, false);
      for (const sx of [tx1, tx2]) {
        const out = sx < cx ? -1 : 1;
        for (const wz of [-3.4, -0.10]) {
          meshBox(M.smoke, 0.13, 0.085, 1.16, sx + out * 0.045, 0.955, wz, { shadow: false });
          meshBox(M.smoke, 0.13, 0.30, 0.10, sx + out * 0.045, 0.81, wz - 0.52, { shadow: false });
          meshBox(M.smoke, 0.13, 0.30, 0.10, sx + out * 0.045, 0.81, wz + 0.52, { shadow: false });
          meshBox(M.smoke, 0.06, 0.26, 0.58, sx + out * 0.055, 0.63, wz, { shadow: false });
        }
        meshBox(M.smoke, 0.34, 0.42, 0.03, sx + out * 0.10, 0.36, -4.02, { shadow: false });
      }
      meshCyl(M.metalLight, 0.21, 0.92, tx1 + 0.36, 0.62, -1.95, { geo: cylGeo16, rx: Math.PI / 2 }); // fuel tank
      meshBox(M.metalDark, 0.44, 0.03, 0.05, tx1 + 0.36, 0.84, -1.70, { shadow: false });
      meshBox(M.metalDark, 0.44, 0.03, 0.05, tx1 + 0.36, 0.84, -2.20, { shadow: false });
      meshBox(M.smoke, 0.34, 0.34, 0.62, tx2 - 0.34, 0.62, -1.75, {});
      meshCyl(M.metalDark, 0.035, 0.5, tx2 - 0.2, 0.44, -4.3, { geo: cylGeo, rx: Math.PI / 2 });
      }
      solid(tx1 - 0.1, tx2 + 0.1, 0, 3.05, tz1 - 0.1, tz2 + 0.1, false);
      solid(tx1 - 0.05, tx2 + 0.05, 0, 1.9, tz2, tz2 + 0.55, false);
    }

    function blueTable(x, z) {
      meshCyl(M.blueLight, 0.46, 0.045, x, 0.74, z, {});
      meshCyl(M.metalLight, 0.045, 0.72, x, 0.36, z, {});
      meshCyl(M.metalDark, 0.28, 0.04, x, 0.02, z, {});
      solid(x - 0.45, x + 0.45, 0, 0.78, z - 0.45, z + 0.45, false);
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + 0.4;
        const sx = x + Math.cos(a) * 0.82, sz = z + Math.sin(a) * 0.82;
        meshCyl(M.blue, 0.19, 0.44, sx, 0.22, sz, {});
      }
    }
    blueTable(13.5, 4.6); blueTable(13.4, 7.6);
    block(12.2, 13.0, 0, 0.85, 2.4, 3.2, M.yellowLine, {});
    meshBox(M.woodDark, 1.0, 0.04, 0.85, 12.6, 0.87, 2.8, { shadow: false });
    block(19.8, 20.6, 0, 0.7, -2.4, -1.6, M.smoke, {});
    block(19.9, 20.7, 0, 0.55, -5.6, -5.0, M.woodDark, {});

    function utilPole(x, z) {
      meshCyl(flatMat(0x4d4a46, 0.9, 0.05), 0.12, 7.6, x, 3.8, z, {});
      meshBox(M.metalDark, 1.1, 0.07, 0.07, x, 6.9, z, {});
      solid(x - 0.15, x + 0.15, 0, 7.6, z - 0.15, z + 0.15, false);
      return new THREE.Vector3(x, 7.1, z);
    }
    const p1 = utilPole(20.55, -14.2), p2 = utilPole(11.85, -15.4), p3 = utilPole(20.55, -11.0), p4 = utilPole(11.85, -1.2), p5 = utilPole(20.55, 2.2), p6 = utilPole(11.85, 12.0);
    const cableMat = new THREE.LineBasicMaterial({ color: 0x101216, transparent: true, opacity: 0.85 });
    function cable(a, b, sag) {
      const pts = [];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const p = new THREE.Vector3().lerpVectors(a, b, t);
        p.y -= Math.sin(Math.PI * t) * (sag || 0.7);
        pts.push(p);
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      root.add(new THREE.Line(geo, cableMat));
    }
    cable(p1, p2, 0.8); cable(p3, p4, 0.9); cable(p4, p5, 0.85); cable(p4, p6, 0.9); cable(p2, p4, 1.0); cable(p1.clone().add(new THREE.Vector3(0, -0.3, 0)), p3.clone().add(new THREE.Vector3(0, -0.3, 0)), 0.5);
    cable(p5, p6, 0.95);
    // mid-avenue + Nahye lane overhead cables
    cable(new THREE.Vector3(-8.4, 6.8, -3.5), new THREE.Vector3(8.5, 6.4, -4.2), 0.9);
    cable(new THREE.Vector3(-8.4, 6.4, 1.0), new THREE.Vector3(8.5, 6.9, 0.6), 0.85);
    cable(new THREE.Vector3(-8.4, 6.5, 8.0), new THREE.Vector3(8.5, 6.2, 7.4), 0.95);
    cable(new THREE.Vector3(-8.4, 6.3, -11.6), new THREE.Vector3(8.5, 6.6, -11.0), 0.9);
    cable(new THREE.Vector3(8.5, 6.2, 13.8), new THREE.Vector3(8.5, 6.2, 0.4), 0.8);
    cable(new THREE.Vector3(-11.5, 6.2, -9.5), new THREE.Vector3(-21, 6.6, -9.0), 0.7);
    cable(new THREE.Vector3(-11.5, 6.3, 12.6), new THREE.Vector3(-21, 6.5, 13.2), 0.75);

    // ================================================================ ELEVATED PEDESTRIAN BRIDGE (z -15..-13, deck y 2.0)
    {
      const DZ1 = -15.0, DZ2 = -13.0, DY = 2.0;
      const deckMat = tmat(T.sidewalk, 12 / 1.5, 2 / 1.5, { rough: 0.7, tint: 0x7a808c });
      block(-6, 6, DY - 0.18, DY, DZ1, DZ2, deckMat, { walkable: true });
      meshBox(M.metalDark, 12.1, 0.22, 0.12, 0, DY - 0.12, DZ1 - 0.02, { shadow: false });
      meshBox(M.metalDark, 12.1, 0.22, 0.12, 0, DY - 0.12, DZ2 + 0.02, { shadow: false });
      for (const gx of [-4.5, -1.5, 1.5, 4.5]) meshBox(M.metalMid, 0.3, 0.3, 2.0, gx, DY - 0.34, -14, { shadow: false });
      for (const px of [-5.6, 5.6]) for (const pz of [DZ1 + 0.25, DZ2 - 0.25]) {
        meshBox(M.concrete, 0.42, 1.82, 0.42, px, 0.91, pz, {});
        solid(px - 0.23, px + 0.23, 0, 1.82, pz - 0.23, pz + 0.23, false);
      }
      for (const rz of [DZ1 - 0.04, DZ2 + 0.04]) {
        solid(-6, 6, DY, DY + 1.02, rz - 0.07, rz + 0.07, false);
        meshBox(M.metalDark, 12, 0.08, 0.1, 0, DY + 1.0, rz, {});
        meshBox(M.metalDark, 12, 0.06, 0.08, 0, DY + 0.55, rz, {});
        meshBox(M.glass, 12, 0.5, 0.03, 0, DY + 0.72, rz, { shadow: false });
        for (let px = -6; px <= 6; px += 1.5) meshBox(M.metalDark, 0.09, 1.0, 0.09, px, DY + 0.5, rz, {});
      }
      for (const px of [-6, 6]) meshBox(M.metalDark, 0.16, 1.1, 2.2, px, DY + 0.55, -14, { shadow: false });
      const stepMat = M.concrete;
      for (const dir of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          const top = DY - 0.2 * (i + 1);
          const xin = dir * (6 + i * 0.5), xout = dir * (6 + (i + 1) * 0.5);
          const x1 = Math.min(xin, xout), x2 = Math.max(xin, xout);
          block(x1, x2, 0, top, DZ1, DZ2, stepMat, { walkable: true });
          meshBox(M.metalMid, 0.07, 0.025, 2.0, dir * (6 + i * 0.5 + 0.25), top + 0.006, -14, { shadow: false });
          for (const rz of [DZ1 - 0.04, DZ2 + 0.04]) {
            meshBox(M.metalDark, 0.5, 0.07, 0.08, (x1 + x2) / 2, top + 1.0, rz, {});
            meshBox(M.metalDark, 0.5, 0.06, 0.07, (x1 + x2) / 2, top + 0.55, rz, {});
            meshBox(M.glass, 0.5, 0.5, 0.025, (x1 + x2) / 2, top + 0.72, rz, { shadow: false });
            solid(x1, x2, top, top + 1.02, rz - 0.06, rz + 0.06, false);
            meshBox(M.metalDark, 0.08, 1.05, 0.08, dir * (6 + (i + 1) * 0.5), top + 0.5, rz, {});
          }
        }
        meshBox(M.metalMid, 0.07, 0.025, 2.0, dir * 10.75, 0.012, -14, { shadow: false });
        for (const rz of [DZ1 - 0.04, DZ2 + 0.04]) meshBox(M.metalDark, 0.12, 1.1, 0.12, dir * 11.0, 0.55, rz, {});
        meshBox(M.metalMid, 5.0, 0.2, 0.16, dir * 8.5, 0.92, DZ1 + 0.2, { shadow: false, rz: dir * -0.38 });
      }
      for (const px of [-5.6, 5.6]) for (const rz of [DZ1 + 0.15, DZ2 - 0.15]) {
        meshCyl(M.metalDark, 0.045, 1.5, px, DY + 0.75, rz, { shadow: false });
        meshBox(M.lampWarm, 0.24, 0.08, 0.24, px, DY + 1.56, rz, { shadow: false });
        halo(haloMats.warm, px, DY + 1.56, rz, 0.55);
      }
      meshBox(M.metalDark, 11.6, 0.12, 0.12, 0, DY + 2.6, DZ1, { shadow: false });
      for (const px of [-5.7, 5.7]) meshBox(M.metalDark, 0.12, 1.5, 0.12, px, DY + 1.9, DZ1, { shadow: false });
      hboard('mart', 3.4, 0.80, 0, DY + 2.1, DZ1 - 0.02, Math.PI, 0.70);
      hboard('mart', 3.4, 0.80, 0, DY + 2.1, DZ1 + 0.04, 0, 0.70);
    }
    woodPlanter(-10.6, -16.4, 2.0, true);
    woodPlanter(10.6, -16.2, 1.8, true);

    // ================================================================ static geometry batching
    (function batchStatic() {
      root.updateMatrixWorld(true);
      const buckets = new Map();
      const remove = [];
      root.traverse(o => {
        if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh) return;
        if (Array.isArray(o.material)) return;
        const m = o.material;
        if (!m) return;
        if (m.transparent && !(m.userData && m.userData.batchable)) return;
        if (m.isMeshBasicMaterial && (m.side === THREE.BackSide || m.fog === false) && !(m.userData && m.userData.batchable)) return;
        const key = m.uuid; // merge cast/receive variants per material → ~half the draw calls
        let g = o.geometry;
        g = g.index ? g.toNonIndexed() : g.clone();
        g.applyMatrix4(o.matrixWorld);
        if (!g.attributes.normal) g.computeVertexNormals();
        const n = g.attributes.position.count;
        if (!g.attributes.uv) {
          const uv = new Float32Array(n * 2); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        }
        let b = buckets.get(key);
        if (!b) { b = { mat: m, cast: false, recv: false, list: [] }; buckets.set(key, b); }
        b.cast = b.cast || o.castShadow; b.recv = b.recv || o.receiveShadow;
        b.list.push(g);
        remove.push(o);
      });
      for (const o of remove) { if (o.parent) o.parent.remove(o); }
      for (const b of buckets.values()) {
        let total = 0; for (const g of b.list) total += g.attributes.position.count;
        const pos = new Float32Array(total * 3), nor = new Float32Array(total * 3), uv = new Float32Array(total * 2);
        let o = 0;
        for (const g of b.list) {
          const n = g.attributes.position.count;
          pos.set(g.attributes.position.array, o * 3);
          nor.set(g.attributes.normal.array, o * 3);
          uv.set(g.attributes.uv.array, o * 2);
          o += n;
          g.dispose && g.dispose();
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
        geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
        geo.computeBoundingSphere();
        const mesh = new THREE.Mesh(geo, b.mat);
        mesh.castShadow = b.cast; mesh.receiveShadow = b.recv; mesh.matrixAutoUpdate = false;
        if (b.mat.transparent) mesh.renderOrder = 4;
        root.add(mesh);
      }
    })();

    // ================================================================ LIGHTS / SKY / FOG (dusk → early night)
    root.add(propRoot);   // CC0 GLB props load asynchronously and live OUTSIDE the batchStatic merger
    const skyMat = new THREE.MeshBasicMaterial({ map: V.duskSky, side: THREE.BackSide, fog: false, depthWrite: false });
    const sky = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), skyMat);
    sky.rotation.y = 0.8; root.add(sky);
    const cloudMat = new THREE.MeshBasicMaterial({ map: T.cloud, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide, color: 0x4c3f6e });
    const clouds = [];
    const cl = [[-70, 46, -120, 66, 32], [44, 58, -132, 78, 38], [112, 42, -36, 56, 26], [-122, 46, 24, 64, 28], [18, 62, 122, 82, 34], [-42, 40, 112, 52, 24]];
    cl.forEach(c => {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(c[3], c[4]), cloudMat);
      p.position.set(c[0], c[1], c[2]); p.lookAt(0, 8, 0); root.add(p); clouds.push(p);
    });
    const hemi = new THREE.HemisphereLight(0x6478ec, 0x42344f, 0.52);
    root.add(hemi);
    const sun = new THREE.DirectionalLight(0xa0b8ff, 0.55); // cool moon / blue-hour key (casts shadows)
    sun.position.set(-26, 36, -18); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 5; sun.shadow.camera.far = 140;
    sun.shadow.camera.left = -36; sun.shadow.camera.right = 36;
    sun.shadow.camera.top = 36; sun.shadow.camera.bottom = -36;
    sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
    root.add(sun); root.add(sun.target);
    const fill = new THREE.DirectionalLight(0xff9a66, 0.34); // low sunset rim from the south-west
    fill.position.set(30, 12, 26); root.add(fill);
    // warm street point lights — kept to 6 total for cost
    const plights = [
      [0xffb266, 1.45, 28, 2, 4.6, 5.0, 3.0],     // 수원시청 사거리 가로등
      [0xffb266, 1.2, 24, 2, -5.6, 5.0, 8.6],     // 서쪽 횡단보도 가로등
      [0xffd28a, 1.25, 20, 2, -16.3, 4.6, -2.0],  // 나혜석거리 아치
      [0xffe0b0, 1.25, 20, 2, 12.6, 2.6, 6.0],   // 편의점 쇼윈도
      [0xff9a5a, 0.72, 22, 2, 16.2, 4.8, 12.5],  // 인계동 박스 골목
      [0xcddfff, 0.5, 11, 2, 6.0, 2.55, 14.4]     // 수원시청역 8·9번 출구 형광등
    ];
    for (const p of plights) { const l = new THREE.PointLight(p[0], p[1], p[2], p[3]); l.position.set(p[4], p[5], p[6]); root.add(l); }
    // v6 atmosphere: hazy dusk violet-to-navy distance fog (exponential, no post-processing cost)
    const fog = new THREE.FogExp2(0x2a2350, 0.0138);

    // ================================================================ SPAWNS / AIM SPOTS (unchanged geometry — 13 spawns, 19 aim spots)
    const spawns = [
      { x: 0, y: 0, z: -18.3 }, { x: -3.6, y: 0, z: -18.3 }, { x: 3.6, y: 0, z: -18.3 },
      { x: -16.2, y: 0, z: -18.2 }, { x: -19.6, y: 0, z: -10.0 },
      { x: 16.4, y: 0, z: -18.2 }, { x: 19.3, y: 0, z: -8.2 },
      { x: 16.0, y: 0, z: 14.6 }, { x: 18.8, y: 0, z: 12.2 },
      { x: -16.4, y: 0, z: 14.2 }, { x: -19.4, y: 0, z: 9.4 },
      { x: -13.2, y: 0, z: -13.4 }, { x: 13.2, y: 0, z: -13.6 }
    ];
    const aimSpots = [
      { x: -3.2, y: 0, z: 10.4, move: 0, axis: 'x', range: 2.0 }, { x: 3.0, y: 0, z: 6.2, move: 2.4, axis: 'x', range: 1.8 },
      { x: 0, y: 0, z: 1.8, move: 0 }, { x: -4.2, y: 0, z: -3.2, move: 0 }, { x: 4.2, y: 0, z: -11.0, move: 2.8, axis: 'x', range: 2.0 },
      { x: 0, y: 0, z: -17.2, move: 0 }, { x: 2.4, y: 0, z: -15.8, move: 0 },
      { x: -16.4, y: 0, z: 6.4, move: 0 }, { x: -13.2, y: 0, z: 2.6, move: 0 }, { x: -17.8, y: 0, z: -2.4, move: 2.2, axis: 'z', range: 1.8 },
      { x: -14.6, y: 0, z: -7.2, move: 0 }, { x: -17.2, y: 0, z: 12.2, move: 0 }, { x: -13.0, y: 0, z: -15.0, move: 0 },
      { x: 17.2, y: 0, z: 8.2, move: 0 }, { x: 18.8, y: 0, z: -2.0, move: 0 }, { x: 17.6, y: 0, z: -9.4, move: 2.2, axis: 'z', range: 1.8 },
      { x: 13.2, y: 0, z: -8.2, move: 0 }, { x: 18.2, y: 0, z: -16.2, move: 0 }, { x: 13.2, y: 0, z: -13.4, move: 0 }
    ];

    root.userData.v3 = { pointLights: plights.length, version: 3 };

    return {
      id: 'ingye', name: '수원 인계동', version: 3,
      root, fog, colliders, spawns, aimSpots,
      propsReady: Promise.all(Object.keys(propPromises).map((k) => propPromises[k])).then(() => propStats), propStats, propRoot,
      playerSpawn: { x: 0, y: 0, z: 17.4, yaw: 0 },
      bounds: { minX: -23.5, maxX: 23.5, minZ: -19.5, maxZ: 19.5 },
      titleCam: { mode: 'avenue', bob: 0.32, ty: 2.25, tz: -2.5 },
      sun, sky, clouds, hemi
    };
  }

  // game.js 는 SL.MapIngye.build(scene) 를 호출한다 → 기존 이름과 동일하게 export (+ v3 별칭)
  SL.MapIngye = { build };
  SL.MapIngyeV3 = { build };
})();
