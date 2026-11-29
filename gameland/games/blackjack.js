// games/blackjack.js
// 재우의 게임랜드 · 🃏 네온 블랙잭: 하이롤러 21 (v1.8 — 20종 돌파 기념 신작)
// 가상 480×854 네온 카지노 테이블 · 카드 슬라이드/3D 플립 · 칩 스택 · BLACKJACK 폭발 연출
(function () {
  'use strict';

  if (!window.GameLand) { console.warn('[blackjack] GameLand 포털을 찾지 못했습니다'); return; }

  /* ============================================================
     상수 · 유틸
     ============================================================ */
  const W = 480;
  const H = 854;
  const TAU = Math.PI * 2;

  const START_CHIPS = 1000;
  const MAX_ROUNDS = 10;

  const DECK = { x: 392, y: 100, w: 44, h: 62 };
  const DEALER_Y = 158;
  const PLAYER_Y = 532;
  const CW = 66;
  const CH = 94;
  const BET_X = W / 2;
  const BET_Y = 752;

  const COL = {
    ink: '#f4ecff',
    dim: '#a294c8',
    pink: '#ff4d9d',
    cyan: '#22e6ff',
    gold: '#ffd166',
    green: '#5cff9d',
    red: '#ff4d6d',
    violet: '#b46bff'
  };

  const rand = (a, b) => a + Math.random() * (b - a);
  const randi = (a, b) => Math.floor(rand(a, b + 1));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const fmt = (n) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

  const SUITS = [
    { g: '♠', color: '#1b2340' },
    { g: '♥', color: '#df2049' },
    { g: '♦', color: '#df2049' },
    { g: '♣', color: '#1b2340' }
  ];

  const MISSIONS = [
    { id: 'charlie', name: '5-CARD CHARLIE', desc: '5장 버스트 없이 버티기', bonus: 100 },
    { id: 'blackjack', name: '블랙잭', desc: '첫 두 장 21 내기', bonus: 150 },
    { id: 'double', name: '더블 승리', desc: '더블 다운으로 이기기', bonus: 120 },
    { id: 'split', name: '스플릿 더블', desc: '두 핸드 모두 이기기', bonus: 150 },
    { id: 'twentyone', name: '정확히 21', desc: '21로 이기기', bonus: 90 }
  ];

  function rankLabel(r) { return r === 1 ? 'A' : r === 11 ? 'J' : r === 12 ? 'Q' : r === 13 ? 'K' : String(r); }
  function rankValue(r) { return r === 1 ? 11 : (r > 10 ? 10 : r); }

  function makeShoe(decks) {
    const out = [];
    for (let d = 0; d < (decks || 6); d++) {
      for (let s = 0; s < 4; s++) {
        for (let r = 1; r <= 13; r++) out.push({ r: r, s: s });
      }
    }
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const t = out[i]; out[i] = out[j]; out[j] = t;
    }
    return out;
  }

  function parseCards(list) {
    return (list || []).map(function (str) {
      const s = String(str).slice(-1).toUpperCase();
      const r = String(str).slice(0, -1).toUpperCase();
      const si = s === 'S' ? 0 : s === 'H' ? 1 : s === 'D' ? 2 : 3;
      let rv = 10;
      if (r === 'A') rv = 1;
      else if (r === 'J') rv = 11;
      else if (r === 'Q') rv = 12;
      else if (r === 'K') rv = 13;
      else rv = parseInt(r, 10) || 10;
      return { r: rv, s: si };
    });
  }

  function handValue(cards) {
    let total = 0;
    let aces = 0;
    for (let i = 0; i < cards.length; i++) {
      total += rankValue(cards[i].r);
      if (cards[i].r === 1) aces++;
    }
    while (total > 21 && aces > 0) { total -= 10; aces--; }
    return { total: total, soft: aces > 0 && total <= 21, bust: total > 21, blackjack: cards.length === 2 && total === 21 };
  }

  /* ============================================================
     WebAudio 합성기 (포털 🔇 토글 연동)
     ============================================================ */
  function createSynth() {
    let ctx = null;
    let master = null;
    let noiseBuf = null;

    function ensure() {
      if (window.GameLand && window.GameLand.state && window.GameLand.state.sound === false) return null;
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try {
          ctx = new AC();
          master = ctx.createGain();
          master.gain.value = 0.45;
          master.connect(ctx.destination);
        } catch (e) { ctx = null; return null; }
      }
      if (ctx.state === 'suspended') {
        try { const p = ctx.resume(); if (p && p.catch) p.catch(function () { }); } catch (e) { }
      }
      return ctx;
    }

    function buf(c) {
      if (noiseBuf && noiseBuf.sampleRate === c.sampleRate) return noiseBuf;
      const len = Math.floor(c.sampleRate * 0.5);
      const b = c.createBuffer(1, len, c.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      noiseBuf = b;
      return b;
    }

    function tone(f1, f2, dur, type, gain, delay) {
      const c = ensure(); if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f1, t0);
      if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(30, f2), t0 + dur);
      const peak = gain == null ? 0.18 : gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g); g.connect(master);
      o.start(t0); o.stop(t0 + dur + 0.03);
    }

    function noise(dur, f1, f2, gain, filter, delay) {
      const c = ensure(); if (!c) return;
      const t0 = c.currentTime + (delay || 0);
      const s = c.createBufferSource();
      s.buffer = buf(c);
      const fl = c.createBiquadFilter();
      fl.type = filter || 'bandpass';
      fl.frequency.setValueAtTime(f1, t0);
      if (f2) fl.frequency.exponentialRampToValueAtTime(Math.max(80, f2), t0 + dur);
      fl.Q.value = 1.1;
      const g = c.createGain();
      const peak = gain == null ? 0.16 : gain;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(peak, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      s.connect(fl); fl.connect(g); g.connect(master);
      s.start(t0); s.stop(t0 + dur + 0.02);
    }

    const api = {
      ensure: ensure,
      card: function () {
        noise(0.09, 2600, 900, 0.075, 'highpass');
        tone(760, 1180, 0.05, 'triangle', 0.035);
      },
      deal: function () {
        noise(0.12, 1500, 700, 0.06, 'bandpass');
      },
      chip: function () {
        tone(1320, 980, 0.055, 'square', 0.045);
        tone(1860, 1480, 0.05, 'triangle', 0.03, 0.035);
        noise(0.06, 3600, 1800, 0.05, 'highpass');
      },
      stack: function () {
        tone(980, 1240, 0.07, 'triangle', 0.05);
        noise(0.09, 2200, 900, 0.055, 'bandpass');
      },
      shuffle: function () {
        for (let i = 0; i < 9; i++) noise(0.075, 1900 + i * 140, 780, 0.05, 'bandpass', i * 0.055);
        tone(320, 520, 0.2, 'sine', 0.03, 0.1);
      },
      win: function () {
        [523, 659, 784, 1046].forEach(function (f, i) { tone(f, 0, 0.22, 'triangle', 0.115, i * 0.07); });
      },
      lose: function () {
        [392, 311, 247].forEach(function (f, i) { tone(f, f * 0.85, 0.26, 'sine', 0.11, i * 0.1); });
      },
      push: function () {
        tone(440, 440, 0.12, 'sine', 0.07);
        tone(660, 660, 0.12, 'sine', 0.055, 0.09);
      },
      bust: function () {
        noise(0.35, 900, 120, 0.22, 'lowpass');
        tone(210, 60, 0.34, 'sawtooth', 0.13);
      },
      blackjack: function () {
        [523, 659, 784, 1046, 1318, 1568].forEach(function (f, i) { tone(f, 0, 0.3, 'triangle', 0.12, i * 0.055); });
        noise(0.5, 4200, 600, 0.16, 'highpass', 0.05);
        tone(130, 70, 0.5, 'sine', 0.14, 0.02);
      },
      bonus: function () {
        [880, 1174, 1568, 2093].forEach(function (f, i) { tone(f, 0, 0.16, 'square', 0.07, i * 0.055); });
      },
      click: function () { tone(520, 640, 0.045, 'square', 0.055); },
      tick: function () { tone(1180, 1180, 0.03, 'square', 0.028); },
      close: function () {
        if (ctx) { try { ctx.close(); } catch (e) { } ctx = null; master = null; }
      }
    };
    return api;
  }

  /* ============================================================
     드로잉 헬퍼
     ============================================================ */
  function rr(ctx, x, y, w, h, r) {
    const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  }

  function glowText(ctx, text, x, y, size, color, opt) {
    opt = opt || {};
    ctx.save();
    ctx.textAlign = opt.align || 'center';
    ctx.textBaseline = opt.baseline || 'middle';
    ctx.font = (opt.weight || 900) + ' ' + size + 'px ' + (opt.font || '"Helvetica Neue", Pretendard, system-ui, sans-serif');
    if (opt.glow !== false) {
      ctx.shadowColor = opt.shadow || color;
      ctx.shadowBlur = opt.blur == null ? size * 0.45 : opt.blur;
    }
    if (opt.stroke) {
      ctx.lineWidth = Math.max(1, size * 0.07);
      ctx.strokeStyle = opt.stroke;
      ctx.lineJoin = 'round';
      ctx.strokeText(text, x, y);
    }
    ctx.fillStyle = opt.fill || color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  function pill(ctx, x, y, w, h, fill, stroke, r) {
    rr(ctx, x, y, w, h, r == null ? h / 2 : r);
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.2; ctx.stroke(); }
  }

  function paintFace(ctx, x, y, w, h, c) {
    const rad = Math.max(4, w * 0.13);
    rr(ctx, x, y, w, h, rad);
    const g = ctx.createLinearGradient(x, y, x + w * 0.5, y + h);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.5, '#f8f5ff');
    g.addColorStop(1, '#ded7ef');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    rr(ctx, x + 3, y + 3, w - 6, h - 6, Math.max(3, rad - 2));
    ctx.strokeStyle = 'rgba(135,105,190,0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    const suit = SUITS[c.s];
    const rl = rankLabel(c.r);
    const cx = x + w / 2;
    const face = c.r > 10;

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = suit.color;

    if (face) {
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.strokeStyle = '#d99b1f';
      ctx.lineWidth = Math.max(1.4, w * 0.03);
      ctx.beginPath();
      ctx.arc(cx, y + h * 0.38, w * 0.23, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }

    ctx.font = '900 ' + Math.round(h * (face ? 0.27 : 0.32)) + 'px "Helvetica Neue", system-ui, sans-serif';
    ctx.fillText(rl, cx, y + h * 0.37);
    ctx.font = Math.round(h * 0.22) + 'px system-ui, sans-serif';
    ctx.fillText(suit.g, cx, y + h * 0.64);
    ctx.restore();

    if (w > 52) {
      ctx.save();
      ctx.fillStyle = suit.color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '800 ' + Math.round(h * 0.155) + 'px system-ui, sans-serif';
      ctx.fillText(rl, x + w * 0.08, y + h * 0.055);
      ctx.font = Math.round(h * 0.12) + 'px system-ui, sans-serif';
      ctx.fillText(suit.g, x + w * 0.085, y + h * 0.055 + h * 0.15);
      ctx.restore();
    }
  }

  function paintBack(ctx, x, y, w, h) {
    const rad = Math.max(4, w * 0.13);
    rr(ctx, x, y, w, h, rad);
    const g = ctx.createLinearGradient(x, y, x + w, y + h);
    g.addColorStop(0, '#521a7d');
    g.addColorStop(0.5, '#28093f');
    g.addColorStop(1, '#41136b');
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    rr(ctx, x, y, w, h, rad);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255,77,157,0.28)';
    ctx.lineWidth = 1.1;
    for (let i = -h; i < w + h; i += 8) {
      ctx.beginPath();
      ctx.moveTo(x + i, y);
      ctx.lineTo(x + i + h, y + h);
      ctx.stroke();
    }
    const rg = ctx.createRadialGradient(x + w / 2, y + h * 0.42, 1, x + w / 2, y + h * 0.42, w * 0.85);
    rg.addColorStop(0, 'rgba(34,230,255,0.22)');
    rg.addColorStop(1, 'rgba(34,230,255,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, w, h);
    ctx.restore();

    rr(ctx, x + 1.6, y + 1.6, w - 3.2, h - 3.2, Math.max(3, rad - 1));
    ctx.strokeStyle = 'rgba(255,209,102,0.72)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.save();
    ctx.translate(x + w / 2, y + h / 2);
    ctx.strokeStyle = 'rgba(255,209,102,0.85)';
    ctx.lineWidth = Math.max(1.2, w * 0.028);
    ctx.beginPath();
    ctx.moveTo(0, -h * 0.17);
    ctx.lineTo(w * 0.19, 0);
    ctx.lineTo(0, h * 0.17);
    ctx.lineTo(-w * 0.19, 0);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,209,102,0.92)';
    ctx.font = '900 ' + Math.round(h * 0.14) + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('21', 0, h * 0.008);
    ctx.restore();
  }

  function paintCard(ctx, c, active) {
    const w = c.w;
    const h = c.h;
    let sx = 1;
    let showFace = false;
    if (c.faceUp) {
      const f = c.flip;
      if (f < 0.5) { sx = Math.max(0.05, 1 - f * 2); showFace = false; }
      else { sx = Math.max(0.05, (f - 0.5) * 2); showFace = true; }
    }
    const pop = 1 + (c.pop || 0) * 0.08;
    ctx.save();
    ctx.translate(c.px + w / 2, c.py + h / 2);
    ctx.scale(sx * c.scale * pop, c.scale * pop);
    ctx.translate(-w / 2, -h / 2);

    ctx.save();
    ctx.shadowColor = active ? 'rgba(255,209,102,0.85)' : 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = active ? 20 : Math.min(16, w * 0.25);
    ctx.shadowOffsetY = active ? 0 : 4;
    if (showFace) paintFace(ctx, 0, 0, w, h, c);
    else paintBack(ctx, 0, 0, w, h);
    ctx.restore();

    if (showFace && c.flip > 0.44 && c.flip < 0.62) {
      ctx.save();
      rr(ctx, 0, 0, w, h, Math.max(4, w * 0.13));
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 - Math.abs(c.flip - 0.53) * 5) + ')';
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function chipColor(v) {
    if (v >= 250) return '#ffd166';
    if (v >= 100) return '#ff4d9d';
    if (v >= 50) return '#22e6ff';
    return '#b46bff';
  }
  function chipLabel(v) {
    if (v >= 1000) return (v / 1000).toFixed(1).replace('.0', '') + 'k';
    return String(Math.round(v));
  }
  function betChips(bet) {
    const out = [];
    let left = bet;
    [250, 100, 50].forEach(function (v) {
      while (left >= v && out.length < 12) { out.push(v); left -= v; }
    });
    if (left > 0 && out.length < 12) out.push(left);
    return out;
  }

  function drawChip(ctx, x, y, r, color, label, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.beginPath();
    ctx.arc(x, y + Math.max(1.5, r * 0.12), r, 0, TAU);
    ctx.fillStyle = 'rgba(0,0,0,0.48)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fillStyle = color;
    ctx.fill();
    const sh = ctx.createRadialGradient(x - r * 0.42, y - r * 0.48, r * 0.08, x - r * 0.1, y - r * 0.1, r * 1.15);
    sh.addColorStop(0, 'rgba(255,255,255,0.72)');
    sh.addColorStop(0.42, 'rgba(255,255,255,0.12)');
    sh.addColorStop(1, 'rgba(0,0,0,0.16)');
    ctx.fillStyle = sh;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.92, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.88)';
    ctx.lineWidth = Math.max(1.2, r * 0.13);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, r * 0.64, 0, TAU);
    ctx.setLineDash([Math.max(2, r * 0.34), Math.max(2, r * 0.28)]);
    ctx.strokeStyle = 'rgba(0,0,0,0.32)';
    ctx.lineWidth = Math.max(1.4, r * 0.2);
    ctx.stroke();
    ctx.setLineDash([]);
    if (label && r > 9) {
      ctx.beginPath();
      ctx.arc(x, y, r * 0.56, 0, TAU);
      ctx.fillStyle = 'rgba(10,4,20,0.42)';
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.96)';
      ctx.font = '900 ' + Math.round(r * 0.72) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, x, y + 0.5);
    }
    ctx.restore();
  }

  /* ============================================================
     등록
     ============================================================ */
  GameLand.register({
    id: 'blackjack',
    title: '네온 블랙잭',
    icon: '🃏',
    genre: 'board',
    accent: '#ff4d9d',
    badge: '보드·카드',
    isNew: true,
    desc: '1,000칩으로 시작하는 하이롤러 21. HIT·STAND·DOUBLE·SPLIT에 연승 콤보 ×2.5, 5장 찰리까지 — 10라운드를 버텨라.',
    keywords: '블랙잭 blackjack 카지노 카드 21 하이롤러 베팅 칩 스플릿 더블 콤보 찰리',
    best: function (v) { return fmt(v) + '칩'; },
    bestBetter: function (v, cur) { return v > cur; },

    /* ---------------- 카드 프리뷰 ---------------- */
    preview: function (ctx, w, h, t) {
      ctx.save();
      const g = ctx.createLinearGradient(0, 0, w * 0.6, h);
      g.addColorStop(0, '#150829');
      g.addColorStop(0.55, '#25093f');
      g.addColorStop(1, '#0b0418');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);

      // 테이블 아치
      ctx.save();
      ctx.globalAlpha = 0.5;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(w * 0.5, h * 1.15, w * (0.42 + i * 0.16), h * (0.5 + i * 0.18), 0, 0, TAU);
        ctx.strokeStyle = i % 2 ? 'rgba(34,230,255,0.35)' : 'rgba(255,77,157,0.35)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();

      // 별가루
      for (let i = 0; i < 16; i++) {
        const sx = ((i * 61.7) % w);
        const sy = ((i * 37.3 + t * 14 * ((i % 3) + 1)) % h);
        ctx.fillStyle = 'rgba(200,230,255,' + (0.18 + (i % 3) * 0.14) + ')';
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }

      const cw = Math.min(w * 0.30, h * 0.44);
      const ch = cw * 1.42;
      const cy = h * 0.54;

      // 뒤집힌 카드
      ctx.save();
      ctx.translate(w * 0.66, cy);
      ctx.rotate(0.16 + Math.sin(t * 1.4) * 0.03);
      ctx.shadowColor = 'rgba(255,77,157,0.5)';
      ctx.shadowBlur = 18;
      ctx.translate(-cw / 2, -ch / 2);
      paintBack(ctx, 0, 0, cw, ch);
      ctx.restore();

      // 앞면 카드 (A♠)
      ctx.save();
      ctx.translate(w * 0.38, cy - h * 0.02);
      ctx.rotate(-0.14 + Math.sin(t * 1.1) * 0.025);
      ctx.shadowColor = 'rgba(34,230,255,0.5)';
      ctx.shadowBlur = 20;
      ctx.translate(-cw / 2, -ch / 2);
      ctx.save();
      ctx.shadowBlur = 0;
      paintFace(ctx, 0, 0, cw, ch, { r: 1, s: 0 });
      ctx.restore();
      ctx.restore();

      // '21' 반짝임
      const pulse = 0.62 + Math.sin(t * 2.6) * 0.18;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const rg = ctx.createRadialGradient(w * 0.5, h * 0.15, 1, w * 0.5, h * 0.15, h * 0.2);
      rg.addColorStop(0, 'rgba(255,209,102,' + pulse * 0.6 + ')');
      rg.addColorStop(1, 'rgba(255,209,102,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
      glowText(ctx, '21', w * 0.5, h * 0.15, Math.round(h * 0.15), 'rgba(255,231,160,' + pulse + ')', { blur: 20 });

      // 칩 스택
      const bx = w * 0.52;
      const by = h * 0.92;
      for (let i = 0; i < 4; i++) {
        drawChip(ctx, bx - 16 + (i % 2) * 4, by - i * 4.5, Math.max(6, h * 0.055), i % 2 ? '#22e6ff' : '#ffd166', '', 0.95);
      }
      drawChip(ctx, bx + 16, by - 2, Math.max(6, h * 0.05), '#ff4d9d', '', 0.95);

      ctx.restore();
    },

    /* ---------------- 실제 게임 ---------------- */
    create: function (root, api) {
      api = api || {};
      const synth = createSynth();
      const portal = function (name, arg) {
        try {
          const s = api.sfx;
          if (s && typeof s[name] === 'function') s[name](arg);
        } catch (e) { }
      };

      const CSS = [
        '#bjWrap{position:relative;width:100%;max-width:680px;margin:0 auto;height:100%;display:flex;flex-direction:column;background:#07030f;overflow:hidden;touch-action:manipulation;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;font-family:Pretendard,system-ui,-apple-system,sans-serif}',
        '#bjWrap .bj-cv{position:relative;flex:1 1 auto;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden}',
        '#bjWrap canvas{display:block;touch-action:manipulation}',
        '#bjWrap .bj-panel{flex:0 0 auto;display:flex;flex-direction:column;gap:6px;min-height:130px;padding:8px 10px calc(8px + env(safe-area-inset-bottom,0px));background:linear-gradient(180deg,#0f0722,#06030e);border-top:1px solid rgba(255,209,102,.22);box-shadow:0 -14px 34px rgba(0,0,0,.6)}',
        '#bjWrap .bj-info{display:flex;align-items:center;gap:10px;font:700 12px/1.1 Pretendard,system-ui,sans-serif;color:#a99bd2;white-space:nowrap}',
        '#bjWrap .bj-info b{color:#ffd166;font-size:13px;font-variant-numeric:tabular-nums}',
        '#bjWrap .bj-info .sp{flex:1 1 auto}',
        '#bjWrap .bj-info .mult{color:#ff6fae}',
        '#bjWrap .bj-hint{font:700 11.5px/1.25 Pretendard,system-ui,sans-serif;color:#8d7db8;min-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
        '#bjWrap .bj-rows{display:flex;flex-direction:column;gap:6px;margin-top:auto}',
        '#bjWrap .bj-row{display:flex;gap:6px}',
        '#bjWrap .bj-row[hidden]{display:none}',
        '#bjWrap .bj-btn{flex:1 1 0;min-width:0;min-height:52px;padding:6px 4px;border-radius:14px;border:1.5px solid rgba(255,209,102,.42);background:linear-gradient(180deg,#1d1136,#120a24);color:#f2e9ff;font:800 15px/1.15 Pretendard,system-ui,sans-serif;cursor:pointer;touch-action:manipulation;overflow:hidden;text-overflow:ellipsis;box-shadow:0 0 14px rgba(255,77,157,.14),inset 0 0 12px rgba(34,230,255,.07);transition:transform .07s ease,filter .15s}',
        '#bjWrap .bj-btn:active{transform:scale(.955)}',
        '#bjWrap .bj-btn:disabled{opacity:.34;filter:grayscale(.35)}',
        '#bjWrap .bj-btn small{display:block;margin-top:4px;font:700 9.5px/1 Pretendard,system-ui,sans-serif;letter-spacing:.6px;opacity:.62}',
        '#bjWrap .bj-btn.is-primary{border-color:rgba(255,209,102,.95);background:linear-gradient(180deg,#ffe9a8,#ffc542);color:#180b02;box-shadow:0 0 20px rgba(255,209,102,.5)}',
        '#bjWrap .bj-btn.is-primary small{opacity:.55}',
        '#bjWrap .bj-btn.is-hit{border-color:rgba(92,255,157,.62);box-shadow:0 0 14px rgba(92,255,157,.2)}',
        '#bjWrap .bj-btn.is-stand{border-color:rgba(34,230,255,.62);box-shadow:0 0 14px rgba(34,230,255,.18)}',
        '#bjWrap .bj-btn.is-double{border-color:rgba(255,209,102,.75)}',
        '#bjWrap .bj-btn.is-split{border-color:rgba(180,107,255,.72);box-shadow:0 0 14px rgba(180,107,255,.2)}',
        '#bjWrap .bj-btn.is-chip{flex:0 0 auto;min-width:58px;font-size:14px}',
        '#bjWrap .bj-btn.grow{flex:1.7 1 0}',
        '@media (max-width:360px){#bjWrap .bj-btn{font-size:13px;min-height:48px}#bjWrap .bj-btn.is-chip{min-width:50px;font-size:12.5px}}'
      ].join('\n');

      /* ---------------- DOM ---------------- */
      const wrap = document.createElement('div');
      wrap.id = 'bjWrap';
      const styleEl = document.createElement('style');
      styleEl.textContent = CSS;
      wrap.appendChild(styleEl);

      const cvBox = document.createElement('div');
      cvBox.className = 'bj-cv';
      const canvas = document.createElement('canvas');
      cvBox.appendChild(canvas);
      wrap.appendChild(cvBox);

      const panel = document.createElement('div');
      panel.className = 'bj-panel';
      panel.innerHTML = [
        '<div class="bj-info">',
        '  <span>칩 <b id="bjChips">1,000</b></span>',
        '  <span id="bjBetLbl">베팅 0</span>',
        '  <span class="sp"></span>',
        '  <span class="mult" id="bjMultLbl">×1.00</span>',
        '</div>',
        '<div class="bj-hint" id="bjHint">1,000칩으로 시작 · 10라운드 하이롤러</div>',
        '<div class="bj-rows">',
        '  <div class="bj-row" id="bjBetRow">',
        '    <button type="button" class="bj-btn is-chip" data-bet="50">+50</button>',
        '    <button type="button" class="bj-btn is-chip" data-bet="100">+100</button>',
        '    <button type="button" class="bj-btn is-chip" data-bet="250">+250</button>',
        '    <button type="button" class="bj-btn is-chip" data-bet="all">ALL-IN</button>',
        '  </div>',
        '  <div class="bj-row" id="bjBetRow2">',
        '    <button type="button" class="bj-btn" id="bjClear">초기화</button>',
        '    <button type="button" class="bj-btn is-primary grow" id="bjDeal">딜 하기<small>SPACE</small></button>',
        '  </div>',
        '  <div class="bj-row" id="bjActRow" hidden>',
        '    <button type="button" class="bj-btn is-hit" id="bjHit">HIT<small>H</small></button>',
        '    <button type="button" class="bj-btn is-stand" id="bjStand">STAND<small>S</small></button>',
        '    <button type="button" class="bj-btn is-double" id="bjDouble">DOUBLE<small>D</small></button>',
        '    <button type="button" class="bj-btn is-split" id="bjSplit">SPLIT<small>A</small></button>',
        '  </div>',
        '  <div class="bj-row" id="bjNextRow" hidden>',
        '    <button type="button" class="bj-btn is-primary" id="bjNext">다음 라운드 ▶<small>SPACE</small></button>',
        '  </div>',
        '  <div class="bj-row" id="bjStartRow">',
        '    <button type="button" class="bj-btn is-primary" id="bjStart">🃏 게임 시작<small>SPACE</small></button>',
        '  </div>',
        '</div>'
      ].join('');
      wrap.appendChild(panel);
      root.appendChild(wrap);

      const ctx = canvas.getContext('2d');
      const el = {
        chips: panel.querySelector('#bjChips'),
        bet: panel.querySelector('#bjBetLbl'),
        mult: panel.querySelector('#bjMultLbl'),
        hint: panel.querySelector('#bjHint'),
        betRow: panel.querySelector('#bjBetRow'),
        betRow2: panel.querySelector('#bjBetRow2'),
        actRow: panel.querySelector('#bjActRow'),
        nextRow: panel.querySelector('#bjNextRow'),
        startRow: panel.querySelector('#bjStartRow'),
        clear: panel.querySelector('#bjClear'),
        deal: panel.querySelector('#bjDeal'),
        hit: panel.querySelector('#bjHit'),
        stand: panel.querySelector('#bjStand'),
        dbl: panel.querySelector('#bjDouble'),
        split: panel.querySelector('#bjSplit'),
        next: panel.querySelector('#bjNext'),
        start: panel.querySelector('#bjStart')
      };

      let scale = 1;
      let dpr = 1;

      function resize() {
        const rw = cvBox.clientWidth || root.clientWidth || window.innerWidth;
        const rh = cvBox.clientHeight || root.clientHeight || window.innerHeight;
        if (rw < 2 || rh < 2) return;
        scale = Math.min(rw / W, rh / H);
        dpr = Math.min(window.devicePixelRatio || 1, 2);
        canvas.style.width = Math.floor(W * scale) + 'px';
        canvas.style.height = Math.floor(H * scale) + 'px';
        canvas.width = Math.round(W * scale * dpr);
        canvas.height = Math.round(H * scale * dpr);
      }
      resize();

      /* ---------------- 상태 ---------------- */
      let S = freshState('title');
      let rafId = 0;
      let lastT = 0;
      let paused = false;
      let destroyed = false;

      function freshState(phase) {
        return {
          chips: START_CHIPS,
          bet: 0,
          round: 1,
          hands: [],
          active: 0,
          dealer: { cards: [] },
          shoe: makeShoe(6),
          uid: 0,
          combo: 0,
          mult: 1,
          mission: null,
          missionDone: false,
          missionHit: false,
          phase: phase,
          busy: false,
          over: false,
          overReason: '',
          finalChips: 0,
          coinsEarned: 0,
          newBest: false,
          roundNet: 0,
          roundsPlayed: 0,
          wins: 0,
          losses: 0,
          pushes: 0,
          blackjacks: 0,
          maxCombo: 0,
          totalChipsWon: 0,
          timers: [],
          particles: [],
          rings: [],
          floaters: [],
          flying: [],
          announce: null,
          shake: 0,
          flash: 0,
          flashColor: '#ffffff',
          betPulse: 0,
          chipFx: 0,
          time: 0
        };
      }

      function newHand(bet) {
        return {
          cards: [], bet: bet, done: false, result: null, payout: 0, net: 0,
          doubled: false, fromSplit: false, splitAces: false, charlie: false, bust: false
        };
      }

      /* ---------------- 스케줄러 ---------------- */
      function after(sec, fn) {
        S.timers.push({ t: sec, fn: fn });
      }

      function clearTimers() {
        S.timers.length = 0;
      }

      /* ---------------- 연출 ---------------- */
      function burst(x, y, n, colors, speed, size, grav) {
        for (let i = 0; i < n; i++) {
          const a = Math.random() * TAU;
          const sp = rand(speed * 0.25, speed);
          S.particles.push({
            x: x, y: y,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - rand(0, speed * 0.25),
            life: 0,
            max: rand(0.5, 0.98),
            size: rand(size * 0.5, size * 1.4),
            color: colors[Math.floor(Math.random() * colors.length)],
            grav: grav == null ? 520 : grav,
            shape: Math.random() < 0.3 ? 'spark' : 'dot'
          });
        }
        if (S.particles.length > 700) S.particles.splice(0, S.particles.length - 700);
      }

      function ring(x, y, color, maxR, width) {
        S.rings.push({ x: x, y: y, r: 8, maxR: maxR || 140, life: 0, ttl: 0.55, color: color, width: width || 3 });
      }

      function floater(x, y, text, color, size) {
        S.floaters.push({ x: x, y: y, text: text, color: color, size: size || 22, life: 0, ttl: 1.15, vy: -64 });
      }

      function announce(text, sub, color, life, size) {
        S.announce = { text: text, sub: sub || '', color: color || COL.gold, t: 0, life: life || 1.2, size: size || 46 };
      }

      function shake(mag) {
        S.shake = Math.max(S.shake, mag);
      }

      function flash(color, v) {
        S.flashColor = color || '#ffffff';
        S.flash = Math.max(S.flash, v == null ? 0.6 : v);
      }

      function goldStorm(big) {
        const n = Math.round((big ? 110 : 46) * 2.5 * 0.55);
        burst(W / 2, 330, n, [COL.gold, '#fff3c4', COL.pink, '#ffb3dd'], big ? 620 : 380, big ? 5 : 3.4, big ? 420 : 620);
        ring(W / 2, 330, COL.gold, big ? 260 : 140, big ? 6 : 3);
        if (big) ring(W / 2, 330, COL.pink, 200, 4);
        shake(big ? 16 : 7);
        flash(COL.gold, big ? 0.72 : 0.28);
      }

      /* ---------------- 카드 조작 ---------------- */
      function drawFromShoe() {
        if (!S.shoe.length) S.shoe = makeShoe(6);
        const base = S.shoe.shift();
        return {
          r: base.r, s: base.s, uid: ++S.uid,
          px: DECK.x + DECK.w / 2 - CW / 2 + rand(-4, 4),
          py: DECK.y + rand(-4, 4),
          tx: 0, ty: 0, w: CW, h: CH, scale: 1,
          faceUp: false, flip: 0, flipOn: false, pop: 0
        };
      }

      function layoutAll() {
        const dn = S.dealer.cards.length;
        if (dn) {
          const step = dn > 4 ? 40 : 46;
          const total = CW + Math.max(0, dn - 1) * step;
          const x0 = W / 2 - total / 2;
          S.dealer.cards.forEach(function (c, i) {
            c.w = CW; c.h = CH; c.scale = 1;
            c.tx = x0 + i * step; c.ty = DEALER_Y;
          });
        }
        const nHands = S.hands.length;
        if (!nHands) return;
        if (nHands === 1) {
          const h = S.hands[0];
          const cnt = h.cards.length;
          const step = 46;
          const total = CW + Math.max(0, cnt - 1) * step;
          const x0 = W / 2 - total / 2;
          h.cards.forEach(function (c, i) {
            c.w = CW; c.h = CH; c.scale = 1;
            c.tx = x0 + i * step; c.ty = PLAYER_Y;
          });
          h.cx = W / 2; h.cy = PLAYER_Y; h.cw = CW; h.ch = CH;
        } else {
          const cw = 54;
          const ch = 78;
          S.hands.forEach(function (h, hi) {
            const cx = hi === 0 ? W * 0.29 : W * 0.71;
            const cnt = h.cards.length;
            const step = 38;
            const total = cw + Math.max(0, cnt - 1) * step;
            const x0 = cx - total / 2;
            h.cards.forEach(function (c, i) {
              c.w = cw; c.h = ch; c.scale = 1;
              c.tx = x0 + i * step; c.ty = 542;
            });
            h.cx = cx; h.cy = 542; h.cw = cw; h.ch = ch;
          });
        }
      }

      function addCardTo(hand, faceUp) {
        const c = drawFromShoe();
        hand.cards.push(c);
        layoutAll();
        if (faceUp) {
          after(0.13, function () {
            c.faceUp = true;
            c.flipOn = true;
            synth.card();
          });
        }
        return c;
      }

      function addCardToDealer(faceUp) {
        const c = drawFromShoe();
        S.dealer.cards.push(c);
        layoutAll();
        if (faceUp) {
          after(0.13, function () {
            c.faceUp = true;
            c.flipOn = true;
            synth.card();
          });
        }
        return c;
      }

      function revealHole() {
        const c = S.dealer.cards[1];
        if (c && !c.faceUp) {
          c.faceUp = true;
          c.flip = 0;
          c.flipOn = true;
          c.pop = 1;
          synth.card();
          ring(c.px + c.w / 2, c.py + c.h / 2, COL.gold, 90, 2);
        }
      }

      /* ---------------- 패널 ---------------- */
      function updatePanel() {
        const ph = S.phase;
        el.chips.textContent = fmt(S.chips);
        el.bet.textContent = '베팅 ' + fmt(S.bet);
        el.mult.textContent = '×' + S.mult.toFixed(2);
        el.betRow.hidden = ph !== 'bet';
        el.betRow2.hidden = ph !== 'bet';
        el.actRow.hidden = !(ph === 'player' || ph === 'dealer' || ph === 'resolve');
        el.nextRow.hidden = ph !== 'result';
        el.startRow.hidden = !(ph === 'title' || ph === 'over');

        el.deal.disabled = !(ph === 'bet' && S.bet > 0 && S.bet <= S.chips && !S.busy);
        el.clear.disabled = !(ph === 'bet' && S.bet > 0 && !S.busy);
        Array.prototype.forEach.call(el.betRow.querySelectorAll('button'), function (b) {
          b.disabled = !(ph === 'bet' && !S.busy && S.chips > 0);
        });
        el.hit.disabled = !canHit();
        el.stand.disabled = !canStand();
        el.dbl.disabled = !canDouble();
        el.split.disabled = !canSplit();
        el.start.textContent = '';
        el.start.innerHTML = (ph === 'over' ? '↻ 다시하기' : '🃏 게임 시작') + '<small>SPACE</small>';
        el.next.disabled = !!S.busy;

        // 하단 힌트 라인
        let hint = '';
        if (ph === 'title') hint = '1,000칩 · 10라운드 하이롤러 · 블랙잭 3:2 · 5장 찰리';
        else if (ph === 'bet') hint = '칩을 눌러 베팅하세요 (최소 50) · ALL-IN으로 전부'; 
        else if (ph === 'deal') hint = '카드를 나누는 중…';
        else if (ph === 'player') {
          const h = activeHand();
          const dv = handValue(S.dealer.cards);
          const hidden = S.dealer.cards.length > 1 && !S.dealer.cards[1].faceUp;
          if (h) {
            const v = handValue(h.cards);
            hint = '내 패 ' + v.total + (v.soft ? ' (Soft)' : '') + ' · 딜러 ' + (hidden ? rankValue(S.dealer.cards[0].r) + ' + ?' : dv.total) + (S.hands.length > 1 ? ' · ' + (S.active === 0 ? 'HAND 1' : 'HAND 2') : '');
          }
        } else if (ph === 'dealer') hint = '딜러 차례 · 17에서 스탠드';
        else if (ph === 'resolve') hint = '정산 중…';
        else if (ph === 'result') hint = '라운드 ' + S.round + ' 정산 ' + (S.roundNet >= 0 ? '+' : '') + fmt(S.roundNet) + ' · 다음 라운드로';
        else if (ph === 'over') hint = '최종 칩 ' + fmt(S.finalChips) + ' · 획득 코인 +' + S.coinsEarned;
        if (el.hint && el.hint.textContent !== hint) el.hint.textContent = hint;
        if (ph === 'over') {
          el.next.innerHTML = '다음 라운드 ▶<small>SPACE</small>';
        }
        if (ph === 'result') {
          const last = S.round >= MAX_ROUNDS;
          el.next.innerHTML = (last ? '결과 보기 ▶' : '다음 라운드 ▶') + '<small>SPACE</small>';
        }
      }

      function setPhase(p) {
        S.phase = p;
        updatePanel();
      }

      /* ---------------- 규칙 ---------------- */
      function activeHand() {
        return S.hands[S.active] || null;
      }
      function canHit() {
        const h = activeHand();
        if (!h) return false;
        return S.phase === 'player' && !S.busy && !h.done && !h.splitAces && handValue(h.cards).total < 21;
      }
      function canStand() {
        const h = activeHand();
        return !!h && S.phase === 'player' && !S.busy && !h.done;
      }
      function canDouble() {
        const h = activeHand();
        if (!h) return false;
        return S.phase === 'player' && !S.busy && !h.done && !h.splitAces &&
          h.cards.length === 2 && S.chips >= h.bet && handValue(h.cards).total <= 21;
      }
      function canSplit() {
        const h = S.hands[0];
        if (!h || S.hands.length !== 1) return false;
        return S.phase === 'player' && !S.busy && h.cards.length === 2 &&
          rankValue(h.cards[0].r) === rankValue(h.cards[1].r) && S.chips >= h.bet;
      }

      /* ---------------- 베팅 ---------------- */
      function flyChip(value) {
        const colors = [chipColor(value)];
        const fromX = rand(W * 0.32, W * 0.68);
        S.flying.push({
          x: fromX, y: H + 30, fromX: fromX, fromY: H + 30,
          toX: BET_X + rand(-3, 3), toY: BET_Y - 6 - rand(0, 7),
          t: 0, dur: 0.42, value: value, color: colors[0], r: 13
        });
        S.betPulse = 1;
      }

      function addBet(v) {
        if (S.phase !== 'bet' || S.busy) return;
        if (S.chips <= 0) return;
        const add = Math.min(v, S.chips - S.bet);
        if (add <= 0) { synth.tick(); return; }
        S.bet += add;
        flyChip(add);
        synth.chip();
        portal('tap');
        updatePanel();
      }

      function allIn() {
        if (S.phase !== 'bet' || S.busy) return;
        const add = S.chips - S.bet;
        if (add <= 0) { synth.tick(); return; }
        S.bet = S.chips;
        flyChip(add);
        synth.chip();
        synth.stack();
        announce('ALL-IN', '전부 겁니다', COL.pink, 0.9, 34);
        portal('power');
        updatePanel();
      }

      function clearBet() {
        if (S.phase !== 'bet' || S.busy || S.bet <= 0) return;
        S.bet = 0;
        synth.click();
        portal('click');
        updatePanel();
      }

      /* ---------------- 흐름 ---------------- */
      function pickMission() {
        const m = MISSIONS[Math.floor(Math.random() * MISSIONS.length)];
        return m;
      }

      function startGame() {
        S = freshState('bet');
        S.shoe = makeShoe(6);
        S.mission = pickMission();
        try { if (typeof api.addPlay === 'function') api.addPlay(); } catch (e) { }
        synth.ensure();
        synth.shuffle();
        portal('click');
        announce('GOOD LUCK', '베팅하고 딜 하기', COL.gold, 1.3, 38);
        ring(W / 2, 400, COL.cyan, 220, 2);
        updatePanel();
      }

      function placeBet() {
        if (S.phase !== 'bet' || S.busy) return;
        if (S.bet <= 0) { synth.tick(); announce('먼저 베팅!', '칩을 눌러 베팅하세요', COL.cyan, 1.0, 30); return; }
        if (S.bet > S.chips) S.bet = S.chips;
        S.busy = true;
        S.chips -= S.bet;
        S.chipFx = 1;
        S.hands = [newHand(S.bet)];
        S.dealer.cards = [];
        S.active = 0;
        S.roundNet = 0;
        S.missionDone = false;
        S.missionHit = false;
        if (!S.mission) S.mission = pickMission();
        setPhase('deal');
        synth.shuffle();
        portal('click');
        flyChip(S.bet / 2);
        announce('DEAL', 'ROUND ' + S.round, COL.cyan, 0.8, 34);

        after(0.10, function () { addCardTo(S.hands[0], true); });
        after(0.40, function () { addCardToDealer(true); });
        after(0.72, function () { addCardTo(S.hands[0], true); });
        after(1.02, function () { addCardToDealer(false); });
        after(1.48, afterDeal);
      }

      function afterDeal() {
        const h = S.hands[0];
        const pv = handValue(h.cards);
        const dv = handValue(S.dealer.cards);
        const dBJ = S.dealer.cards.length === 2 && dv.total === 21;
        synth.ensure();

        if (pv.blackjack) {
          S.blackjacks++;
          announce('BLACKJACK!', '3:2 PAYOUT · ×2.5 NEON BLAST', COL.gold, 1.8, 50);
          goldStorm(true);
          synth.blackjack();
          portal('power');
          portal('combo', 6);
          after(1.1, function () { S.busy = false; dealerTurn(); });
          return;
        }
        if (dBJ) {
          announce('DEALER BLACKJACK', '딜러가 21!', COL.red, 1.4, 36);
          shake(8);
          synth.bust();
          after(0.9, function () { S.busy = false; dealerTurn(); });
          return;
        }
        S.busy = false;
        setPhase('player');
        if (pv.total === 21) {
          announce('21!', '자동 스탠드', COL.cyan, 0.9);
          h.done = true;
          after(0.8, advance);
        } else {
          announce('YOUR TURN', pv.soft ? 'Soft ' + pv.total : 'HIT 또는 STAND', 'rgba(214,204,255,0.95)', 1.1, 32);
        }
        updatePanel();
      }

      function doHit() {
        if (!canHit()) return;
        const h = activeHand();
        S.busy = true;
        updatePanel();
        synth.deal();
        addCardTo(h, true);
        after(0.34, function () {
          const v = handValue(h.cards);
          if (v.bust) {
            h.done = true; h.bust = true;
            S.busy = false;
            announce('BUST!', v.total + ' — 21 초과', COL.red, 1.1, 48);
            burst(h.cx, h.cy + 30, 40, [COL.red, '#ff9db3', COL.pink], 380, 3.4, 700);
            shake(9);
            synth.bust();
            portal('lose');
            updatePanel();
            after(0.85, advance);
            return;
          }
          if (h.cards.length >= 5) {
            h.done = true; h.charlie = true;
            S.busy = false;
            announce('5-CARD CHARLIE!', '5장 보너스 승리', COL.gold, 1.4, 40);
            goldStorm(false);
            synth.bonus();
            portal('power');
            updatePanel();
            after(1.0, advance);
            return;
          }
          if (v.total === 21) {
            h.done = true;
            S.busy = false;
            announce('21!', '자동 스탠드', COL.cyan, 0.9);
            synth.bonus();
            updatePanel();
            after(0.7, advance);
            return;
          }
          S.busy = false;
          synth.tick();
          updatePanel();
        });
      }

      function doStand() {
        if (!canStand()) return;
        const h = activeHand();
        h.done = true;
        S.busy = false;
        synth.click();
        portal('tap');
        updatePanel();
        after(0.25, advance);
      }

      function doDouble() {
        if (!canDouble()) return;
        const h = activeHand();
        S.busy = true;
        S.chips -= h.bet;
        h.bet *= 2;
        h.doubled = true;
        flyChip(h.bet / 2);
        synth.chip();
        synth.stack();
        announce('DOUBLE DOWN', '베팅 2배 · ' + fmt(h.bet), COL.gold, 1.0, 34);
        updatePanel();
        addCardTo(h, true);
        after(0.46, function () {
          const v = handValue(h.cards);
          h.done = true;
          if (v.bust) {
            h.bust = true;
            announce('BUST!', v.total + ' — 더블 실패', COL.red, 1.1, 44);
            synth.bust();
            shake(9);
            portal('lose');
          } else if (v.total === 21) {
            announce('21!', '더블 성공', COL.cyan, 0.9);
            synth.bonus();
          }
          S.busy = false;
          updatePanel();
          after(0.75, advance);
        });
      }

      function doSplit() {
        if (!canSplit()) return;
        const h = S.hands[0];
        S.busy = true;
        S.chips -= h.bet;
        const moved = h.cards.pop();
        const nh = newHand(h.bet);
        nh.cards.push(moved);
        h.fromSplit = true;
        nh.fromSplit = true;
        S.hands.push(nh);
        S.active = 0;
        layoutAll();
        flyChip(h.bet);
        synth.chip();
        synth.stack();
        announce('SPLIT!', '두 핸드로 나눠요', COL.violet, 1.1, 40);
        portal('power');
        updatePanel();

        after(0.24, function () { addCardTo(h, true); });
        after(0.52, function () { addCardTo(nh, true); });
        after(0.90, function () {
          const aceSplit = h.cards[0] && h.cards[0].r === 1;
          if (aceSplit) {
            h.splitAces = true; nh.splitAces = true;
            h.done = true; nh.done = true;
            announce('SPLIT ACE', '에이스는 한 장씩', COL.cyan, 1.0, 34);
            S.busy = false;
            updatePanel();
            after(0.85, advance);
            return;
          }
          if (handValue(h.cards).total === 21) h.done = true;
          if (handValue(nh.cards).total === 21) nh.done = true;
          S.busy = false;
          S.active = 0;
          setPhase('player');
          updatePanel();
          if (h.done && nh.done) after(0.4, advance);
          else if (h.done) after(0.3, advance);
        });
      }

      function advance() {
        S.busy = false;
        for (let i = 0; i < S.hands.length; i++) {
          if (!S.hands[i].done) {
            S.active = i;
            setPhase('player');
            updatePanel();
            return;
          }
        }
        dealerTurn();
      }

      function dealerTurn() {
        if (S.phase === 'dealer' || S.phase === 'resolve') return;
        setPhase('dealer');
        S.busy = false;
        const alive = S.hands.some(function (h) { return !h.bust && !h.charlie; });
        if (!alive) {
          after(0.55, function () { revealHole(); after(0.55, resolveRound); });
          return;
        }
        revealHole();
        after(0.85, dealerStep);
      }

      function dealerStep() {
        const dv = handValue(S.dealer.cards);
        if (dv.total < 17) {
          if (S.dealer.cards.length >= 8) { after(0.3, resolveRound); return; }
          addCardToDealer(true);
          synth.deal();
          after(0.62, dealerStep);
          return;
        }
        announce('DEALER STANDS', dv.total + (dv.soft ? ' (Soft)' : '') + ' · 17 스탠드', 'rgba(196,220,255,0.95)', 0.9, 30);
        after(0.75, resolveRound);
      }

      function resolveRound() {
        if (S.phase === 'resolve' || S.phase === 'result' || S.phase === 'over') return;
        setPhase('resolve');
        const dv = handValue(S.dealer.cards);
        const dBJ = S.dealer.cards.length === 2 && dv.total === 21;
        let net = 0;
        let anyWin = false;
        let anyLose = false;
        let anyPush = false;
        let anyBJ = false;
        let anyCharlie = false;

        S.hands.forEach(function (h) {
          const v = handValue(h.cards);
          const bet = h.bet;
          let res = 'lose';
          let payout = 0;
          if (h.charlie) {
            res = 'charlie';
            payout = bet + Math.round(bet * 1.5 * S.mult);
          } else if (v.bust) {
            res = 'lose';
          } else if (v.blackjack && !h.fromSplit) {
            if (dBJ) { res = 'push'; payout = bet; }
            else { res = 'blackjack'; payout = bet + Math.round(bet * 1.5 * S.mult); }
          } else if (dBJ) {
            res = 'lose';
          } else if (dv.bust) {
            res = 'win'; payout = bet + Math.round(bet * S.mult);
          } else if (v.total > dv.total) {
            res = 'win'; payout = bet + Math.round(bet * S.mult);
          } else if (v.total < dv.total) {
            res = 'lose';
          } else {
            res = 'push'; payout = bet;
          }
          h.result = res;
          h.payout = payout;
          h.net = payout - bet;
          S.chips += payout;
          net += payout - bet;
          if (res === 'win' || res === 'blackjack' || res === 'charlie') anyWin = true;
          if (res === 'lose') anyLose = true;
          if (res === 'push') anyPush = true;
          if (res === 'blackjack') anyBJ = true;
          if (res === 'charlie') anyCharlie = true;
        });

        S.roundNet = net;
        S.roundsPlayed++;
        if (net > 0) { S.wins++; S.totalChipsWon += net; }
        else if (net < 0) S.losses++;
        else S.pushes++;

        if (net > 0) S.combo += 1;
        else if (net < 0) S.combo = 0;
        S.maxCombo = Math.max(S.maxCombo, S.combo);
        S.mult = clamp(1 + 0.25 * S.combo, 1, 2.5);

        checkMission();

        if (anyBJ) {
          announce('BLACKJACK!', '3:2 · ×' + S.mult.toFixed(2), COL.gold, 1.7, 46);
          goldStorm(true);
          synth.blackjack();
        } else if (anyCharlie) {
          announce('5-CARD CHARLIE!', '보너스 승리', COL.gold, 1.4, 40);
          goldStorm(false);
          synth.bonus();
        } else if (net > 0) {
          announce('YOU WIN', '+' + fmt(net) + (S.mult > 1 ? ' · ×' + S.mult.toFixed(2) : ''), COL.green, 1.3, 44);
          burst(W / 2, 380, 46, [COL.green, '#c6ffe4', COL.cyan], 340, 3.2, 520);
          ring(W / 2, 380, COL.green, 150, 3);
          synth.win();
          portal('win');
          if (S.combo >= 2) portal('combo', Math.min(8, S.combo));
        } else if (net < 0) {
          announce(dv.bust ? 'DEALER BUST' : 'DEALER WINS', '-' + fmt(-net), COL.red, 1.3, 40);
          shake(6);
          synth.lose();
          portal('lose');
        } else {
          announce('PUSH', '베팅 반환', COL.cyan, 1.2, 40);
          synth.push();
          portal('tap');
        }

        if (net !== 0) {
          floater(W / 2, 700, (net > 0 ? '+' : '') + fmt(net), net > 0 ? COL.green : COL.red, 26);
        }

        after(1.35, finishRound);
      }

      function checkMission() {
        const m = S.mission;
        if (!m || S.missionDone) return;
        let ok = false;
        const hs = S.hands;
        if (m.id === 'charlie') ok = hs.some(function (h) { return h.charlie; });
        else if (m.id === 'blackjack') ok = hs.some(function (h) { return h.result === 'blackjack'; });
        else if (m.id === 'double') ok = hs.some(function (h) { return h.doubled && (h.result === 'win' || h.result === 'blackjack' || h.result === 'charlie'); });
        else if (m.id === 'split') ok = hs.length === 2 && hs.every(function (h) { return h.result === 'win' || h.result === 'blackjack' || h.result === 'charlie'; });
        else if (m.id === 'twentyone') ok = hs.some(function (h) { return !h.blackjack && !h.charlie && !h.bust && h.result === 'win' && handValue(h.cards).total === 21; });
        if (!ok) return;
        S.missionDone = true;
        S.missionHit = true;
        S.chips += m.bonus;
        S.roundNet += m.bonus;
        after(0.5, function () {
          announce('LUCKY!', m.name + ' +' + m.bonus, COL.gold, 1.3, 34);
          floater(W / 2, 640, '+' + m.bonus + ' LUCKY', COL.gold, 22);
          burst(W / 2, 330, 34, [COL.gold, '#fff0b8', COL.violet], 300, 3, 420);
          synth.bonus();
          portal('power');
        });
      }

      function finishRound() {
        if (S.over) return;
        S.busy = false;
        if (S.chips <= 0) { gameOver('칩을 모두 잃었어요'); return; }
        if (S.round >= MAX_ROUNDS) { gameOver('10라운드 하이롤러 완주!'); return; }
        setPhase('result');
        updatePanel();
      }

      function nextRound() {
        if (S.phase !== 'result' || S.busy) return;
        if (S.round >= MAX_ROUNDS || S.chips <= 0) { gameOver(S.chips <= 0 ? '칩을 모두 잃었어요' : '10라운드 하이롤러 완주!'); return; }
        S.round += 1;
        if (S.shoe.length < 60) S.shoe = makeShoe(6);
        S.bet = 0;
        S.hands = [];
        S.dealer.cards = [];
        S.active = 0;
        S.roundNet = 0;
        S.mission = pickMission();
        S.missionDone = false;
        S.missionHit = false;
        S.announce = null;
        setPhase('bet');
        synth.shuffle();
        announce('ROUND ' + S.round, 'HIGH ROLLER ' + S.round + ' / ' + MAX_ROUNDS, COL.gold, 1.1, 36);
        updatePanel();
      }

      function gameOver(reason) {
        if (S.over) return;
        S.over = true;
        S.overReason = reason;
        S.finalChips = S.chips;
        S.busy = false;
        const prev = (function () { try { return api.getBest ? (api.getBest() || 0) : 0; } catch (e) { return 0; } })();
        S.newBest = S.finalChips > prev;
        try { if (typeof api.setBest === 'function') api.setBest(S.finalChips); } catch (e) { }
        S.coinsEarned = clamp(Math.round(S.finalChips / 100), 2, 40);
        try {
          if (typeof api.addCoins === 'function') api.addCoins(Math.min(40, S.coinsEarned), '네온 블랙잭 점수');
        } catch (e) { }
        setPhase('over');
        if (S.finalChips > 0) { synth.win(); goldStorm(false); portal('win'); }
        else { synth.lose(); shake(10); portal('lose'); }
        updatePanel();
      }

      /* ---------------- 입력 ---------------- */
      function bind() {
        Array.prototype.forEach.call(el.betRow.querySelectorAll('button'), function (b) {
          b.addEventListener('click', function () {
            const v = b.getAttribute('data-bet');
            synth.ensure();
            if (v === 'all') allIn(); else addBet(parseInt(v, 10));
          });
        });
        el.clear.addEventListener('click', clearBet);
        el.deal.addEventListener('click', function () { synth.ensure(); placeBet(); });
        el.hit.addEventListener('click', doHit);
        el.stand.addEventListener('click', doStand);
        el.dbl.addEventListener('click', doDouble);
        el.split.addEventListener('click', doSplit);
        el.next.addEventListener('click', nextRound);
        el.start.addEventListener('click', startGame);
      }
      bind();

      function isTypingTarget() {
        const a = document.activeElement;
        if (!a) return false;
        const tag = a.tagName;
        return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || a.isContentEditable;
      }

      function onKeyDown(e) {
        if (isTypingTarget()) return;
        const code = e.code;
        const ph = S.phase;
        if (code === 'Space' || code === 'Enter') {
          e.preventDefault();
          synth.ensure();
          if (ph === 'title' || ph === 'over') startGame();
          else if (ph === 'bet') placeBet();
          else if (ph === 'result') nextRound();
          return;
        }
        if (code === 'KeyH') { e.preventDefault(); doHit(); }
        else if (code === 'KeyS') { e.preventDefault(); doStand(); }
        else if (code === 'KeyD') { e.preventDefault(); doDouble(); }
        else if (code === 'KeyA' || code === 'KeyP') { e.preventDefault(); doSplit(); }
        else if (code === 'ArrowUp') { e.preventDefault(); if (ph === 'bet') addBet(50); }
        else if (code === 'ArrowDown') { e.preventDefault(); if (ph === 'bet') clearBet(); }
      }

      function onPointerDown(e) {
        synth.ensure();
        if (S.phase === 'title' || S.phase === 'over') { startGame(); return; }
        if (S.phase === 'bet') { placeBet(); return; }
        if (S.phase === 'result') { nextRound(); }
      }

      function onContext(e) { e.preventDefault(); }
      function onVisibility() { if (document.hidden) paused = true; else paused = false; }
      function onBlur() { }

      canvas.addEventListener('pointerdown', onPointerDown);
      canvas.addEventListener('contextmenu', onContext);
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('resize', resize);
      document.addEventListener('visibilitychange', onVisibility);
      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(resize);
        ro.observe(cvBox);
      }

      /* ---------------- 업데이트 ---------------- */
      function update(dt) {
        S.time += dt;

        if (S.timers.length) {
          for (let i = S.timers.length - 1; i >= 0; i--) {
            const tm = S.timers[i];
            tm.t -= dt;
            if (tm.t <= 0) {
              S.timers.splice(i, 1);
              try { tm.fn(); } catch (err) { console.warn('[blackjack]', err); }
            }
          }
        }

        const cards = S.dealer.cards.slice();
        S.hands.forEach(function (h) { for (let i = 0; i < h.cards.length; i++) cards.push(h.cards[i]); });
        const k = Math.min(1, dt * 15);
        cards.forEach(function (c) {
          c.px = lerp(c.px, c.tx, k);
          c.py = lerp(c.py, c.ty, k);
          if (c.flipOn && c.flip < 1) c.flip = Math.min(1, c.flip + dt / 0.17);
          if (c.pop > 0) c.pop = Math.max(0, c.pop - dt * 4);
        });

        for (let i = S.flying.length - 1; i >= 0; i--) {
          const f = S.flying[i];
          f.t += dt / f.dur;
          if (f.t >= 1) {
            S.flying.splice(i, 1);
            synth.chip();
            S.chipFx = 1;
            burst(f.toX, f.toY, 6, [f.color, '#ffffff'], 120, 2, 300);
            continue;
          }
          const e = easeOut(f.t);
          f.x = lerp(f.fromX, f.toX, e);
          f.y = lerp(f.fromY, f.toY, e) - Math.sin(e * Math.PI) * 70;
        }
        if (S.chipFx > 0) S.chipFx = Math.max(0, S.chipFx - dt * 3);

        for (let i = S.particles.length - 1; i >= 0; i--) {
          const p = S.particles[i];
          p.life += dt;
          if (p.life >= p.max) { S.particles.splice(i, 1); continue; }
          p.vy += p.grav * dt;
          p.vx *= Math.pow(0.94, dt * 60);
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        }
        for (let i = S.rings.length - 1; i >= 0; i--) {
          const r = S.rings[i];
          r.life += dt;
          if (r.life >= r.ttl) S.rings.splice(i, 1);
        }
        for (let i = S.floaters.length - 1; i >= 0; i--) {
          const f = S.floaters[i];
          f.life += dt;
          if (f.life >= f.ttl) S.floaters.splice(i, 1);
          else f.y += f.vy * dt;
        }
        if (S.announce) {
          S.announce.t += dt;
          if (S.announce.t > S.announce.life) S.announce = null;
        }
        S.shake = Math.max(0, S.shake - dt * 28);
        S.flash = Math.max(0, S.flash - dt * 2.4);
        S.betPulse = Math.max(0, S.betPulse - dt * 3);
      }

      /* ---------------- 렌더 ---------------- */
      function paintTable(ctx) {
        const t = S.time;
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#0a0418');
        g.addColorStop(0.45, '#190a30');
        g.addColorStop(1, '#08030f');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, W, H);

        // 중앙 네온 글로우
        const rg = ctx.createRadialGradient(W / 2, 430, 20, W / 2, 430, 340);
        rg.addColorStop(0, 'rgba(255,77,157,0.16)');
        rg.addColorStop(0.55, 'rgba(120,40,180,0.08)');
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, 0, W, H);

        // 펠트 아치
        ctx.save();
        for (let i = 0; i < 4; i++) {
          ctx.beginPath();
          ctx.ellipse(W / 2, 760, 300 - i * 30, 400 - i * 34, 0, Math.PI * 1.04, Math.PI * 1.96);
          ctx.strokeStyle = i % 2 ? 'rgba(34,230,255,0.13)' : 'rgba(255,77,157,0.15)';
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.restore();

        // 펠트 안쪽 면
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(W / 2, 700, 268, 360, 0, 0, TAU);
        const fg = ctx.createRadialGradient(W / 2, 520, 30, W / 2, 640, 380);
        fg.addColorStop(0, 'rgba(46,16,82,0.55)');
        fg.addColorStop(1, 'rgba(14,5,26,0.05)');
        ctx.fillStyle = fg;
        ctx.fill();
        ctx.restore();

        // 별가루
        for (let i = 0; i < 34; i++) {
          const sx = (i * 67.3 + Math.sin(t * 0.3 + i) * 6) % W;
          const sy = (i * 43.7 + t * 8 * ((i % 3) + 1)) % H;
          ctx.fillStyle = 'rgba(190,220,255,' + (0.10 + (i % 3) * 0.10) + ')';
          ctx.fillRect(sx, sy, 1.5, 1.5);
        }

        // 테이블 레터링
        ctx.save();
        ctx.globalAlpha = 0.16;
        glowText(ctx, 'BLACKJACK', W / 2, 424, 46, '#ffd6f0', { blur: 22 });
        ctx.globalAlpha = 0.13;
        glowText(ctx, 'HIGH ROLLER 21', W / 2, 462, 15, '#9fe8ff', { glow: false });
        ctx.restore();

        // 카드 존 표시
        ctx.save();
        ctx.setLineDash([6, 8]);
        ctx.strokeStyle = 'rgba(150,130,210,0.16)';
        ctx.lineWidth = 1.2;
        rr(ctx, W / 2 - 152, DEALER_Y - 22, 304, CH + 44, 16);
        ctx.stroke();
        rr(ctx, W / 2 - 152, PLAYER_Y - 22, 304, CH + 44, 16);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
        glowText(ctx, 'DEALER', W / 2, DEALER_Y - 34, 10.5, 'rgba(180,200,240,0.45)', { glow: false, weight: 800 });

        // 규칙 문구
        glowText(ctx, 'BLACKJACK PAYS 3 : 2', W / 2, 296, 12.5, 'rgba(255,209,102,0.62)', { glow: false, weight: 800 });
        glowText(ctx, 'DEALER STANDS ON 17', W / 2, 314, 10.5, 'rgba(180,200,240,0.34)', { glow: false, weight: 700 });

        // 상단 바 라인
        ctx.strokeStyle = 'rgba(255,209,102,0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 84);
        ctx.lineTo(W, 84);
        ctx.stroke();
      }

      function drawHud(ctx) {
        // 칩
        pill(ctx, 12, 12, 128, 32, 'rgba(255,209,102,0.10)', 'rgba(255,209,102,0.45)');
        drawChip(ctx, 30, 28, 10, COL.gold, '', 1);
        glowText(ctx, fmt(S.chips), 48, 29, 17, COL.gold, { align: 'left', weight: 900, blur: 12 });

        // 라운드
        glowText(ctx, 'HIGH ROLLER', W / 2, 18, 9.5, 'rgba(255,120,190,0.85)', { glow: false, weight: 800 });
        glowText(ctx, 'ROUND ' + S.round + ' / ' + MAX_ROUNDS, W / 2, 34, 15, '#f0e6ff', { blur: 8, weight: 900 });

        // 배수
        pill(ctx, W - 128, 12, 116, 32, 'rgba(255,77,157,0.12)', 'rgba(255,77,157,0.5)');
        glowText(ctx, '×' + S.mult.toFixed(2), W - 70, 29, 17, S.mult > 1 ? '#ff8fc4' : 'rgba(210,190,240,0.85)', { blur: 10, weight: 900 });
        if (S.combo > 0) {
          glowText(ctx, 'COMBO ' + S.combo, W - 70, 51, 9.5, 'rgba(255,143,196,0.8)', { glow: false, weight: 800 });
        }

        // 럭키 미션
        const m = S.mission;
        if (m) {
          const txt = 'LUCKY  ' + m.name + '  ·  ' + m.desc + '  +' + m.bonus;
          ctx.save();
          ctx.font = '800 11px Pretendard, system-ui, sans-serif';
          const tw = ctx.measureText(txt).width;
          ctx.restore();
          const bw = Math.min(W - 24, tw + 26);
          const bx = W / 2 - bw / 2;
          const by = 54;
          pill(ctx, bx, by, bw, 22, S.missionDone ? 'rgba(92,255,157,0.16)' : 'rgba(20,10,40,0.72)', S.missionDone ? 'rgba(92,255,157,0.7)' : 'rgba(255,209,102,0.35)');
          glowText(ctx, S.missionDone ? 'LUCKY CLEAR!' : txt, W / 2, by + 12, 11, S.missionDone ? COL.green : 'rgba(255,220,150,0.9)', { glow: false, weight: 800 });
        }
      }

      function drawDeck(ctx) {
        ctx.save();
        for (let i = 2; i >= 0; i--) {
          ctx.save();
          ctx.translate(DECK.x + i * 1.6, DECK.y + i * 2);
          ctx.globalAlpha = 0.9;
          paintBack(ctx, 0, 0, DECK.w, DECK.h);
          ctx.restore();
        }
        ctx.restore();
        glowText(ctx, 'SHOE', DECK.x + DECK.w / 2 + 2, DECK.y - 9, 8.5, 'rgba(200,190,240,0.6)', { glow: false, weight: 800 });
        glowText(ctx, String(S.shoe.length), DECK.x + DECK.w / 2 + 2, DECK.y + DECK.h + 11, 9, 'rgba(200,190,240,0.5)', { glow: false, weight: 700 });
      }

      function scorePill(ctx, cx, y, text, color) {
        ctx.save();
        ctx.font = '900 13px Pretendard, system-ui, sans-serif';
        const tw = ctx.measureText(text).width;
        ctx.restore();
        const w = tw + 26;
        const h = 24;
        pill(ctx, cx - w / 2, y, w, h, 'rgba(8,3,18,0.82)', color);
        glowText(ctx, text, cx, y + h / 2, 13, color, { glow: false, weight: 900 });
      }

      function drawDealerArea(ctx) {
        if (S.over) return;
        const cards = S.dealer.cards;
        const hidden = cards.length > 1 && !cards[1].faceUp;
        const dv = handValue(cards);
        let label;
        if (!cards.length) label = 'DEALER';
        else if (hidden) label = 'DEALER · ' + (cards[0].r === 1 ? 'A' : rankValue(cards[0].r)) + ' + ?';
        else label = 'DEALER · ' + dv.total + (dv.soft ? ' (Soft)' : '');
        const color = hidden ? 'rgba(220,205,255,0.95)' : (dv.bust ? COL.red : COL.cyan);

        cards.forEach(function (c, i) {
          const isHole = i === 1 && hidden;
          paintCard(ctx, c, false);
          if (isHole) {
            ctx.save();
            ctx.globalAlpha = 0.5 + Math.sin(S.time * 4) * 0.2;
            rr(ctx, c.px - 2, c.py - 2, c.w + 4, c.h + 4, 10);
            ctx.strokeStyle = COL.gold;
            ctx.lineWidth = 1.6;
            ctx.stroke();
            ctx.restore();
          }
        });
        if (!cards.length) {
          ctx.save();
          ctx.setLineDash([5, 6]);
          ctx.strokeStyle = 'rgba(150,130,210,0.22)';
          ctx.lineWidth = 1.2;
          for (let i = 0; i < 2; i++) {
            rr(ctx, W / 2 - 46 + i * 40, DEALER_Y, CW, CH, 9);
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }
        if (cards.length) scorePill(ctx, W / 2, DEALER_Y + CH + 10, label.replace('DEALER · ', ''), color);
      }

      function drawPlayerArea(ctx) {
        const hands = S.hands;
        if (S.over) return;
        if (!hands.length) {
          if (S.phase === 'bet') {
            const pulse = 0.55 + Math.sin(S.time * 2.4) * 0.2;
            glowText(ctx, 'PLACE YOUR BET', W / 2, PLAYER_Y + 40, 18, 'rgba(255,209,102,' + pulse + ')', { blur: 14, weight: 900 });
            glowText(ctx, '칩을 눌러 베팅한 뒤 딜 하기', W / 2, PLAYER_Y + 66, 12, 'rgba(190,175,230,0.7)', { glow: false, weight: 700 });
          }
          return;
        }
        hands.forEach(function (h, hi) {
          const isActive = S.phase === 'player' && hi === S.active && hands.length > 1;
          const v = handValue(h.cards);
          h.cards.forEach(function (c, i) {
            const active = !!(isActive && !h.done);
            paintCard(ctx, c, active);
          });

          // 활성 핸드 표시
          if (isActive) {
            let minX = 1e9;
            let maxX = -1e9;
            h.cards.forEach(function (c) {
              if (c.px < minX) minX = c.px;
              if (c.px + c.w > maxX) maxX = c.px + c.w;
            });
            if (minX > maxX) { minX = h.cx - 40; maxX = h.cx + 40; }
            ctx.save();
            ctx.globalAlpha = 0.5 + Math.sin(S.time * 5) * 0.22;
            rr(ctx, minX - 12, h.cy - 12, maxX - minX + 24, h.ch + 24, 14);
            ctx.strokeStyle = COL.gold;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
          }

          const showHidden = h.cards.length === 0;
          if (!showHidden) {
            const label = (hands.length > 1 ? (hi === 0 ? 'HAND 1 · ' : 'HAND 2 · ') : '') + v.total + (v.soft ? ' (Soft)' : '');
            const color = h.bust ? COL.red : h.charlie ? COL.gold : (h.result === 'win' || h.result === 'blackjack' ? COL.green : 'rgba(228,218,255,0.95)');
            scorePill(ctx, h.cx, h.cy - 34, label, color);
          }

          // 결과 배지
          if (h.result) {
            let txt = '';
            let c2 = COL.dim;
            if (h.result === 'win') { txt = 'WIN +' + fmt(h.net); c2 = COL.green; }
            else if (h.result === 'blackjack') { txt = 'BLACKJACK +' + fmt(h.net); c2 = COL.gold; }
            else if (h.result === 'charlie') { txt = 'CHARLIE +' + fmt(h.net); c2 = COL.gold; }
            else if (h.result === 'push') { txt = 'PUSH'; c2 = COL.cyan; }
            else { txt = 'LOSE -' + fmt(h.bet); c2 = COL.red; }
            scorePill(ctx, h.cx, h.cy + h.ch + 12, txt, c2);
          } else if (hands.length > 1 && !h.done) {
            glowText(ctx, 'BET ' + fmt(h.bet), h.cx, h.cy + h.ch + 20, 11, 'rgba(255,209,102,0.75)', { glow: false, weight: 800 });
          }
        });
      }

      function drawBetArea(ctx) {
        if (S.phase === 'title' || S.over) return;
        const pulse = 1 + Math.sin(S.time * 3) * 0.015 + S.betPulse * 0.06;
        const on = S.bet > 0;
        ctx.save();
        ctx.translate(BET_X, BET_Y);
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.ellipse(0, 0, 100, 34, 0, 0, TAU);
        ctx.setLineDash([8, 7]);
        ctx.lineWidth = on ? 2.2 : 1.4;
        ctx.strokeStyle = on ? 'rgba(255,209,102,0.9)' : 'rgba(130,110,180,0.45)';
        ctx.shadowColor = on ? 'rgba(255,209,102,0.85)' : 'rgba(0,0,0,0)';
        ctx.shadowBlur = on ? 16 : 0;
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const chips = betChips(S.bet);
        chips.forEach(function (v, i) {
          drawChip(ctx, BET_X + Math.sin(i * 1.9) * 2.2, BET_Y - 4 - i * 4.6, 16, chipColor(v), '', 0.98);
        });
        if (on) {
          drawChip(ctx, BET_X, BET_Y - 4 - chips.length * 4.6 - 8, 16, chipColor(chips[chips.length - 1]), chipLabel(chips[chips.length - 1]), 1);
        }
        glowText(ctx, on ? fmt(S.bet) : 'BET', BET_X, BET_Y + 42, on ? 19 : 12, on ? COL.gold : 'rgba(150,132,195,0.7)', { blur: on ? 14 : 0, weight: 900 });

        // 날아오는 칩
        S.flying.forEach(function (f) {
          drawChip(ctx, f.x, f.y, f.r, f.color, '', 0.95);
        });

        // 플레이 안내
        if (S.phase === 'player' || S.phase === 'dealer') {
          const h = activeHand();
          if (h && !h.done) {
            glowText(ctx, 'HIT · STAND · DOUBLE · SPLIT', W / 2, 818, 10.5, 'rgba(180,166,220,0.5)', { glow: false, weight: 700 });
          }
        }
      }

      function drawAnnounce(ctx) {
        const a = S.announce;
        if (!a) return;
        const inT = Math.min(1, a.t / 0.16);
        const outT = a.t > a.life - 0.3 ? Math.max(0, (a.life - a.t) / 0.3) : 1;
        const pop = 0.7 + 0.3 * easeOut(inT) + Math.sin(Math.min(1, a.t / 0.55) * Math.PI) * 0.05;
        ctx.save();
        ctx.globalAlpha = outT;
        ctx.translate(W / 2, 352);
        ctx.scale(pop, pop);
        glowText(ctx, a.text, 0, 0, a.size, a.color, { blur: 30, stroke: 'rgba(6,2,14,0.55)' });
        if (a.sub) glowText(ctx, a.sub, 0, a.size * 0.62, 13, 'rgba(232,222,255,0.85)', { glow: false, weight: 800 });
        ctx.restore();
      }

      function drawFloaters(ctx) {
        S.floaters.forEach(function (f) {
          const k = f.life / f.ttl;
          ctx.save();
          ctx.globalAlpha = 1 - k * k;
          glowText(ctx, f.text, f.x, f.y, f.size, f.color, { blur: 16, weight: 900 });
          ctx.restore();
        });
      }

      function drawFx(ctx) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        S.particles.forEach(function (p) {
          const k = 1 - p.life / p.max;
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = p.color;
          if (p.shape === 'spark') {
            ctx.strokeStyle = p.color;
            ctx.lineWidth = p.size * 0.7;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - p.vx * 0.02, p.y - p.vy * 0.02);
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, Math.max(0.6, p.size * k), 0, TAU);
            ctx.fill();
          }
        });
        S.rings.forEach(function (r) {
          const k = 1 - r.life / r.ttl;
          ctx.globalAlpha = Math.max(0, k) * 0.9;
          ctx.strokeStyle = r.color;
          ctx.lineWidth = Math.max(0.8, r.width * k);
          ctx.beginPath();
          ctx.arc(r.x, r.y, lerp(r.r, r.maxR, 1 - k), 0, TAU);
          ctx.stroke();
        });
        ctx.restore();
      }

      function drawTitle(ctx) {
        ctx.save();
        ctx.fillStyle = 'rgba(7,3,15,0.78)';
        ctx.fillRect(0, 0, W, H);

        const suits = ['♠', '♥', '♦', '♣'];
        suits.forEach(function (s, i) {
          const c = i === 1 || i === 2 ? COL.pink : COL.cyan;
          glowText(ctx, s, W / 2 + (i - 1.5) * 46, 232 + Math.sin(S.time * 2 + i) * 3, 30, c, { blur: 18 });
        });

        const g = ctx.createLinearGradient(0, 262, 0, 330);
        g.addColorStop(0, '#fff8dc');
        g.addColorStop(0.5, '#ffd166');
        g.addColorStop(1, '#ff4d9d');
        glowText(ctx, 'NEON', W / 2, 288, 34, COL.gold, { fill: g, blur: 22, weight: 900 });
        glowText(ctx, 'BLACKJACK', W / 2, 336, 48, COL.gold, { fill: g, blur: 26, weight: 900 });
        glowText(ctx, 'HIGH ROLLER 21', W / 2, 372, 13, 'rgba(255,225,160,0.9)', { glow: false, weight: 900 });

        // 장식 카드 (A♠ + 10♥ = 21)
        const cw = 58;
        const chh = 82;
        ctx.save();
        ctx.translate(W / 2 - 44, 470);
        ctx.rotate(-0.15);
        ctx.translate(-cw / 2, -chh / 2);
        ctx.shadowColor = 'rgba(34,230,255,0.5)';
        ctx.shadowBlur = 18;
        paintFace(ctx, 0, 0, cw, chh, { r: 1, s: 0 });
        ctx.restore();
        ctx.save();
        ctx.translate(W / 2 + 44, 470);
        ctx.rotate(0.13);
        ctx.translate(-cw / 2, -chh / 2);
        ctx.shadowColor = 'rgba(255,77,157,0.5)';
        ctx.shadowBlur = 18;
        paintFace(ctx, 0, 0, cw, chh, { r: 10, s: 1 });
        ctx.restore();

        const lines = [
          '시작 칩 1,000 · 10라운드 하이롤러',
          'HIT · STAND · DOUBLE DOWN · SPLIT',
          'A는 1/11 자동 · 딜러는 17 스탠드',
          '블랙잭 3:2 · 5장 찰리 보너스',
          '연승 콤보 배수 ×1.0 ~ ×2.5'
        ];
        lines.forEach(function (txt, i) {
          glowText(ctx, txt, W / 2, 566 + i * 24, 12.5, 'rgba(206,192,244,0.82)', { glow: false, weight: 700 });
        });

        const pulse = 0.55 + Math.sin(S.time * 3.2) * 0.35;
        glowText(ctx, 'TAP TO START', W / 2, 760, 20, 'rgba(255,226,160,' + pulse + ')', { blur: 18, weight: 900 });
        glowText(ctx, 'SPACE 키로도 시작', W / 2, 786, 10.5, 'rgba(190,175,230,0.55)', { glow: false, weight: 700 });
        ctx.restore();
      }

      function drawOver(ctx) {
        ctx.save();
        ctx.fillStyle = 'rgba(6,2,13,0.86)';
        ctx.fillRect(0, 0, W, H);

        const px = 34;
        const py = 176;
        const pw = W - px * 2;
        const ph = 470;
        ctx.save();
        ctx.shadowColor = 'rgba(255,77,157,0.35)';
        ctx.shadowBlur = 36;
        rr(ctx, px, py, pw, ph, 22);
        const g = ctx.createLinearGradient(px, py, px + pw, py + ph);
        g.addColorStop(0, '#1d0e33');
        g.addColorStop(0.5, '#120822');
        g.addColorStop(1, '#0c0518');
        ctx.fillStyle = g;
        ctx.fill();
        ctx.restore();
        rr(ctx, px + 1.5, py + 1.5, pw - 3, ph - 3, 21);
        ctx.strokeStyle = 'rgba(255,209,102,0.55)';
        ctx.lineWidth = 1.6;
        ctx.stroke();

        glowText(ctx, 'HIGH ROLLER', W / 2, py + 34, 12, 'rgba(255,120,190,0.85)', { glow: false, weight: 900 });
        glowText(ctx, S.chips > 0 ? 'GAME OVER' : 'BUSTED OUT', W / 2, py + 66, 32, S.chips > 0 ? COL.gold : COL.red, { blur: 20 });
        glowText(ctx, S.overReason, W / 2, py + 96, 12, 'rgba(206,192,244,0.8)', { glow: false, weight: 700 });

        glowText(ctx, '최종 칩', W / 2, py + 132, 11, 'rgba(180,166,220,0.75)', { glow: false, weight: 800 });
        glowText(ctx, fmt(S.finalChips), W / 2, py + 172, 46, COL.gold, { blur: 24 });
        if (S.newBest) {
          glowText(ctx, '★ NEW BEST ★', W / 2, py + 204, 13, COL.green, { blur: 12, weight: 900 });
        }

        const rows = [
          ['완주 라운드', S.roundsPlayed + ' / ' + MAX_ROUNDS],
          ['전적', S.wins + '승 ' + S.losses + '패 ' + S.pushes + '푸시'],
          ['블랙잭', S.blackjacks + '회'],
          ['최대 콤보', S.maxCombo + ' (×' + clamp(1 + 0.25 * S.maxCombo, 1, 2.5).toFixed(2) + ')'],
          ['획득 코인', '+' + S.coinsEarned]
        ];
        rows.forEach(function (r, i) {
          const y = py + 236 + i * 27;
          glowText(ctx, r[0], px + 28, y, 13, 'rgba(170,156,210,0.9)', { align: 'left', glow: false, weight: 700 });
          glowText(ctx, r[1], px + pw - 28, y, 13.5, '#f2e9ff', { align: 'right', glow: false, weight: 900 });
        });

        ctx.strokeStyle = 'rgba(255,209,102,0.2)';
        ctx.beginPath();
        ctx.moveTo(px + 24, py + 224);
        ctx.lineTo(px + pw - 24, py + 224);
        ctx.stroke();

        glowText(ctx, '다음 판에 다시 도전해 보세요', W / 2, py + ph - 22, 11.5, 'rgba(190,175,230,0.6)', { glow: false, weight: 700 });
        ctx.restore();
      }

      function render() {
        if (!ctx) return;
        const k = scale * dpr;
        ctx.setTransform(k, 0, 0, k, 0, 0);
        ctx.clearRect(0, 0, W, H);

        ctx.save();
        if (S.shake > 0.2) {
          ctx.translate(rand(-S.shake, S.shake) * 0.5, rand(-S.shake, S.shake) * 0.5);
        }

        paintTable(ctx);
        drawDeck(ctx);
        drawHud(ctx);
        drawDealerArea(ctx);
        drawPlayerArea(ctx);
        drawBetArea(ctx);
        drawAnnounce(ctx);
        drawFloaters(ctx);
        drawFx(ctx);

        if (S.flash > 0.01) {
          ctx.save();
          ctx.globalAlpha = Math.min(0.62, S.flash * 0.55);
          ctx.fillStyle = S.flashColor;
          ctx.fillRect(0, 0, W, H);
          ctx.restore();
        }

        if (S.phase === 'title') drawTitle(ctx);
        if (S.over) drawOver(ctx);

        ctx.restore();
      }

      /* ---------------- 루프 ---------------- */
      function frame(now) {
        if (destroyed) return;
        const dt = paused ? 0 : Math.min(0.05, Math.max(0, (now - (lastT || now)) / 1000));
        lastT = now;
        if (!paused) update(dt);
        render();
        rafId = requestAnimationFrame(frame);
      }

      S.mission = pickMission();
      updatePanel();
      rafId = requestAnimationFrame(frame);

      /* ---------------- 정리 ---------------- */
      return {
        destroy: function () {
          destroyed = true;
          cancelAnimationFrame(rafId);
          clearTimers();
          canvas.removeEventListener('pointerdown', onPointerDown);
          canvas.removeEventListener('contextmenu', onContext);
          window.removeEventListener('keydown', onKeyDown);
          window.removeEventListener('resize', resize);
          document.removeEventListener('visibilitychange', onVisibility);
          if (ro) ro.disconnect();
          synth.close();
          if (wrap.parentNode) wrap.parentNode.removeChild(wrap);
        },
        pause: function () { paused = true; },
        resume: function () { paused = false; },
        resize: resize,
        __qa: {
          state: function () {
            const dv = handValue(S.dealer.cards);
            const hidden = S.dealer.cards.length > 1 && !S.dealer.cards[1].faceUp;
            return {
              phase: S.phase,
              chips: S.chips,
              bet: S.bet,
              round: S.round,
              mult: Math.round(S.mult * 100) / 100,
              combo: S.combo,
              busy: !!S.busy,
              over: !!S.over,
              roundsPlayed: S.roundsPlayed,
              wins: S.wins,
              losses: S.losses,
              pushes: S.pushes,
              blackjacks: S.blackjacks,
              maxCombo: S.maxCombo,
              coinsEarned: S.coinsEarned,
              newBest: S.newBest,
              finalChips: S.finalChips,
              mission: S.mission ? S.mission.id : null,
              missionDone: !!S.missionDone,
              dealerHidden: hidden,
              dealerTotal: hidden ? rankValue(S.dealer.cards[0].r) : dv.total,
              dealerSoft: dv.soft,
              dealerCards: S.dealer.cards.length,
              active: S.active,
              hands: S.hands.map(function (h) {
                const v = handValue(h.cards);
                return {
                  cards: h.cards.length, total: v.total, soft: v.soft, bust: v.bust,
                  bet: h.bet, done: h.done, result: h.result, payout: h.payout, net: h.net,
                  doubled: h.doubled, charlie: h.charlie, blackjack: !h.fromSplit && v.blackjack
                };
              }),
              canHit: canHit(), canStand: canStand(), canDouble: canDouble(), canSplit: canSplit(),
              overlay: S.phase === 'over',
              announce: S.announce ? S.announce.text : null,
              buttons: {
                betRow: !el.betRow.hidden, actRow: !el.actRow.hidden, nextRow: !el.nextRow.hidden, startRow: !el.startRow.hidden,
                hitDisabled: el.hit.disabled, dealDisabled: el.deal.disabled
              }
            };
          },
          start: function () { startGame(); },
          bet: function (n) { if (n === 'all') allIn(); else addBet(n); },
          deal: function () { placeBet(); },
          hit: function () { doHit(); },
          stand: function () { doStand(); },
          double: function () { doDouble(); },
          split: function () { doSplit(); },
          next: function () { nextRound(); },
          setChips: function (n) { S.chips = n; updatePanel(); },
          setBet: function (n) { S.bet = n; updatePanel(); },
          shoe: function (list) {
            S.shoe = parseCards(list);
          },
          stack: function (list) {
            const cards = parseCards(list);
            S.shoe = cards.concat(S.shoe);
          },
          tick: function (sec) {
            let left = sec == null ? 1 : sec;
            const step = 1 / 60;
            let guard = 0;
            while (left > 0 && guard++ < 6000) {
              const d = Math.min(step, left);
              update(d);
              left -= d;
            }
            render();
          },
          forceOver: function () { gameOver('테스트 종료'); },
          fx: function () {
            return { particles: S.particles.length, rings: S.rings.length, floaters: S.floaters.length, shake: Math.round(S.shake * 10) / 10, flash: Math.round(S.flash * 100) / 100, announce: S.announce ? S.announce.text : null };
          },
          clear: function () { clearBet(); },
          texts: function () {
            return Array.prototype.map.call(panel.querySelectorAll('button'), function (b) {
              return { text: b.textContent.trim(), disabled: b.disabled, hidden: !!b.closest('[hidden]') };
            });
          }
        }
      };
    }
  });
})();
