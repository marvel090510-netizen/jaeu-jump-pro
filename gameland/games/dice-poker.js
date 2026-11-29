/* ============================================================
   🎲 네온 다이스 포커: 야추 콤보 — GameLand 모듈 (v2.2)
   • 5 다이스 · 첫 굴림 + 리롤 3회 · 12족보 야추(상단 63점 보너스 +35)
   • 60fps 캔버스 물리 굴림(회전·바운스·네온 글로우) + HOLD 자석 레일
   • VS 네온 딜러 6라운드 대전 / 솔로 하이 스코어 어택 12라운드
   • 족보 미리보기 · 추천 최고 점수 칸 · 콤보 배지 · 파티클 · 화면 흔들림
   ============================================================ */
(function () {
  'use strict';
  var GL = window.GameLand;
  if (!GL) return;
  var U = GL.U;

  var MAX_THROWS = 4;        // 첫 굴림 + 리롤 3회
  var UPPER_TARGET = 63;
  var UPPER_BONUS = 35;
  var VS_ROUNDS = 6;
  var SOLO_ROUNDS = 12;
  var STORE_KEY = 'jaeu.gameland.dice-poker.v1';
  var FONT = 'Pretendard,system-ui,-apple-system,"Segoe UI","Malgun Gothic",sans-serif';

  /* ---------------- 족보 정의 ---------------- */
  var CATS = [
    { id: 'ones', name: '에이스', short: '에이스', upper: true, face: 1 },
    { id: 'twos', name: '듀스', short: '듀스', upper: true, face: 2 },
    { id: 'threes', name: '트레이스', short: '트레이스', upper: true, face: 3 },
    { id: 'fours', name: '포', short: '포', upper: true, face: 4 },
    { id: 'fives', name: '파이브', short: '파이브', upper: true, face: 5 },
    { id: 'sixes', name: '식스', short: '식스', upper: true, face: 6 },
    { id: 'choice', name: '초이스', short: '초이스' },
    { id: 'four', name: '포카드', short: '포카드' },
    { id: 'full', name: '풀하우스', short: '풀하우스' },
    { id: 'small', name: '스몰 스트레이트', short: 'S.스트레이트' },
    { id: 'large', name: '라지 스트레이트', short: 'L.스트레이트' },
    { id: 'yahtzee', name: '네온 야추', short: '야추' }
  ];
  var CAT_MAP = {};
  CATS.forEach(function (c) { CAT_MAP[c.id] = c; });

  /* ---------------- 규칙 엔진 ---------------- */
  function counts(vals) {
    var c = [0, 0, 0, 0, 0, 0, 0], i;
    for (i = 0; i < vals.length; i++) c[vals[i]]++;
    return c;
  }
  function sumOf(vals) {
    var s = 0, i;
    for (i = 0; i < vals.length; i++) s += vals[i];
    return s;
  }
  function hasRun(c, len) {
    for (var s = 1; s + len - 1 <= 6; s++) {
      var ok = true;
      for (var k = 0; k < len; k++) if (!c[s + k]) { ok = false; break; }
      if (ok) return true;
    }
    return false;
  }
  function runInfo(c) {
    var bestS = 0, bestLen = 0;
    for (var s = 1; s <= 6; s++) {
      if (!c[s]) continue;
      var e = s;
      while (e + 1 <= 6 && c[e + 1]) e++;
      var len = e - s + 1;
      if (len > bestLen) { bestLen = len; bestS = s; }
    }
    return { start: bestS, len: bestLen };
  }
  function scoreOf(id, vals) {
    var c = counts(vals), i, cat = CAT_MAP[id];
    var total = sumOf(vals);
    if (!cat) return 0;
    if (cat.upper) return c[cat.face] * cat.face;
    switch (id) {
      case 'choice':
        return total;
      case 'four':
        for (i = 1; i <= 6; i++) if (c[i] >= 4) return total;
        return 0;
      case 'full':
        var has3 = false, has2 = false, has5 = false;
        for (i = 1; i <= 6; i++) {
          if (c[i] === 5) has5 = true;
          else if (c[i] === 3) has3 = true;
          else if (c[i] === 2) has2 = true;
        }
        if (has5) return 25;                 // 편의 규칙: 야추도 풀하우스로 인정
        return (has3 && has2) ? 25 : 0;
      case 'small':
        return hasRun(c, 4) ? 30 : 0;
      case 'large':
        return hasRun(c, 5) ? 40 : 0;
      case 'yahtzee':
        for (i = 1; i <= 6; i++) if (c[i] === 5) return 50;
        return 0;
    }
    return 0;
  }
  function upperSum(scores) {
    var s = 0;
    for (var i = 0; i < 6; i++) {
      var v = scores[CATS[i].id];
      if (typeof v === 'number') s += v;
    }
    return s;
  }
  function grandTotal(scores) {
    var s = 0;
    for (var i = 0; i < CATS.length; i++) {
      var v = scores[CATS[i].id];
      if (typeof v === 'number') s += v;
    }
    if (upperSum(scores) >= UPPER_TARGET) s += UPPER_BONUS;
    return s;
  }
  function bestPick(vals, my, cats) {
    var best = null;
    for (var i = 0; i < cats.length; i++) {
      var id = cats[i].id;
      if (my[id] != null) continue;
      var v = scoreOf(id, vals);
      if (!best || v > best.v) best = { id: id, v: v };
    }
    if (best && best.v <= 0) return null;
    return best;
  }
  function tierOf(id, v) {
    if (id === 'yahtzee' && v >= 50) return 4;
    if (id === 'large' && v >= 40) return 3;
    if (id === 'four' || id === 'small' || id === 'full') return v >= 25 ? 2 : 0;
    return 0;
  }

  /* ---------------- 딜러 AI ---------------- */
  function potency(id, vals) {
    var c = counts(vals), i, maxc = 0, face = 0;
    for (i = 1; i <= 6; i++) if (c[i] > maxc) { maxc = c[i]; face = i; }
    var cat = CAT_MAP[id];
    if (!cat) return 0;
    if (cat.upper) return c[cat.face] * cat.face + (5 - c[cat.face]) * cat.face * 0.34;
    var ri = runInfo(c);
    switch (id) {
      case 'choice': return sumOf(vals);
      case 'four': return maxc >= 4 ? 27 : (maxc === 3 ? 17 : maxc * 3.4);
      case 'full': return maxc >= 3 ? 23 : (maxc === 2 ? 13 : 6);
      case 'small': return hasRun(c, 4) ? 30 : (ri.len >= 3 ? 19 : 8);
      case 'large': return hasRun(c, 5) ? 40 : (ri.len >= 4 ? 25 : 8);
      case 'yahtzee': return maxc === 5 ? 50 : (maxc === 4 ? 33 : (maxc === 3 ? 18 : 6));
    }
    return 0;
  }
  function aiTarget(vals, remaining, useReal) {
    var best = remaining[0], bestV = -1;
    for (var i = 0; i < remaining.length; i++) {
      var id = remaining[i];
      var v = useReal ? scoreOf(id, vals) : potency(id, vals);
      v += Math.random() * 0.6;
      if (v > bestV) { bestV = v; best = id; }
    }
    return best;
  }
  function aiHolds(vals, id) {
    var c = counts(vals), i, maxc = 0, face = 0;
    for (i = 1; i <= 6; i++) if (c[i] > maxc) { maxc = c[i]; face = i; }
    var keep = [false, false, false, false, false];
    var cat = CAT_MAP[id];
    if (!cat) return keep;
    if (cat.upper) {
      if (c[cat.face] > 0) for (i = 0; i < vals.length; i++) keep[i] = vals[i] === cat.face;
      return keep;
    }
    switch (id) {
      case 'choice':
        var hi = 0;
        for (i = 0; i < vals.length; i++) hi = Math.max(hi, vals[i]);
        if (hi >= 5) { for (i = 0; i < vals.length; i++) keep[i] = vals[i] >= 5; }
        else if (hi === 4) { for (i = 0; i < vals.length; i++) keep[i] = vals[i] >= 4; }
        return keep;
      case 'four':
      case 'yahtzee':
        for (i = 0; i < vals.length; i++) keep[i] = vals[i] === face;
        return keep;
      case 'full':
        var f1 = 0, f2 = 0, c1 = 0, c2 = 0;
        for (i = 1; i <= 6; i++) {
          if (c[i] > c1) { c2 = c1; f2 = f1; c1 = c[i]; f1 = i; }
          else if (c[i] > c2) { c2 = c[i]; f2 = i; }
        }
        if (c1 >= 2 && c2 >= 2) {
          for (i = 0; i < vals.length; i++) keep[i] = (vals[i] === f1 || vals[i] === f2);
          return keep;
        }
        for (i = 0; i < vals.length; i++) keep[i] = vals[i] === f1;
        return keep;
      case 'small':
      case 'large':
        var ri = runInfo(c);
        if (ri.len < 2) {
          for (i = 0; i < vals.length; i++) keep[i] = vals[i] === face;
          return keep;
        }
        for (i = 0; i < vals.length; i++) {
          keep[i] = vals[i] >= ri.start && vals[i] < ri.start + ri.len;
        }
        return keep;
    }
    return keep;
  }

  /* ---------------- 사운드 (로컬 합성 · 포털 음소거 연동) ---------------- */
  function createSynth() {
    var ctx = null, master = null, noiseBuf = null;
    function ensure() {
      if (window.GameLand && window.GameLand.state && window.GameLand.state.sound === false) return null;
      if (!ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.5;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { var p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
      }
      return ctx;
    }
    function noiseBufOf(c) {
      if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
      var len = Math.floor(c.sampleRate * 0.4);
      var b = c.createBuffer(1, len, c.sampleRate);
      var d = b.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      noiseBuf = b;
      return b;
    }
    function tone(o) {
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq || 440, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(30, o.to), t0 + (o.dur || 0.12));
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.16 : o.gain, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.12));
      osc.connect(g); g.connect(master);
      osc.start(t0); osc.stop(t0 + (o.dur || 0.12) + 0.03);
    }
    function nz(o) {
      var c = ensure(); if (!c) return;
      var t0 = c.currentTime + (o.delay || 0);
      var src = c.createBufferSource();
      src.buffer = noiseBufOf(c);
      var f = c.createBiquadFilter();
      f.type = o.filter || 'bandpass';
      f.frequency.setValueAtTime(o.freq || 1400, t0);
      if (o.to) f.frequency.exponentialRampToValueAtTime(Math.max(80, o.to), t0 + (o.dur || 0.1));
      f.Q.value = o.q == null ? 1.1 : o.q;
      var g = c.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.gain == null ? 0.14 : o.gain, t0 + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (o.dur || 0.1));
      src.connect(f); f.connect(g); g.connect(master);
      src.start(t0); src.stop(t0 + (o.dur || 0.1) + 0.02);
    }
    return {
      toss: function () {
        nz({ freq: 900, to: 2600, dur: 0.16, gain: 0.055, q: 1.5 });
        tone({ freq: 190, to: 320, dur: 0.1, type: 'triangle', gain: 0.05 });
      },
      clack: function (k) {
        var f = 1500 + (k || 0) * 160;
        nz({ freq: f, to: f * 0.45, dur: 0.055, gain: 0.075, q: 2.2 });
        tone({ freq: 320 + (k || 0) * 30, to: 190, dur: 0.05, type: 'square', gain: 0.035 });
      },
      lock: function (on) {
        if (on) {
          tone({ freq: 720, to: 1180, dur: 0.075, type: 'triangle', gain: 0.09 });
          nz({ freq: 2600, to: 1500, dur: 0.05, gain: 0.04, q: 2 });
        } else {
          tone({ freq: 760, to: 480, dur: 0.07, type: 'triangle', gain: 0.07 });
        }
      },
      chord: function (tier) {
        var roots = ['#', '#', 523, 587, 659];
        var root = tier >= 4 ? 784 : (tier >= 3 ? 659 : 523);
        var steps = tier >= 3 ? [0, 4, 7, 12, 16] : (tier >= 2 ? [0, 4, 7, 12] : [0, 4, 7]);
        for (var i = 0; i < steps.length; i++) {
          tone({ freq: root * Math.pow(2, steps[i] / 12), dur: 0.3, type: 'triangle', gain: 0.1, delay: i * 0.055 });
        }
      },
      fanfare: function () {
        var seq = [523, 659, 784, 1046, 1318, 1568];
        for (var i = 0; i < seq.length; i++) {
          tone({ freq: seq[i], dur: 0.42, type: 'sine', gain: 0.12, delay: i * 0.075 });
          tone({ freq: seq[i] * 2, dur: 0.22, type: 'triangle', gain: 0.05, delay: i * 0.075 });
        }
        nz({ freq: 3200, to: 900, dur: 0.6, gain: 0.06, q: 0.8, delay: 0.1 });
      },
      thud: function () {
        nz({ freq: 380, to: 110, dur: 0.16, gain: 0.08, filter: 'lowpass', q: 1 });
        tone({ freq: 150, to: 90, dur: 0.14, type: 'sine', gain: 0.07 });
      }
    };
  }

  /* ---------------- 캔버스 헬퍼 ---------------- */
  function rr(ctx, x, y, w, h, r) {
    var rr2 = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr2, y);
    ctx.lineTo(x + w - rr2, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr2);
    ctx.lineTo(x + w, y + h - rr2);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr2, y + h);
    ctx.lineTo(x + rr2, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr2);
    ctx.lineTo(x, y + rr2);
    ctx.quadraticCurveTo(x, y, x + rr2, y);
    ctx.closePath();
  }
  function glowText(ctx, txt, x, y, size, color, o) {
    o = o || {};
    ctx.save();
    ctx.font = '800 ' + size + 'px ' + FONT;
    ctx.textAlign = o.align || 'center';
    ctx.textBaseline = o.baseline || 'middle';
    ctx.shadowColor = o.glow || color;
    ctx.shadowBlur = o.blur == null ? size * 0.55 : o.blur;
    ctx.fillStyle = color;
    ctx.globalAlpha = o.alpha == null ? 1 : o.alpha;
    ctx.fillText(txt, x, y);
    ctx.restore();
  }
  var PIPS = [
    [],
    [[0, 0]],
    [[-1, -1], [1, 1]],
    [[-1, -1], [0, 0], [1, 1]],
    [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    [[-1, -1], [1, -1], [0, -1], [-1, 1], [1, 1], [0, 1]]
  ];
  var SKINS = {
    me: { b0: '#f4fdff', b1: '#cbe9f8', b2: '#8fbcd2', edge: 'rgba(120,240,255,.95)', pip: '#0b2438', glow: 'rgba(62,231,255,.55)' },
    gold: { b0: '#fffaea', b1: '#ffe3a6', b2: '#e0ac54', edge: 'rgba(255,214,120,1)', pip: '#3b2405', glow: 'rgba(255,209,102,.7)' },
    dealer: { b0: '#fff0f9', b1: '#ffc8e4', b2: '#d98ab6', edge: 'rgba(255,140,203,.95)', pip: '#3a0a24', glow: 'rgba(255,122,196,.55)' }
  };
  function drawDie(ctx, x, y, size, face, rot, skin, pop, alpha) {
    var s = size * (1 + (pop || 0) * 0.13);
    var sk = SKINS[skin] || SKINS.me;
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.translate(x, y);
    ctx.rotate(rot || 0);
    ctx.shadowColor = sk.glow;
    ctx.shadowBlur = s * 0.42;
    var g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
    g.addColorStop(0, sk.b0);
    g.addColorStop(0.52, sk.b1);
    g.addColorStop(1, sk.b2);
    rr(ctx, -s / 2, -s / 2, s, s, s * 0.2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.lineWidth = Math.max(1, s * 0.05);
    ctx.strokeStyle = sk.edge;
    ctx.stroke();
    // 상단 하이라이트
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, -s * 0.3);
    ctx.quadraticCurveTo(0, -s * 0.44, s * 0.34, -s * 0.3);
    ctx.strokeStyle = 'rgba(255,255,255,.55)';
    ctx.lineWidth = Math.max(0.8, s * 0.035);
    ctx.stroke();
    // 눈
    var list = PIPS[Math.max(1, Math.min(6, face | 0))] || PIPS[1];
    var off = s * 0.265, rad = s * 0.088;
    ctx.fillStyle = sk.pip;
    for (var i = 0; i < list.length; i++) {
      ctx.beginPath();
      ctx.arc(list[i][0] * off, list[i][1] * off, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  /* ---------------- 허브 프리뷰 ---------------- */
  function preview(ctx, w, h, t) {
    var g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#0a1230');
    g.addColorStop(1, '#04060e');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    // 그리드
    ctx.save();
    ctx.strokeStyle = 'rgba(62,231,255,.06)';
    ctx.lineWidth = 1;
    for (var gx = 0; gx < w; gx += 22) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke();
    }
    for (var gy = 0; gy < h; gy += 22) {
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
    }
    ctx.restore();
    // 후광
    var rg = ctx.createRadialGradient(w * 0.5, h * 0.52, 2, w * 0.5, h * 0.52, Math.max(w, h) * 0.62);
    rg.addColorStop(0, 'rgba(62,231,255,.16)');
    rg.addColorStop(1, 'rgba(62,231,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);

    var d = Math.min(w * 0.132, h * 0.235);
    var gap = d * 1.2;
    var startX = w * 0.5 - gap * 2;
    var baseY = h * 0.44;
    var faces = [5, 2, 6, 3, 4];
    var bob = Math.sin(t / 520) * d * 0.06;
    for (var i = 0; i < 5; i++) {
      var gold = i === 2;
      var ph = t / 460 + i * 0.9;
      drawDie(ctx, startX + i * gap, baseY + Math.sin(ph) * d * 0.12 + bob,
        d * (gold ? 1.12 : 1), faces[i], Math.sin(ph * 0.7) * 0.16,
        gold ? 'gold' : 'me', 0, 1);
    }
    // 미니 스코어 칸
    var cw = w / 7.2, chh = Math.max(5, h * 0.055);
    var cy = h * 0.72;
    for (var k = 0; k < 6; k++) {
      var on = k === 2;
      rr(ctx, w * 0.06 + k * cw, cy, cw - 4, chh, chh * 0.4);
      ctx.fillStyle = on ? 'rgba(255,209,102,.32)' : 'rgba(62,231,255,.09)';
      ctx.fill();
      ctx.strokeStyle = on ? 'rgba(255,209,102,.7)' : 'rgba(62,231,255,.18)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    // 타이틀
    glowText(ctx, 'YAHTZEE', w * 0.5, h * 0.9, Math.max(9, h * 0.13), 'rgba(140,245,255,.92)', { blur: 14 });
    // 반짝임
    for (var s = 0; s < 3; s++) {
      var p = ((t / 1400) + s * 0.33) % 1;
      var sx = w * (0.18 + 0.32 * s) + Math.sin(t / 900 + s) * 8;
      var sy = h * 0.2 + p * h * 0.55;
      ctx.globalAlpha = Math.max(0, Math.sin(p * Math.PI)) * 0.7;
      ctx.fillStyle = '#9df3ff';
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(1, d * 0.05), 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  /* ---------------- 게임 ---------------- */
  function create(root, api) {
    api = api || {};
    var SND = createSynth();
    var portal = function (name, arg) {
      try {
        var s = api.sfx;
        if (s && typeof s[name] === 'function') s[name](arg);
      } catch (e) { }
    };
    var FX = api.fx || {};
    var PFX = new FX.Particles(260);
    var SHA = new FX.Shaker();

    /* ---------- 저장 ---------- */
    var store = { solo: 0, vsWins: 0, vsLosses: 0, yahtzees: 0, games: 0 };
    try {
      var raw = localStorage.getItem(STORE_KEY);
      if (raw) {
        var o = JSON.parse(raw);
        if (o && typeof o === 'object') {
          store.solo = o.solo || 0;
          store.vsWins = o.vsWins || 0;
          store.vsLosses = o.vsLosses || 0;
          store.yahtzees = o.yahtzees || 0;
          store.games = o.games || 0;
        }
      }
    } catch (e) { }
    function saveStore() {
      try { localStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch (e) { }
    }

    /* ---------- 스타일 ---------- */
    var CSS = [
      '#dpWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;max-height:900px;align-self:center;display:flex;flex-direction:column;gap:5px;padding:6px 8px calc(6px + env(safe-area-inset-bottom,0px));background:radial-gradient(120% 70% at 50% -12%,#0e1a3c 0%,#070b1a 54%,#04060e 100%);overflow:hidden;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:' + FONT + ';color:#e8f6ff}',
      '#dpWrap *{box-sizing:border-box}',
      '#dpWrap .dp-hud{display:flex;align-items:center;gap:6px;flex:0 0 auto;font:800 10.5px/1 ' + FONT + ';white-space:nowrap}',
      '#dpWrap .dp-tag{padding:2px 7px;border-radius:999px;background:rgba(62,231,255,.14);border:1px solid rgba(62,231,255,.34);color:#9df0ff;letter-spacing:.02em}',
      '#dpWrap .dp-tag.is-vs{background:rgba(255,122,196,.15);border-color:rgba(255,122,196,.42);color:#ffb3dd}',
      '#dpWrap .dp-round{color:#8fa6c8;font-variant-numeric:tabular-nums}',
      '#dpWrap .dp-sp{flex:1 1 auto}',
      '#dpWrap .dp-me{color:#7de9fb}',
      '#dpWrap .dp-me b{font-size:13px;color:#eafcff;font-variant-numeric:tabular-nums}',
      '#dpWrap .dp-foe{color:#ffa8d6}',
      '#dpWrap .dp-foe b{font-size:13px;color:#ffe6f4;font-variant-numeric:tabular-nums}',
      '#dpWrap .dp-vs{color:#5b6b88;font-size:9px;letter-spacing:.14em}',
      '#dpWrap .dp-board{position:relative;flex:1 1 auto;min-height:0;display:flex;overflow:hidden;border-radius:16px}',
      '#dpWrap canvas{display:block;touch-action:manipulation}',
      '#dpWrap .dp-banner{position:absolute;left:50%;top:8px;transform:translateX(-50%) translateY(-6px) scale(.96);padding:5px 13px;border-radius:999px;font:800 12px/1.2 ' + FONT + ';background:rgba(8,16,32,.94);border:1px solid rgba(62,231,255,.55);color:#dffaff;box-shadow:0 0 22px rgba(62,231,255,.32);pointer-events:none;opacity:0;white-space:nowrap;transition:opacity .18s ease,transform .18s cubic-bezier(.2,1.4,.4,1);z-index:6;max-width:96%;overflow:hidden;text-overflow:ellipsis}',
      '#dpWrap .dp-banner.is-on{opacity:1;transform:translateX(-50%) translateY(0) scale(1)}',
      '#dpWrap .dp-banner.is-gold{border-color:rgba(255,209,102,.8);color:#ffeab5;box-shadow:0 0 26px rgba(255,209,102,.45)}',
      '#dpWrap .dp-banner.is-foe{border-color:rgba(255,122,196,.7);color:#ffd9ef;box-shadow:0 0 22px rgba(255,122,196,.35)}',
      '#dpWrap .dp-status{flex:0 0 auto;font:700 10.5px/1.3 ' + FONT + ';color:#7f93b4;text-align:center;min-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '#dpWrap .dp-ctrl{display:flex;gap:6px;flex:0 0 auto}',
      '#dpWrap .dp-btn{flex:1 1 0;min-width:0;min-height:50px;padding:4px 6px;border-radius:14px;border:1.5px solid rgba(62,231,255,.4);background:linear-gradient(180deg,#132a4a,#0a1628);color:#eaf9ff;font:800 14px/1.1 ' + FONT + ';cursor:pointer;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;box-shadow:0 0 14px rgba(62,231,255,.12),inset 0 0 12px rgba(62,231,255,.06);transition:transform .07s ease,filter .15s ease,box-shadow .15s ease}',
      '#dpWrap .dp-btn small{font:700 9px/1 ' + FONT + ';letter-spacing:.6px;opacity:.55}',
      '#dpWrap .dp-btn:active{transform:scale(.96)}',
      '#dpWrap .dp-btn[disabled]{opacity:.36;filter:grayscale(.45)}',
      '#dpWrap .dp-btn.is-roll{border-color:rgba(62,231,255,.8);background:linear-gradient(180deg,#1d4d74,#0d2540);box-shadow:0 0 18px rgba(62,231,255,.3)}',
      '#dpWrap .dp-btn.is-roll.is-hot{animation:dpHot 1.1s ease-in-out infinite}',
      '@keyframes dpHot{0%,100%{box-shadow:0 0 14px rgba(62,231,255,.28)}50%{box-shadow:0 0 26px rgba(62,231,255,.6)}}',
      '#dpWrap .dp-btn.is-conf{border-color:rgba(255,209,102,.45)}',
      '#dpWrap .dp-btn.is-conf.is-arm{border-color:#ffd166;background:linear-gradient(180deg,#ffe9a8,#ffc542);color:#1a0d02;box-shadow:0 0 24px rgba(255,209,102,.55)}',
      '#dpWrap .dp-btn.is-conf.is-arm small{opacity:.45}',
      '#dpWrap .dp-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;flex:0 0 auto}',
      '#dpWrap .dp-cell{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;height:44px;padding:0 3px;border-radius:10px;border:1px solid rgba(120,180,255,.16);background:linear-gradient(180deg,rgba(22,34,62,.72),rgba(9,14,28,.84));color:#a9c0da;font:700 9.5px/1.05 ' + FONT + ';cursor:pointer;overflow:hidden;transition:border-color .15s,box-shadow .15s,transform .08s,background .15s}',
      '#dpWrap .dp-cell:active{transform:scale(.97)}',
      '#dpWrap .dp-cell .n{font-size:9px;letter-spacing:-.03em;opacity:.86;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}',
      '#dpWrap .dp-cell .v{display:flex;align-items:baseline;gap:4px;font-variant-numeric:tabular-nums}',
      '#dpWrap .dp-cell .m{font:800 12.5px/1 ' + FONT + ';color:#4fd7ee}',
      '#dpWrap .dp-cell .f{font:700 9.5px/1 ' + FONT + ';color:#ff8ccb;opacity:.92}',
      '#dpWrap .dp-cell.is-prev .m{opacity:.6}',
      '#dpWrap .dp-cell.is-filled{border-color:rgba(62,231,255,.48);background:linear-gradient(180deg,rgba(20,58,86,.85),rgba(8,22,38,.92));color:#dff5ff}',
      '#dpWrap .dp-cell.is-filled .m{color:#8df3ff}',
      '#dpWrap .dp-cell.is-best{border-color:rgba(255,209,102,.72);animation:dpBest 1.7s ease-in-out infinite}',
      '@keyframes dpBest{0%,100%{box-shadow:0 0 0 1px rgba(255,209,102,.26),0 0 10px rgba(255,209,102,.16)}50%{box-shadow:0 0 0 1px rgba(255,209,102,.55),0 0 20px rgba(255,209,102,.42)}}',
      '#dpWrap .dp-cell.is-arm{border-color:#ffd166;background:linear-gradient(180deg,rgba(72,54,12,.92),rgba(28,20,6,.94));box-shadow:0 0 0 2px rgba(255,209,102,.5),0 0 20px rgba(255,209,102,.42)}',
      '#dpWrap .dp-cell.is-arm .m{color:#ffe08a}',
      '#dpWrap .dp-strip{grid-column:1/-1;display:flex;align-items:center;justify-content:space-between;gap:6px;height:22px;padding:0 8px;border-radius:8px;background:rgba(255,255,255,.035);border:1px solid rgba(120,180,255,.12);font:800 9.5px/1 ' + FONT + ';color:#93a8c6;white-space:nowrap;overflow:hidden}',
      '#dpWrap .dp-strip b{color:#ffd166;font-variant-numeric:tabular-nums}',
      '#dpWrap .dp-strip.is-on{border-color:rgba(255,209,102,.45);color:#ffe6a8}',
      '#dpWrap .dp-start{position:absolute;inset:0;z-index:12;display:flex;align-items:center;justify-content:center;padding:12px;background:radial-gradient(600px 420px at 50% 38%,rgba(10,18,36,.82),rgba(4,6,14,.94));backdrop-filter:blur(5px);border-radius:16px;animation:dpFade .22s ease both}',
      '@keyframes dpFade{from{opacity:0}to{opacity:1}}',
      '#dpWrap .dp-start[hidden]{display:none}',
      '#dpWrap .dp-start-card{width:min(392px,100%);max-height:100%;overflow-y:auto;border-radius:20px;padding:16px 14px;text-align:center;background:linear-gradient(180deg,rgba(26,38,68,.97),rgba(10,16,32,.99));border:1px solid rgba(120,180,255,.26);box-shadow:0 30px 70px -30px #000,inset 0 1px 0 rgba(255,255,255,.08)}',
      '#dpWrap .dp-start-emoji{font-size:34px;line-height:1;display:block;filter:drop-shadow(0 0 18px rgba(62,231,255,.55))}',
      '#dpWrap .dp-start-card h3{margin:6px 0 2px;font:800 19px/1.2 ' + FONT + ';letter-spacing:-.03em}',
      '#dpWrap .dp-start-sub{margin:0 0 12px;font:700 10.5px/1.5 ' + FONT + ';color:#8fa6c8}',
      '#dpWrap .dp-mode-btn{display:block;width:100%;margin:0 0 7px;padding:9px 10px;border-radius:14px;border:1.5px solid rgba(62,231,255,.42);background:linear-gradient(180deg,#152a48,#0a1628);color:#eaf9ff;font-family:' + FONT + ';cursor:pointer;text-align:left;transition:transform .07s,box-shadow .15s}',
      '#dpWrap .dp-mode-btn:active{transform:scale(.975)}',
      '#dpWrap .dp-mode-btn b{display:block;font:800 14px/1.2 ' + FONT + '}',
      '#dpWrap .dp-mode-btn small{display:block;margin-top:2px;font:700 10px/1.3 ' + FONT + ';color:#8fa6c8}',
      '#dpWrap .dp-mode-btn.is-vs{border-color:rgba(255,122,196,.6);background:linear-gradient(180deg,#3a1230,#1a0a18);box-shadow:0 0 18px rgba(255,122,196,.2)}',
      '#dpWrap .dp-mode-btn.is-vs small{color:#ffa8d6}',
      '#dpWrap .dp-start-best{margin:9px 0 3px;font:800 10.5px/1.4 ' + FONT + ';color:#ffd166}',
      '#dpWrap .dp-start-keys{margin:0;font:700 9.5px/1.5 ' + FONT + ';color:#6d7f9c}',
      '#dpWrap .dp-result{padding:14px}',
      '#dpWrap .dp-result .gm-overlay-card{padding:18px 16px}',
      '#dpWrap .dp-result-note{margin:0 0 12px;font:800 11px/1.5 ' + FONT + ';color:#ffd166}',
      '@media (min-width:600px){#dpWrap .dp-cards{grid-template-columns:repeat(6,minmax(0,1fr))}#dpWrap .dp-cell{height:46px}#dpWrap .dp-cell .n{font-size:10px}#dpWrap .dp-cell .m{font-size:14px}#dpWrap .dp-cell .f{font-size:10.5px}}',
      '@media (max-height:720px){#dpWrap .dp-cell{height:38px}#dpWrap .dp-btn{min-height:46px}#dpWrap .dp-strip{height:20px}}',
      '@media (max-height:620px){#dpWrap .dp-status{display:none}#dpWrap .dp-cell{height:31px}}'
    ].join('\n');

    /* ---------- DOM ---------- */
    var wrap = document.createElement('div');
    wrap.id = 'dpWrap';
    var styleEl = document.createElement('style');
    styleEl.textContent = CSS;
    wrap.appendChild(styleEl);

    var hud = document.createElement('div');
    hud.className = 'dp-hud';
    hud.innerHTML =
      '<span class="dp-tag" id="dpModeTag">SOLO</span>' +
      '<span class="dp-round" id="dpRound">R1/12</span>' +
      '<span class="dp-sp"></span>' +
      '<span class="dp-me">나 <b id="dpMeVal">0</b></span>' +
      '<span class="dp-vs" id="dpVs">VS</span>' +
      '<span class="dp-foe" id="dpFoeBox">딜러 <b id="dpFoeVal">0</b></span>';
    wrap.appendChild(hud);

    var board = document.createElement('div');
    board.className = 'dp-board';
    var canvas = document.createElement('canvas');
    board.appendChild(canvas);
    var banner = document.createElement('div');
    banner.className = 'dp-banner';
    board.appendChild(banner);
    wrap.appendChild(board);

    var statusEl = document.createElement('div');
    statusEl.className = 'dp-status';
    statusEl.textContent = '굴리기 → 주사위 탭 HOLD → 족보 칸 확정';
    wrap.appendChild(statusEl);

    var ctrl = document.createElement('div');
    ctrl.className = 'dp-ctrl';
    ctrl.innerHTML =
      '<button type="button" class="dp-btn is-roll" id="dpRoll"><span id="dpRollLabel">🎲 굴리기</span><small>SPACE</small></button>' +
      '<button type="button" class="dp-btn is-conf" id="dpConf" disabled><span id="dpConfLabel">족보 확정</span><small>ENTER</small></button>';
    wrap.appendChild(ctrl);

    var cardsEl = document.createElement('div');
    cardsEl.className = 'dp-cards';
    wrap.appendChild(cardsEl);

    var startEl = document.createElement('div');
    startEl.className = 'dp-start';
    startEl.innerHTML =
      '<div class="dp-start-card">' +
      '  <span class="dp-start-emoji">🎲</span>' +
      '  <h3>네온 다이스 포커</h3>' +
      '  <p class="dp-start-sub">주사위 5개 · 리롤 3회 · 12족보 야추<br>상단 63점을 넘기면 <b style="color:#ffd166">+35 보너스</b></p>' +
      '  <button type="button" class="dp-mode-btn is-vs" data-mode="vs"><b>⚔ VS 네온 딜러</b><small>6라운드 · 딜러와 점수 대결</small></button>' +
      '  <button type="button" class="dp-mode-btn is-solo" data-mode="solo"><b>🎯 솔로 하이 스코어</b><small>12라운드 · 12족보를 전부 채워요</small></button>' +
      '  <p class="dp-start-best" id="dpStartBest">최고 기록 · 없음</p>' +
      '  <p class="dp-start-keys">Space 굴리기 · 1~5 홀드 · Enter 확정</p>' +
      '</div>';
    wrap.appendChild(startEl);

    root.appendChild(wrap);

    var ctx = canvas.getContext('2d');
    var el = {
      modeTag: hud.querySelector('#dpModeTag'),
      round: hud.querySelector('#dpRound'),
      meVal: hud.querySelector('#dpMeVal'),
      vs: hud.querySelector('#dpVs'),
      foeBox: hud.querySelector('#dpFoeBox'),
      foeVal: hud.querySelector('#dpFoeVal'),
      banner: banner,
      status: statusEl,
      roll: ctrl.querySelector('#dpRoll'),
      rollLabel: ctrl.querySelector('#dpRollLabel'),
      conf: ctrl.querySelector('#dpConf'),
      confLabel: ctrl.querySelector('#dpConfLabel'),
      cards: cardsEl,
      start: startEl,
      startBest: startEl.querySelector('#dpStartBest')
    };
    el.rollLbl = el.roll.querySelector('small');
    el.confLbl = el.conf.querySelector('small');

    /* ---------- 상태 ---------- */
    var S = {
      mode: 'solo',
      phase: 'idle',        // idle | rolled | dealer | over
      turn: 'me',           // me | dealer
      round: 1,
      maxRound: SOLO_ROUNDS,
      throws: 0,
      my: {},
      foe: {},
      combo: 0,
      maxCombo: 0,
      chips: 0,
      yahtzees: 0,
      arm: null,
      busy: false,
      over: false,
      score: 0,
      foeScore: 0,
      best: 0,
      newBest: false,
      coins: 0,
      dealerThrows: 0,
      time: 0
    };
    var model = {};

    /* ---------- 트레이 ---------- */
    function makeTray(id, simple) {
      var t = {
        id: id, simple: !!simple,
        x: 0, y: 0, w: 0, h: 0, d: 40, g: 2000,
        railH: 0, railY: 0, playTop: 0, playBottom: 0, playH: 0,
        slotX: [0, 0, 0, 0, 0], railXRaw: [0, 0, 0, 0, 0], slotY: 0,
        glow: 0, dice: []
      };
      for (var i = 0; i < 5; i++) {
        t.dice.push({
          v: 1 + ((i * 3) % 6), face: 1 + ((i * 3) % 6), hold: false,
          x: 0, y: 0, rot: 0, vx: 0, vy: 0, vrot: 0,
          fly: false, ft: 0, flick: 0, pop: 0
        });
      }
      return t;
    }
    var player = makeTray('me', false);
    var dealer = makeTray('dealer', true);

    /* ---------- 레이아웃 ---------- */
    var cssW = 0, cssH = 0, dprNow = 1;

    function geomTray(t, isDealer) {
      var inset = Math.max(7, t.w * 0.017);
      t.inset = inset;
      var innerW = t.w - inset * 2;
      var gap = Math.max(4, innerW * 0.018);
      var maxByW = (innerW - gap * 4) / 5;
      t.playTop = t.y + inset;
      t.playBottom = t.y + t.h - inset;
      if (isDealer) {
        var labelH = Math.max(9, Math.min(13, t.h * 0.26));
        var avail = Math.max(12, t.h - labelH - 4);
        t.labelH = labelH;
        t.d = Math.max(11, Math.min(maxByW, avail * 0.94, 46));
        t.slotY = t.y + labelH + avail * 0.52;
        t.railY = t.slotY;
        t.railH = t.d;
        t.playTop = t.y + labelH;
        t.playH = Math.max(t.d, t.playBottom - t.playTop);
        var sp = Math.min(innerW / 5, t.d * 1.62);
        for (var k = 0; k < 5; k++) {
          t.slotX[k] = t.x + t.w * 0.5 + (k - 2) * sp;
          t.railXRaw[k] = t.slotX[k];
        }
      } else {
        t.labelH = 0;
        var d = Math.min(maxByW, t.h * 0.42, 104);
        t.d = Math.max(16, d);
        t.railH = t.d * 0.98;
        var top0 = t.y + inset + t.d * 0.5;
        var bottomEdge = t.y + t.h - inset - t.d * 0.5;
        t.slotY = Math.min(bottomEdge, Math.max(top0 + t.d * 1.1, t.y + t.h * 0.50));
        t.railY = Math.max(top0, t.slotY - t.d * 1.14);
        t.playH = Math.max(t.d, t.playBottom - t.playTop);
        var step = innerW / 5;
        for (var i = 0; i < 5; i++) {
          t.slotX[i] = t.x + inset + step * (i + 0.5);
          t.railXRaw[i] = t.slotX[i];
        }
      }
      t.g = t.d * 42;
    }

    function layout(instant) {
      var bw = board.clientWidth, bh = board.clientHeight;
      if (bw < 8 || bh < 8) return;
      var dpr = Math.min(2, window.devicePixelRatio || 1);
      if (cssW === bw && cssH === bh && dprNow === dpr && !instant) return;
      cssW = bw; cssH = bh; dprNow = dpr;
      canvas.width = Math.round(bw * dpr);
      canvas.height = Math.round(bh * dpr);
      canvas.style.width = bw + 'px';
      canvas.style.height = bh + 'px';
      var pad = 4;
      var dealerH = S.mode === 'vs' ? Math.max(40, Math.min(cssH * 0.19, 60)) : 0;
      el.banner.style.top = (dealerH + 8) + 'px';
      dealer.x = pad; dealer.y = pad; dealer.w = cssW - pad * 2; dealer.h = Math.max(24, dealerH - 5);
      player.x = pad; player.y = pad + dealerH; player.w = cssW - pad * 2;
      player.h = Math.max(40, cssH - player.y - pad);
      geomTray(player, false);
      geomTray(dealer, true);
      if (instant) {
        for (var i = 0; i < 5; i++) {
          seat(player.dice[i], player, i);
          seat(dealer.dice[i], dealer, i, true);
        }
      }
    }

    function seat(d, t, i, simple) {
      d.x = t.slotX[i];
      d.y = (t.simple || simple) ? t.slotY : (d.hold ? t.railY : t.slotY);
      d.rot = 0;
      d.fly = false;
      d.face = d.v;
      d.pop = 0;
    }

    /* ---------- 사운드 헬퍼 ---------- */
    var lastClack = 0;
    function clack(strength) {
      var n = U.now();
      if (n - lastClack < 42) return;
      lastClack = n;
      SND.clack(Math.min(4, Math.floor(strength || 0)));
    }

    /* ---------- 주사위 물리 ---------- */
    function rollTray(t, forceAll) {
      for (var i = 0; i < t.dice.length; i++) {
        var d = t.dice[i];
        if (d.hold && !forceAll) continue;
        d.v = 1 + Math.floor(Math.random() * 6);
        d.face = d.v;
        d.fly = true;
        d.ft = 0;
        d.pop = 0;
        d.x = t.slotX[i] + (Math.random() * 2 - 1) * t.d * 0.32;
        d.y = t.playTop + t.d * 0.25 + Math.random() * t.d * 0.3;
        d.vx = (Math.random() * 2 - 1) * t.d * 4.6;
        d.vy = t.d * 3.4 + Math.random() * t.d * 3;
        d.vrot = (Math.random() * 2 - 1) * 14;
        d.rot = Math.random() * Math.PI;
        d.flick = 0.04 + Math.random() * 0.04;
      }
      SND.toss();
    }

    function updateTray(t, dt) {
      var n = t.dice.length;
      for (var i = 0; i < n; i++) {
        var d = t.dice[i];
        if (d.pop > 0) d.pop = Math.max(0, d.pop - dt * 3.6);
        if (d.fly) {
          d.ft += dt;
          d.vy += t.g * dt;
          d.x += d.vx * dt;
          d.y += d.vy * dt;
          d.rot += d.vrot * dt;
          d.flick -= dt;
          if (d.flick <= 0) {
            d.face = 1 + Math.floor(Math.random() * 6);
            d.flick = 0.055;
          }
          var half = t.d * 0.5;
          var edge = t.d * 0.7;                       // 회전한 주사위 대각선까지 트레이 안에
          var left = t.x + edge + 4, right = t.x + t.w - edge - 4;
          var floorY = t.y + t.h - edge - 4;
          var ceilY = t.y + edge + 2;
          if (d.x < left) { d.x = left; d.vx = Math.abs(d.vx) * 0.6; if (Math.abs(d.vx) > t.d) clack(1); }
          else if (d.x > right) { d.x = right; d.vx = -Math.abs(d.vx) * 0.6; if (Math.abs(d.vx) > t.d) clack(1); }
          if (d.y > floorY) {
            d.y = floorY;
            if (d.vy > t.d * 1.4) clack(Math.abs(d.vy) / (t.d * 2.4));
            d.vy = -Math.abs(d.vy) * 0.5;
            d.vx *= 0.84;
            d.vrot *= 0.76;
            if (Math.abs(d.vy) < t.d * 1.1) d.vrot *= 0.6;
          }
          if (d.y < ceilY && d.vy < 0) { d.y = ceilY; d.vy = Math.abs(d.vy) * 0.4; }
          var slow = Math.abs(d.vy) < t.d * 2.2 && d.ft > 0.42;
          if ((d.ft > 0.62 && slow) || d.ft > 1.45) {
            d.fly = false;
            d.face = d.v;
            d.pop = 1;
            d.vrot = 0;
          }
        } else {
          var tx = (t.simple || !d.hold) ? t.slotX[i] : t.railXRaw[i];
          var ty = t.simple ? t.slotY : (d.hold ? t.railY : t.slotY);
          var k = Math.min(1, dt * 13);
          d.x += (tx - d.x) * k;
          d.y += (ty - d.y) * k;
          var target = Math.round(d.rot / (Math.PI / 2)) * (Math.PI / 2);
          d.rot += (target - d.rot) * Math.min(1, dt * 15);
        }
      }
    }

    function settleTray(t) {
      for (var i = 0; i < t.dice.length; i++) {
        var d = t.dice[i];
        d.fly = false; d.face = d.v; d.rot = 0; d.pop = 0;
        seat(d, t, i, t.simple);
      }
    }
    function diceValues(t) {
      var out = [];
      for (var i = 0; i < t.dice.length; i++) out.push(t.dice[i].v);
      return out;
    }
    function anyFlying(t) {
      for (var i = 0; i < t.dice.length; i++) if (t.dice[i].fly) return true;
      return false;
    }

    /* ---------- 렌더 ---------- */
    var floaters = [];
    function addFloater(x, y, text, color, size) {
      floaters.push({ x: x, y: y, text: text, color: color || '#9df3ff', life: 0, ttl: 1.05, size: size || 16 });
      if (floaters.length > 12) floaters.shift();
    }
    function updateFloaters(dt) {
      for (var i = floaters.length - 1; i >= 0; i--) {
        var f = floaters[i];
        f.life += dt;
        if (f.life >= f.ttl) floaters.splice(i, 1);
      }
    }

    function drawTrayBg(t, tone, dim) {
      ctx.save();
      ctx.globalAlpha = dim ? 0.62 : 1;
      var g = ctx.createLinearGradient(t.x, t.y, t.x, t.y + t.h);
      g.addColorStop(0, 'rgba(16,28,52,.92)');
      g.addColorStop(0.55, 'rgba(10,18,36,.94)');
      g.addColorStop(1, 'rgba(6,10,22,.96)');
      rr(ctx, t.x, t.y, t.w, t.h, Math.min(16, t.h * 0.16));
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = 1.5;
      var line = tone === 'dealer' ? 'rgba(255,122,196,' : 'rgba(62,231,255,';
      ctx.strokeStyle = line + (0.32 + t.glow * 0.5) + ')';
      ctx.stroke();
      if (t.glow > 0.01) {
        ctx.save();
        ctx.globalAlpha = t.glow * 0.5;
        ctx.strokeStyle = line + '0.9)';
        ctx.lineWidth = 3;
        ctx.shadowColor = tone === 'dealer' ? 'rgba(255,122,196,.9)' : 'rgba(62,231,255,.9)';
        ctx.shadowBlur = 18;
        rr(ctx, t.x, t.y, t.w, t.h, Math.min(16, t.h * 0.16));
        ctx.stroke();
        ctx.restore();
      }
      // 그리드
      ctx.save();
      rr(ctx, t.x, t.y, t.w, t.h, Math.min(16, t.h * 0.16));
      ctx.clip();
      ctx.strokeStyle = 'rgba(120,200,255,.045)';
      ctx.lineWidth = 1;
      for (var gx = t.x; gx < t.x + t.w; gx += 26) {
        ctx.beginPath(); ctx.moveTo(gx, t.y); ctx.lineTo(gx, t.y + t.h); ctx.stroke();
      }
      for (var gy = t.y; gy < t.y + t.h; gy += 26) {
        ctx.beginPath(); ctx.moveTo(t.x, gy); ctx.lineTo(t.x + t.w, gy); ctx.stroke();
      }
      ctx.restore();
      // HOLD 자석 레일
      if (!t.simple) {
        var holdOn = hasHold(t);
        var ry = t.railY;
        var rh = t.d * 1.16;
        ctx.save();
        ctx.setLineDash([6, 6]);
        ctx.strokeStyle = 'rgba(255,209,102,' + (holdOn ? 0.42 : 0.14) + ')';
        ctx.lineWidth = 1.2;
        rr(ctx, t.x + 2, ry - rh * 0.5, t.w - 4, rh, 14);
        ctx.stroke();
        ctx.setLineDash([]);
        var ls = Math.max(8, Math.min(10, t.d * 0.155));
        var ly = Math.max(t.y + (t.inset || 8) + ls * 0.6, ry - rh * 0.5 - ls * 0.75);
        ctx.font = '800 ' + ls + 'px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = holdOn ? 'rgba(255,209,102,.92)' : 'rgba(255,209,102,.34)';
        ctx.fillText('HOLD', t.x + 14, ly);
        ctx.restore();
        drawHintPlate(t);
        // 보너스 칩 스택
        if (S.chips > 0) {
          var cx = t.x + t.w - 26, cyb = t.y + t.h - 18;
          for (var ci = 0; ci < Math.min(5, S.chips); ci++) {
            chip(ctx, cx - ci * 1.5, cyb - ci * 4.5, 8, ci % 2 ? '#ff7ac4' : '#ffd166');
          }
          ctx.save();
          ctx.font = '800 9px ' + FONT;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(255,209,102,.75)';
          ctx.fillText('+' + S.chips, cx - 16, cyb - 4);
          ctx.restore();
        }
      }
      ctx.restore();
    }
    function drawHintPlate(t) {
      if (t.h < t.d * 3.1) return;
      var txt, gold = false, dim = false;
      if (S.over) { txt = '한 판 더! 🎲'; dim = true; }
      else if (S.turn === 'dealer') { txt = '네온 딜러가 굴리는 중…'; dim = true; }
      else if (anyFlying(player)) { txt = '🎲 굴리는 중…'; dim = true; }
      else if (S.throws === 0) { txt = '🎲 굴리기를 눌러 시작'; dim = true; }
      else if (S.arm) { txt = CAT_MAP[S.arm].short + ' ' + scoreOf(S.arm, diceValues(player)) + '점 · 확정 대기'; gold = true; }
      else {
        var bp = bestPick(diceValues(player), S.my, CATS);
        if (bp) { txt = '👑 추천 · ' + CAT_MAP[bp.id].short + ' ' + bp.v + '점'; gold = true; }
        else txt = '남은 족보가 0점 — 아무 칸이나 찍어요';
      }
      var fs = Math.max(9.5, Math.min(12.5, t.d * 0.19));
      ctx.save();
      ctx.font = '800 ' + fs + 'px ' + FONT;
      var tw = ctx.measureText(txt).width;
      var pw = Math.min(t.w - 26, tw + fs * 2.6);
      var ph = fs * 2.3;
      var px = t.x + (t.w - pw) * 0.5;
      var py = t.y + t.h - ph - Math.max(8, t.d * 0.16);
      rr(ctx, px, py, pw, ph, ph * 0.5);
      ctx.fillStyle = gold ? 'rgba(60,44,10,.55)' : 'rgba(10,18,34,.62)';
      ctx.fill();
      ctx.lineWidth = 1.2;
      ctx.strokeStyle = gold ? 'rgba(255,209,102,.6)' : 'rgba(120,180,255,.2)';
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = gold ? 'rgba(255,229,150,.96)' : (dim ? 'rgba(150,175,205,.6)' : 'rgba(200,225,245,.85)');
      if (gold) { ctx.shadowColor = 'rgba(255,209,102,.8)'; ctx.shadowBlur = 10; }
      ctx.fillText(txt, px + pw * 0.5, py + ph * 0.5 + 0.5);
      ctx.restore();
    }
    function chip(ctx, x, y, r, col) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(10,16,30,.9)';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = col;
      ctx.shadowColor = col;
      ctx.shadowBlur = 8;
      ctx.stroke();
      ctx.restore();
    }
    function hasHold(t) {
      for (var i = 0; i < t.dice.length; i++) if (t.dice[i].hold) return true;
      return false;
    }

    function render() {
      var W = cssW, H = cssH;
      ctx.setTransform(dprNow, 0, 0, dprNow, 0, 0);
      ctx.clearRect(0, 0, W, H);
      // 배경
      var bg = ctx.createRadialGradient(W * 0.5, H * 0.34, 4, W * 0.5, H * 0.34, Math.max(W, H) * 0.78);
      bg.addColorStop(0, 'rgba(18,34,64,.9)');
      bg.addColorStop(1, 'rgba(4,6,14,0)');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, W, H);

      var off = SHA.offset();
      ctx.save();
      ctx.translate(off.x, off.y);

      var dealing = S.turn === 'dealer' && !S.over;
      if (S.mode === 'vs') {
        drawTrayBg(dealer, 'dealer', false);
        drawTrayDice(dealer, 'dealer', dealing ? 1 : 0.72);
        // 라벨
        ctx.save();
        ctx.font = '800 9.5px ' + FONT;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = 'rgba(255,140,203,.85)';
        ctx.fillText('NEON DEALER', dealer.x + 11, dealer.y + Math.max(3, (dealer.labelH || 10) * 0.24));
        ctx.restore();
      }
      drawTrayBg(player, 'me', dealing);
      drawTrayDice(player, 'me', dealing ? 0.72 : 1);

      ctx.restore();

      // 파티클 · 플로터
      PFX.draw(ctx);
      for (var i = 0; i < floaters.length; i++) {
        var f = floaters[i];
        var k = f.life / f.ttl;
        var a = k < 0.18 ? k / 0.18 : (1 - Math.max(0, (k - 0.55)) / 0.45);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, a));
        ctx.font = '800 ' + f.size + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 16;
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, f.x, f.y - k * 34);
        ctx.restore();
      }
    }

    function drawTrayDice(t, tone, alpha) {
      for (var i = 0; i < t.dice.length; i++) {
        var d = t.dice[i];
        var skin = tone === 'dealer' ? 'dealer' : (d.hold ? 'gold' : 'me');
        if (d.hold && tone !== 'dealer') {
          ctx.save();
          ctx.globalAlpha = (alpha == null ? 1 : alpha) * 0.9;
          ctx.strokeStyle = 'rgba(255,209,102,.85)';
          ctx.lineWidth = 2;
          ctx.shadowColor = 'rgba(255,209,102,.8)';
          ctx.shadowBlur = 14;
          var pad = t.d * 0.14;
          rr(ctx, d.x - t.d / 2 - pad, d.y - t.d / 2 - pad, t.d + pad * 2, t.d + pad * 2, t.d * 0.28);
          ctx.stroke();
          ctx.restore();
        }
        drawDie(ctx, d.x, d.y, t.d, d.face, d.rot, skin, d.pop, alpha == null ? 1 : alpha);
      }
    }

    /* ---------- UI ---------- */
    var bannerTimer = 0;
    function announce(text, tone) {
      el.banner.textContent = text;
      el.banner.className = 'dp-banner is-on' + (tone === 'gold' ? ' is-gold' : (tone === 'foe' ? ' is-foe' : ''));
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(function () {
        el.banner.className = 'dp-banner';
        bannerTimer = 0;
      }, 1500);
    }
    function setStatus(t) { el.status.textContent = t; }

    function buildCards() {
      el.cards.innerHTML = '';
      var cells = {};
      function makeCell(c) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'dp-cell';
        b.dataset.cat = c.id;
        var n = document.createElement('span');
        n.className = 'n';
        n.textContent = c.short;
        var v = document.createElement('span');
        v.className = 'v';
        var m = document.createElement('i');
        m.className = 'm';
        m.textContent = '·';
        v.appendChild(m);
        if (S.mode === 'vs') {
          var f = document.createElement('i');
          f.className = 'f';
          f.textContent = '';
          v.appendChild(f);
        }
        b.appendChild(n);
        b.appendChild(v);
        b.addEventListener('click', function () { pickCat(c.id); });
        cells[c.id] = { el: b, m: m, f: v.querySelector('.f') };
        return b;
      }
      for (var i = 0; i < 6; i++) el.cards.appendChild(makeCell(CATS[i]));
      var bonus = document.createElement('div');
      bonus.className = 'dp-strip';
      bonus.id = 'dpBonus';
      bonus.innerHTML = '<span>상단 63점 보너스</span><b id="dpBonusVal">0/63</b>';
      el.cards.appendChild(bonus);
      for (var j = 6; j < 12; j++) el.cards.appendChild(makeCell(CATS[j]));
      var total = document.createElement('div');
      total.className = 'dp-strip';
      total.id = 'dpTotal';
      total.innerHTML = '<span id="dpTotalLabel">합계</span><b id="dpTotalVal">0</b>';
      el.cards.appendChild(total);
      el.cells = cells;
      el.bonus = bonus;
      el.bonusVal = bonus.querySelector('#dpBonusVal');
      el.total = total;
      el.totalVal = total.querySelector('#dpTotalVal');
      el.totalLabel = total.querySelector('#dpTotalLabel');
    }

    function syncCards() {
      if (!el.cells) return;
      var vals = diceValues(player);
      var rolled = S.throws > 0 && S.turn === 'me';
      var bestId = null;
      if (rolled) {
        var bp = bestPick(vals, S.my, CATS);
        if (bp) bestId = bp.id;
      }
      for (var j = 0; j < CATS.length; j++) {
        var c = CATS[j], cell = el.cells[c.id];
        if (!cell) continue;
        var mine = S.my[c.id];
        var foe = S.foe[c.id];
        cell.el.classList.toggle('is-filled', mine != null);
        cell.el.classList.toggle('is-arm', S.arm === c.id);
        cell.el.classList.toggle('is-best', bestId === c.id && S.arm == null);
        if (mine != null) {
          cell.m.textContent = mine;
          cell.el.classList.remove('is-prev');
        } else if (rolled) {
          cell.m.textContent = scoreOf(c.id, vals);
          cell.el.classList.add('is-prev');
        } else {
          cell.m.textContent = '·';
          cell.el.classList.remove('is-prev');
        }
        if (cell.f) cell.f.textContent = (foe != null) ? foe : '';
      }
      var up = upperSum(S.my);
      el.bonusVal.textContent = Math.min(up, UPPER_TARGET) + '/' + UPPER_TARGET;
      el.bonus.classList.toggle('is-on', up >= UPPER_TARGET);
      if (up >= UPPER_TARGET) el.bonusVal.textContent = up + '/' + UPPER_TARGET + ' (+35)';
      var tot = grandTotal(S.my);
      var ftot = grandTotal(S.foe);
      el.totalVal.textContent = S.mode === 'vs' ? (tot + ' : ' + ftot) : tot;
      el.totalLabel.textContent = S.mode === 'vs' ? '합계 (나 : 딜러)' : '합계';
    }

    function updateHud() {
      el.modeTag.textContent = S.mode === 'vs' ? 'VS 딜러' : 'SOLO';
      el.modeTag.classList.toggle('is-vs', S.mode === 'vs');
      el.round.textContent = 'R' + Math.min(S.round, S.maxRound) + '/' + S.maxRound;
      S.score = grandTotal(S.my);
      S.foeScore = grandTotal(S.foe);
      el.meVal.textContent = S.score;
      if (S.mode === 'vs') {
        el.vs.style.display = '';
        el.foeBox.style.display = '';
        el.foeVal.textContent = S.foeScore;
      } else {
        el.vs.style.display = 'none';
        el.foeBox.style.display = 'none';
      }
      var left = Math.max(0, MAX_THROWS - S.throws);
      if (S.turn === 'dealer') {
        el.rollLabel.textContent = '딜러 턴…';
        el.roll.disabled = true;
        el.roll.classList.remove('is-hot');
      } else if (S.over) {
        el.rollLabel.textContent = '게임 종료';
        el.roll.disabled = true;
        el.roll.classList.remove('is-hot');
      } else if (S.throws === 0) {
        el.rollLabel.textContent = '🎲 굴리기';
        el.roll.disabled = S.busy;
        el.roll.classList.add('is-hot');
      } else if (left > 0) {
        el.rollLabel.textContent = '🎲 리롤 ' + left;
        el.roll.disabled = S.busy || anyFlying(player);
        el.roll.classList.remove('is-hot');
      } else {
        el.rollLabel.textContent = '족보를 골라요';
        el.roll.disabled = true;
        el.roll.classList.remove('is-hot');
      }
      el.rollLbl.textContent = 'SPACE';
      var armed = S.arm && S.my[S.arm] == null && S.throws > 0 && S.turn === 'me' && !S.busy;
      el.conf.disabled = !armed;
      el.conf.classList.toggle('is-arm', !!armed);
      if (armed) {
        var v = scoreOf(S.arm, diceValues(player));
        el.confLabel.textContent = CAT_MAP[S.arm].short + ' +' + v;
      } else {
        el.confLabel.textContent = '족보 확정';
      }
      el.confLbl.textContent = 'ENTER';
    }

    /* ---------- 턴 흐름 ---------- */
    function resetHand() {
      S.throws = 0;
      S.arm = null;
      S.phase = 'idle';
      for (var i = 0; i < 5; i++) {
        player.dice[i].hold = false;
        player.dice[i].face = player.dice[i].v;
      }
    }

    function startGame(mode) {
      clearTimers();
      S.mode = mode === 'vs' ? 'vs' : 'solo';
      S.maxRound = S.mode === 'vs' ? VS_ROUNDS : SOLO_ROUNDS;
      S.round = 1;
      S.my = {};
      S.foe = {};
      S.combo = 0;
      S.maxCombo = 0;
      S.chips = 0;
      S.yahtzees = 0;
      S.over = false;
      S.busy = false;
      S.turn = 'me';
      S.score = 0;
      S.foeScore = 0;
      S.newBest = false;
      S.coins = 0;
      S.time = 0;
      S.best = api.getBest ? (api.getBest() || 0) : 0;
      PFX.clear();
      floaters.length = 0;
      SHA.add(0, 0.001);
      removeOverlay();
      el.start.hidden = true;
      buildCards();
      layout(true);
      resetHand();
      for (var i = 0; i < 5; i++) {
        dealer.dice[i].hold = false;
        dealer.dice[i].v = 1;
        dealer.dice[i].face = 1;
        seat(dealer.dice[i], dealer, i);
      }
      // 시작 굴림 연출
      rollTray(player, true);
      player.glow = 1;
      api.addPlay && api.addPlay();
      syncCards();
      updateHud();
      setStatus(S.mode === 'vs'
        ? '6라운드 · 딜러보다 높은 합계를 노려요'
        : '12라운드 · 12족보를 모두 채워 최고 점수!');
      after(120, function () { player.glow = 0; });
    }

    function doRoll() {
      if (S.busy || S.over || S.turn !== 'me') return;
      if (S.throws >= MAX_THROWS) { toast2('이제 족보를 골라야 해요'); return; }
      if (anyFlying(player)) return;
      S.throws++;
      S.arm = null;
      S.phase = 'rolled';
      rollTray(player, false);
      player.glow = 1;
      after(140, function () { player.glow = 0; });
      portal('hold');
      syncCards();
      updateHud();
      setStatus(S.throws >= MAX_THROWS
        ? '마지막 굴림! 족보 칸을 눌러 확정하세요'
        : '주사위를 탭해 HOLD · 리롤 ' + (MAX_THROWS - S.throws) + '회 남음');
    }

    function toggleHold(i) {
      if (S.busy || S.over || S.turn !== 'me') return;
      if (S.throws === 0) { toast2('먼저 주사위를 굴려요'); return; }
      if (S.throws >= MAX_THROWS) { toast2('리롤이 끝났어요 — 족보 확정!'); return; }
      var d = player.dice[i];
      if (!d) return;
      d.hold = !d.hold;
      SND.lock(d.hold);
      portal(d.hold ? 'tick' : 'click');
      if (d.hold) {
        var hx = d.x + player.d * 0.2, hy = d.y - player.d * 0.2;
        PFX.burst(hx, hy, 7, { colors: ['#ffe08a', '#ffd166', '#fff6d8'], speedMin: 30, speedMax: 130, ttl: 0.4, size: 2.4, grav: 90 });
      }
      updateHud();
    }

    function pickCat(id) {
      if (S.busy || S.over || S.turn !== 'me') return;
      if (S.my[id] != null) return;
      if (S.throws === 0) { toast2('먼저 주사위를 굴려요'); return; }
      if (anyFlying(player)) return;
      if (S.arm === id) { confirmScore(id); return; }
      S.arm = id;
      portal('tap');
      var v = scoreOf(id, diceValues(player));
      setStatus(CAT_MAP[id].name + ' ' + v + '점 — 한 번 더 누르면 확정!');
      syncCards();
      updateHud();
    }

    function confirmScore(id) {
      if (S.busy || S.over || S.turn !== 'me') return;
      if (S.my[id] != null) return;
      if (S.throws === 0) return;
      var vals = diceValues(player);
      var v = scoreOf(id, vals);
      var tier = tierOf(id, v);
      S.my[id] = v;
      S.arm = null;
      var cx = cssW * 0.5, cy = player.slotY;
      addFloater(cx, cy - player.d * 0.1, '+' + v, tier >= 3 ? '#ffd166' : '#9df3ff', tier >= 3 ? 26 : 20);

      if (tier >= 2) {
        S.combo = Math.min(9, S.combo + 1);
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        S.chips += S.combo;
        var bonus = Math.max(6, tier * 8);
        PFX.burst(cx, cy, 34 + tier * 14, {
          colors: ['#ffd166', '#ff8ccb', '#8df3ff', '#fff6d8'],
          speedMin: 80, speedMax: 380 + tier * 60, ttl: 0.9, size: 3.4, grav: 320, shape: 'spark'
        });
        SHA.add(tier >= 4 ? 9 : (tier >= 3 ? 5 : 3), tier >= 4 ? 0.5 : 0.28);
        SND.chord(tier + 1);
      } else {
        if (v <= 0) { SND.thud(); S.combo = 0; }
        else SND.chord(1);
      }

      if (tier >= 4) {
        announce('🎉 네온 야추! +' + v + (S.combo > 1 ? ' · COMBO ×' + S.combo : ''), 'gold');
        S.yahtzees++;
        SND.fanfare();
        for (var i = 0; i < 5; i++) {
          var d = player.dice[i];
          PFX.burst(d.x, d.y, 18, { colors: ['#ffd166', '#fff6d8', '#8df3ff'], speedMin: 60, speedMax: 300, ttl: 0.85, size: 3, grav: 260 });
        }
      } else if (tier >= 2) {
        announce(CAT_MAP[id].name + ' ' + v + '점' + (S.combo > 1 ? ' · COMBO ×' + S.combo : ''), S.combo > 1 ? 'gold' : '');
      } else if (v === 0) {
        announce(CAT_MAP[id].name + ' 0점…', '');
      } else {
        announce(CAT_MAP[id].name + ' +' + v);
      }

      portal('coin');
      S.throws = 0;
      for (var k = 0; k < 5; k++) player.dice[k].hold = false;
      if (S.mode === 'vs') { S.busy = true; S.turn = 'dealer'; }
      syncCards();
      updateHud();

      if (S.mode === 'vs') {
        setStatus('네온 딜러가 주사위를 굴려요…');
        after(520, startDealerTurn);
      } else {
        nextSoloRound();
      }
    }

    function nextSoloRound() {
      if (S.round >= S.maxRound) { gameOver(); return; }
      S.round++;
      resetHand();
      syncCards();
      updateHud();
      setStatus('굴리기 → HOLD → 족보 확정');
    }

    /* ---------- 딜러 ---------- */
    function remainingFoe() {
      var out = [];
      for (var i = 0; i < CATS.length; i++) if (S.foe[CATS[i].id] == null) out.push(CATS[i].id);
      return out;
    }
    function startDealerTurn() {
      if (destroyed) return;
      S.dealerThrows = 0;
      dealer.glow = 1;
      after(160, function () { dealer.glow = 0; });
      for (var i = 0; i < 5; i++) dealer.dice[i].hold = false;
      dealerRoll();
    }
    function dealerRoll() {
      if (destroyed) return;
      S.dealerThrows++;
      rollTray(dealer, false);
      after(640, function () {
        if (destroyed) return;
        var vals = diceValues(dealer);
        var rem = remainingFoe();
        if (S.dealerThrows >= 3) { dealerScore(vals, rem); return; }
        var tgt = aiTarget(vals, rem, false);
        if (Math.random() < 0.1) tgt = rem[Math.floor(Math.random() * rem.length)];
        var keep = aiHolds(vals, tgt);
        for (var i = 0; i < 5; i++) dealer.dice[i].hold = !!keep[i];
        if (hasHold(dealer)) SND.lock(true);
        after(280, dealerRoll);
      });
    }
    function dealerScore(vals, rem) {
      var tgt = aiTarget(vals, rem, true);
      var v = scoreOf(tgt, vals);
      S.foe[tgt] = v;
      announce('딜러 · ' + CAT_MAP[tgt].name + ' ' + v + '점', 'foe');
      if (v >= 25) {
        PFX.burst(cssW * 0.5, dealer.slotY, 18, {
          colors: ['#ff8ccb', '#ffd166', '#ffd9ef'], speedMin: 60, speedMax: 240, ttl: 0.7, size: 2.8, grav: 260
        });
        SND.chord(2);
      } else {
        portal('click');
      }
      for (var i = 0; i < 5; i++) dealer.dice[i].hold = false;
      syncCards();
      updateHud();
      after(880, function () {
        if (destroyed) return;
        S.busy = false;
        S.turn = 'me';
        if (S.round >= S.maxRound) { gameOver(); return; }
        S.round++;
        resetHand();
        syncCards();
        updateHud();
        setStatus('내 차례 — 굴리기 → HOLD → 족보 확정');
      });
    }

    /* ---------- 종료 ---------- */
    function removeOverlay() {
      var o = wrap.querySelector('.gm-overlay');
      if (o && o.parentNode) o.parentNode.removeChild(o);
    }
    function gameOver() {
      if (S.over) return;
      S.over = true;
      S.turn = 'me';
      S.busy = true;
      S.phase = 'over';
      S.score = grandTotal(S.my);
      S.foeScore = grandTotal(S.foe);
      var won = S.mode === 'vs' ? (S.score > S.foeScore) : true;
      var draw = S.mode === 'vs' && S.score === S.foeScore;
      var coins = U.clamp(Math.round(S.score / 24) + S.chips + (won ? 3 : 0), 1, 40);
      S.coins = coins;
      store.games++;
      store.yahtzees += S.yahtzees;
      if (S.mode === 'vs') { if (draw) { /* 무승부 */ } else if (won) store.vsWins++; else store.vsLosses++; }
      if (S.mode === 'solo' && S.score > store.solo) store.solo = S.score;
      saveStore();
      S.newBest = api.setBest ? !!api.setBest(S.score) : false;
      try { api.addCoins(coins, '네온 다이스 포커 점수'); } catch (e) { }
      if (won && !draw) { portal('win'); SND.fanfare(); } else { portal('lose'); }
      SHA.add(won ? 6 : 3, 0.4);
      updateHud();
      syncCards();
      showResult(won, draw);
    }

    function showResult(won, draw) {
      removeOverlay();
      var emoji, title, sub;
      if (S.mode === 'vs') {
        if (draw) { emoji = '🤝'; title = '무승부'; sub = '딜러와 정확히 같은 점수 — 한 판 더!'; }
        else if (won) { emoji = '🏆'; title = '승리!'; sub = '네온 딜러를 ' + (S.score - S.foeScore) + '점 차로 이겼어요'; }
        else { emoji = '💠'; title = '패배'; sub = '딜러에게 ' + (S.foeScore - S.score) + '점 뒤졌어요 — 리롤 타이밍을 노려 보세요'; }
      } else {
        emoji = S.newBest ? '🥇' : '🎲';
        title = S.newBest ? '신기록!' : '게임 종료';
        sub = '12족보 합계 ' + S.score + '점 · 최고 기록 ' + Math.max(S.best, S.score) + '점';
      }
      var top = S.mode === 'vs' ? Math.max(S.score, S.foeScore) : S.score;
      var note = '🪙 +' + S.coins + ' 코인' + (S.newBest ? ' · 최고 기록 갱신!' : '') +
        (S.chips > 0 ? ' · 콤보 칩 +' + S.chips : '') +
        (S.yahtzees > 0 ? ' · 야추 ×' + S.yahtzees : '');
      var o = document.createElement('div');
      o.className = 'gm-overlay dp-result';
      o.innerHTML =
        '<div class="gm-overlay-card">' +
        '<span class="gm-result-emoji">' + emoji + '</span>' +
        '<h3 class="gm-result-title">' + title + '</h3>' +
        '<p class="gm-result-sub">' + sub + '</p>' +
        '<div class="gm-result-grid">' +
        '<div class="gm-result-cell"><small>' + (S.mode === 'vs' ? '내 점수' : '합계') + '</small><b>' + S.score + '</b></div>' +
        '<div class="gm-result-cell"><small>' + (S.mode === 'vs' ? '딜러' : '상단 합계') + '</small><b>' + (S.mode === 'vs' ? S.foeScore : upperSum(S.my)) + '</b></div>' +
        '<div class="gm-result-cell"><small>최대 콤보</small><b>×' + Math.max(1, S.maxCombo) + '</b></div>' +
        '</div>' +
        '<p class="dp-result-note">' + note + '</p>' +
        '<div class="gm-result-btns">' +
        '<button class="gm-btn gm-btn-primary" id="dpAgain" type="button">🔄 다시 하기</button>' +
        '<button class="gm-btn" id="dpHome" type="button">모드 선택</button>' +
        '</div>' +
        '</div>';
      wrap.appendChild(o);
      var ag = o.querySelector('#dpAgain');
      var hm = o.querySelector('#dpHome');
      if (ag) ag.addEventListener('click', function () {
        portal('tap');
        startGame(S.mode);
      });
      if (hm) hm.addEventListener('click', function () {
        portal('tap');
        removeOverlay();
        showStart();
      });
    }

    function showStart() {
      removeOverlay();
      S.over = true;
      S.busy = true;
      S.turn = 'me';
      S.score = grandTotal(S.my);
      S.foeScore = grandTotal(S.foe);
      updateHud();
      el.start.hidden = false;
      var bests = [];
      var pb = api.getBest ? (api.getBest() || 0) : 0;
      if (pb > 0) bests.push('포털 최고 ' + pb + '점');
      if (store.solo > 0) bests.push('솔로 ' + store.solo + '점');
      if (store.vsWins || store.vsLosses) bests.push('대전 ' + store.vsWins + '승 ' + store.vsLosses + '패');
      if (store.yahtzees) bests.push('야추 ×' + store.yahtzees);
      el.startBest.textContent = bests.length ? bests.join(' · ') : '최고 기록 · 없음';
    }

    var toastTimer = 0;
    function toast2(msg) {
      announce(msg, '');
    }

    /* ---------- 타이머 ---------- */
    var timers = [];
    var destroyed = false;
    function after(ms, fn) {
      var id = setTimeout(function () {
        var k = timers.indexOf(id);
        if (k >= 0) timers.splice(k, 1);
        if (!destroyed) fn();
      }, ms);
      timers.push(id);
      return id;
    }
    function clearTimers() {
      for (var i = 0; i < timers.length; i++) clearTimeout(timers[i]);
      timers.length = 0;
    }

    /* ---------- 루프 ---------- */
    var rafId = 0, lastT = 0, paused = false;

    function update(dt) {
      S.time += dt;
      updateTray(player, dt);
      if (S.mode === 'vs') updateTray(dealer, dt);
      PFX.update(dt);
      SHA.update(dt);
      updateFloaters(dt);
      // 굴림이 멈추면 미리보기·추천 칸 갱신
      var flyNow = anyFlying(player) || (S.mode === 'vs' && anyFlying(dealer));
      if (S._fly && !flyNow && S.turn === 'me' && !S.over) syncCards();
      S._fly = flyNow;
      // 리롤 버튼 활성 상태 갱신
      if (!S.busy && !S.over && S.turn === 'me' && S.throws > 0 && S.throws < MAX_THROWS) {
        var canRoll = !anyFlying(player);
        if (el.roll.disabled !== !canRoll) el.roll.disabled = !canRoll;
      }
      if (S.glowDecay) { }
    }

    function loop(ts) {
      rafId = requestAnimationFrame(loop);
      var dt = lastT ? Math.min(0.05, (ts - lastT) / 1000) : 0.016;
      lastT = ts;
      if (paused || destroyed) return;
      update(dt);
      render();
    }

    /* ---------- 입력 ---------- */
    function onCanvasDown(e) {
      if (S.busy || S.over || S.turn !== 'me' || S.throws === 0) return;
      if (e.cancelable) e.preventDefault();
      var r = canvas.getBoundingClientRect();
      var x = (e.clientX - r.left) * (cssW / (r.width || 1));
      var y = (e.clientY - r.top) * (cssH / (r.height || 1));
      var hit = -1;
      for (var i = 0; i < 5; i++) {
        var d = player.dice[i];
        var half = player.d * 0.55;
        if (Math.abs(x - d.x) <= half && Math.abs(y - d.y) <= half) { hit = i; break; }
      }
      if (hit >= 0) toggleHold(hit);
    }

    function onKey(e) {
      var tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || (e.target && e.target.isContentEditable)) return;
      var k = e.key;
      if (k === ' ' || k === 'Spacebar' || e.code === 'Space') {
        e.preventDefault();
        if (!el.start.hidden) return;
        doRoll();
        return;
      }
      if (k === 'Enter') {
        if (!el.start.hidden) return;
        if (S.arm) { e.preventDefault(); confirmScore(S.arm); }
        return;
      }
      if (k >= '1' && k <= '5') {
        e.preventDefault();
        toggleHold(parseInt(k, 10) - 1);
      }
    }

    el.roll.addEventListener('click', function () { portal('tap'); doRoll(); });
    el.conf.addEventListener('click', function () {
      portal('tap');
      if (S.arm) confirmScore(S.arm);
      else if (S.throws > 0) setStatus('족보 칸을 먼저 눌러 주세요');
    });
    canvas.addEventListener('pointerdown', onCanvasDown);
    var startBtns = el.start.querySelectorAll('.dp-mode-btn');
    for (var bi = 0; bi < startBtns.length; bi++) {
      startBtns[bi].addEventListener('click', function (ev) {
        var m = ev.currentTarget.getAttribute('data-mode');
        portal('power');
        startGame(m);
      });
    }
    window.addEventListener('keydown', onKey);

    var ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(function () { layout(false); });
      ro.observe(board);
    }
    function onWinResize() { layout(false); }
    window.addEventListener('resize', onWinResize);

    /* ---------- 시작 ---------- */
    buildCards();
    layout(true);
    resetHand();
    S.over = true;
    S.busy = true;
    updateHud();
    syncCards();
    showStart();
    rafId = requestAnimationFrame(loop);

    after(60, function () {
      layout(true);
      for (var i = 0; i < 5; i++) {
        var d = player.dice[i];
        d.v = 1 + ((i * 2) % 6);
        d.face = d.v;
        seat(d, player, i);
      }
      for (var j = 0; j < 5; j++) {
        dealer.dice[j].v = 1 + ((j * 2 + 1) % 6);
        dealer.dice[j].face = dealer.dice[j].v;
        seat(dealer.dice[j], dealer, j);
      }
    });

    /* ---------- 반환 ---------- */
    return {
      destroy: function () {
        destroyed = true;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        clearTimers();
        if (bannerTimer) clearTimeout(bannerTimer);
        if (ro) { try { ro.disconnect(); } catch (e) { } }
        window.removeEventListener('keydown', onKey);
        window.removeEventListener('resize', onWinResize);
        canvas.removeEventListener('pointerdown', onCanvasDown);
        PFX.clear();
        if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
      },
      pause: function (on) { paused = !!on; },
      resize: function () { layout(false); },
      __qa: {
        state: function () {
          return {
            mode: S.mode,
            phase: S.phase,
            turn: S.turn,
            round: S.round,
            maxRound: S.maxRound,
            throws: S.throws,
            rollsLeft: Math.max(0, MAX_THROWS - S.throws),
            dice: diceValues(player),
            holds: player.dice.map(function (d) { return !!d.hold; }),
            my: JSON.parse(JSON.stringify(S.my)),
            foe: JSON.parse(JSON.stringify(S.foe)),
            score: grandTotal(S.my),
            foeScore: grandTotal(S.foe),
            upper: upperSum(S.my),
            arm: S.arm,
            combo: S.combo,
            chips: S.chips,
            busy: !!S.busy,
            over: !!S.over,
            flying: anyFlying(player) || (S.mode === 'vs' && anyFlying(dealer)),
            newBest: !!S.newBest,
            coins: S.coins,
            overlay: !!wrap.querySelector('.gm-overlay'),
            startOpen: !el.start.hidden,
            cards: (function () {
              var out = [];
              for (var i = 0; i < CATS.length; i++) {
                var cell = el.cells[CATS[i].id];
                out.push({
                  id: CATS[i].id,
                  mine: S.my[CATS[i].id] == null ? null : S.my[CATS[i].id],
                  foe: S.foe[CATS[i].id] == null ? null : S.foe[CATS[i].id],
                  text: cell.m.textContent,
                  cls: cell.el.className
                });
              }
              return out;
            })(),
            buttons: {
              roll: el.rollLabel.textContent,
              rollDisabled: el.roll.disabled,
              conf: el.confLabel.textContent,
              confDisabled: el.conf.disabled,
              confArmed: el.conf.classList.contains('is-arm')
            },
            geom: {
              w: Math.round(cssW), h: Math.round(cssH), d: Math.round(player.d * 10) / 10,
              dealerH: Math.round(dealer.h), playerY: Math.round(player.y)
            },
            tray: function () {
              function pack(t) {
                return {
                  x: Math.round(t.x), y: Math.round(t.y), w: Math.round(t.w), h: Math.round(t.h),
                  d: Math.round(t.d * 10) / 10, railY: Math.round(t.railY), slotY: Math.round(t.slotY),
                  playTop: Math.round(t.playTop), playBottom: Math.round(t.playBottom),
                  slots: t.slotX.map(function (v) { return Math.round(v); }),
                  dice: t.dice.map(function (d) { return { x: Math.round(d.x), y: Math.round(d.y), v: d.v, hold: !!d.hold, fly: !!d.fly }; })
                };
              }
              return { me: pack(player), foe: pack(dealer) };
            }
          };
        },
        start: function (mode) { startGame(mode); },
        roll: function () { doRoll(); },
        hold: function (i) { toggleHold(i); },
        pick: function (id) { pickCat(id); },
        confirm: function () { if (S.arm) confirmScore(S.arm); },
        score: function (id) { pickCat(id); if (S.arm === id) confirmScore(id); },
        preview: function () {
          var out = {}, vals = diceValues(player);
          for (var i = 0; i < CATS.length; i++) out[CATS[i].id] = scoreOf(CATS[i].id, vals);
          return out;
        },
        setDice: function (arr) {
          for (var i = 0; i < 5; i++) {
            var v = arr[i] == null ? 1 : Math.max(1, Math.min(6, arr[i] | 0));
            player.dice[i].v = v;
            player.dice[i].face = v;
            seat(player.dice[i], player, i);
          }
          S.throws = Math.max(1, S.throws);
          S.phase = 'rolled';
          syncCards();
          updateHud();
        },
        dieCenter: function (i) {
          var d = player.dice[i || 0];
          var r = canvas.getBoundingClientRect();
          var sx = r.width / (cssW || 1), sy = r.height / (cssH || 1);
          return { x: r.left + d.x * sx, y: r.top + d.y * sy };
        },
        cellBox: function (id) {
          var cell = el.cells[id];
          if (!cell) return null;
          var r = cell.el.getBoundingClientRect();
          return { x: r.left, y: r.top, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 };
        },
        foeTurnNow: function () {
          // 테스트용: 딜러 턴을 즉시 계산해 종료
          clearTimers();
          var vals = diceValues(dealer);
          var rem = remainingFoe();
          if (rem.length && S.turn === 'dealer') {
            var tgt = aiTarget(vals, rem, true);
            S.foe[tgt] = scoreOf(tgt, vals);
          }
          S.busy = false;
          S.turn = 'me';
          if (S.round >= S.maxRound) { gameOver(); }
          else {
            S.round++;
            resetHand();
            if (S.mode === 'vs') S.busy = false;
          }
          syncCards();
          updateHud();
        },
        quickSolo: function (rounds) {
          // 테스트용: 솔로 게임을 빠르게 완주
          startGame('solo');
          var n = rounds || SOLO_ROUNDS;
          for (var r = 0; r < n; r++) {
            if (S.over) break;
            S.throws = 1;
            var vals = [1 + r % 6, 2, 3, 4, 5];
            for (var i = 0; i < 5; i++) { player.dice[i].v = vals[i]; player.dice[i].face = vals[i]; }
            var pick = null;
            for (var j = 0; j < CATS.length; j++) if (S.my[CATS[j].id] == null) { pick = CATS[j].id; break; }
            if (!pick) break;
            confirmScore(pick);
          }
        },
        forceOver: function () { gameOver(); },
        mode: function () { return S.mode; }
      }
    };
  }

  GL.register({
    id: 'dice-poker',
    title: '네온 다이스 포커: 야추 콤보',
    icon: '🎲',
    genre: 'board',
    badge: '보드·주사위',
    accent: '#ffd166',
    desc: '주사위 5개 · 리롤 3회 · 12족보 야추. 딜러와 6라운드 대결 또는 솔로 하이 스코어.',
    keywords: '주사위 다이스 포커 야추 yahtzee dice poker 보드 전략 주사위굴리기 족보 스트레이트 풀하우스 포카드 AI 대전 솔로',
    isNew: true,
    best: function (v) { return v + '점'; },
    bestBetter: function (v, cur) { return v > cur; },
    preview: preview,
    create: create
  });
})();
