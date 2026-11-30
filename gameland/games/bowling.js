/*
 * 재우의 게임랜드 · 네온 스트라이크 볼링: 커브 스핀
 * bowling.js · v1.0.0
 *
 * A self-contained, dependency-free GameLand module.
 * - 10-frame bowling scoring with strike/spare bonuses.
 * - Drag to choose ball position, launch power, and hook/spin.
 * - Neon perspective lane, pin-chain physics, keyboard and touch controls.
 * - All transient listeners, timers, AudioNodes and requestAnimationFrame work
 *   are owned by the mounted instance and released by destroy().
 */
(function () {
  'use strict';

  var GL = window.GameLand;
  if (!GL || typeof GL.register !== 'function') return;

  var GAME_ID = 'bowling';
  var BEST_KEY = 'jaeu.gameland.bowling.v1';
  var TITLE = '네온 스트라이크 볼링';
  var ACCENT = '#62f6ff';
  var MAGENTA = '#ff4fd8';
  var GOLD = '#ffd166';
  var GREEN = '#7dffb2';
  var FONT = 'Inter, Pretendard, system-ui, sans-serif';
  var TAU = Math.PI * 2;
  var MAX_DPR = 2;
  var PIN_COUNT = 10;
  var FRAME_COUNT = 10;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOut(t) {
    t = clamp(t, 0, 1);
    return 1 - Math.pow(1 - t, 3);
  }

  function easeInOut(t) {
    t = clamp(t, 0, 1);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function dist(ax, ay, bx, by) {
    var dx = bx - ax;
    var dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function hashNoise(n) {
    var x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  function fmt(n) {
    return Math.round(n).toLocaleString('ko-KR');
  }

  function safeText(el, value) {
    if (el) el.textContent = value == null ? '' : String(value);
  }

  function addClass(el, name) {
    if (el && el.classList) el.classList.add(name);
  }

  function removeClass(el, name) {
    if (el && el.classList) el.classList.remove(name);
  }

  function css(el, map) {
    if (!el) return;
    Object.keys(map).forEach(function (key) {
      el.style[key] = map[key];
    });
  }

  function make(tag, attrs, children) {
    var el = document.createElement(tag);
    attrs = attrs || {};
    Object.keys(attrs).forEach(function (key) {
      if (key === 'className') el.className = attrs[key];
      else if (key === 'text') el.textContent = attrs[key];
      else if (key === 'html') el.innerHTML = attrs[key];
      else if (key === 'style') css(el, attrs[key]);
      else el.setAttribute(key, attrs[key]);
    });
    (children || []).forEach(function (child) {
      if (child) el.appendChild(child);
    });
    return el;
  }

  function roundedRect(ctx, x, y, w, h, r) {
    r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    if (ctx.roundRect) {
      ctx.roundRect(x, y, w, h, r);
    } else {
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
    }
    ctx.closePath();
  }

  function installStyle() {
    var style = document.createElement('style');
    style.textContent = [
      '.nb-root{position:relative;width:100%;height:100%;min-height:520px;overflow:hidden;',
      'background:#050817;color:#eefaff;font-family:' + FONT + ';user-select:none;',
      'border-radius:24px;isolation:isolate;}',
      '.nb-root *{box-sizing:border-box}',
      '.nb-top{position:absolute;z-index:4;left:16px;right:16px;top:14px;display:flex;',
      'align-items:center;justify-content:space-between;gap:10px;pointer-events:none}',
      '.nb-brand{display:flex;align-items:center;gap:10px;font-weight:900;letter-spacing:.02em;',
      'text-shadow:0 0 18px rgba(98,246,255,.65)}',
      '.nb-brand b{font-size:23px}.nb-brand small{opacity:.65;font-size:10px;letter-spacing:.16em}',
      '.nb-hud{display:flex;gap:7px;flex-wrap:wrap;justify-content:flex-end}',
      '.nb-pill{border:1px solid rgba(125,245,255,.28);background:rgba(6,14,35,.72);',
      'border-radius:999px;padding:7px 11px;font-size:12px;backdrop-filter:blur(9px);}',
      '.nb-pill strong{color:#fff;margin-left:4px}',
      '.nb-stage{position:absolute;inset:0}',
      '.nb-canvas{display:block;width:100%;height:100%;touch-action:none}',
      '.nb-overlay{position:absolute;inset:0;z-index:5;display:flex;align-items:center;',
      'justify-content:center;padding:24px;background:rgba(3,6,20,.4);backdrop-filter:blur(5px)}',
      '.nb-panel{width:min(560px,100%);border:1px solid rgba(98,246,255,.3);',
      'background:linear-gradient(150deg,rgba(10,24,55,.94),rgba(9,8,32,.94));',
      'box-shadow:0 0 55px rgba(49,128,255,.24),inset 0 1px rgba(255,255,255,.08);',
      'border-radius:24px;padding:25px;text-align:center}',
      '.nb-panel h1{font-size:clamp(24px,5vw,42px);margin:4px 0 8px;letter-spacing:-.06em}',
      '.nb-panel p{margin:0 auto 18px;max-width:430px;line-height:1.65;color:#b9c8e9;font-size:13px}',
      '.nb-button{border:0;color:#061126;background:linear-gradient(110deg,#62f6ff,#7dffb2);',
      'box-shadow:0 0 24px rgba(98,246,255,.32);border-radius:13px;padding:13px 22px;',
      'font:900 14px ' + FONT + ';cursor:pointer;min-height:46px}',
      '.nb-button.alt{color:#dce9ff;background:rgba(255,255,255,.08);box-shadow:none;',
      'border:1px solid rgba(255,255,255,.15)}',
      '.nb-actions{display:flex;justify-content:center;gap:9px;flex-wrap:wrap}',
      '.nb-hint{margin-top:14px!important;color:#83a1c9!important;font-size:11px!important}',
      '.nb-hidden{display:none!important}',
      '.nb-scorecard{width:min(680px,100%);max-height:82vh;overflow:auto}',
      '.nb-table{width:100%;border-collapse:separate;border-spacing:4px;font-size:11px;margin:14px 0 20px}',
      '.nb-table th,.nb-table td{padding:8px 4px;background:rgba(255,255,255,.06);border-radius:7px}',
      '.nb-table th{color:#9fb6e5;font-weight:700}.nb-table .total{color:#ffd166;font-weight:900}',
      '.nb-controls{position:absolute;z-index:4;left:16px;right:16px;bottom:14px;display:flex;',
      'align-items:center;justify-content:space-between;pointer-events:none;gap:12px}',
      '.nb-controls>*{pointer-events:auto}',
      '.nb-tip{color:#a9c4e7;font-size:11px;padding:8px 11px;border-radius:10px;',
      'background:rgba(5,12,29,.66);border:1px solid rgba(98,246,255,.15)}',
      '.nb-small-actions{display:flex;gap:7px}',
      '.nb-icon-button{width:40px;height:40px;border-radius:12px;border:1px solid rgba(255,255,255,.18);',
      'background:rgba(6,14,35,.8);color:#effaff;font-size:17px;cursor:pointer}',
      '.nb-toast{position:absolute;z-index:6;left:50%;top:22%;transform:translate(-50%,-50%) scale(.85);',
      'opacity:0;pointer-events:none;color:#fff;font-weight:1000;font-size:clamp(23px,6vw,48px);',
      'text-shadow:0 0 10px currentColor,0 0 40px currentColor;transition:.28s ease}',
      '.nb-toast.show{opacity:1;transform:translate(-50%,-50%) scale(1)}',
      '@media(max-width:560px){.nb-root{min-height:460px;border-radius:16px}.nb-brand small{display:none}',
      '.nb-brand b{font-size:17px}.nb-pill{padding:6px 8px;font-size:10px}.nb-tip{max-width:220px}',
      '.nb-top{left:10px;right:10px;top:9px}.nb-controls{left:10px;right:10px;bottom:9px}}'
    ].join('');
    document.head.appendChild(style);
    return style;
  }

  function createPreview(ctx, w, h, t) {
    var dpr = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    var sx = w / 300;
    var sy = h / 180;
    var s = Math.min(sx, sy);
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    var bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#080e2a');
    bg.addColorStop(1, '#130522');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    for (var i = 0; i < 18; i++) {
      var px = (hashNoise(i * 3.2) * w + t * (i % 2 ? .004 : -.003)) % w;
      var py = hashNoise(i * 9.1) * h;
      ctx.fillStyle = 'rgba(98,246,255,' + (.18 + hashNoise(i) * .5) + ')';
      ctx.fillRect(px, py, 1.2, 1.2);
    }
    var ox = w / 2;
    var topY = h * .13;
    var botY = h * .92;
    var topW = w * .26;
    var botW = w * .78;
    var lane = ctx.createLinearGradient(0, topY, 0, botY);
    lane.addColorStop(0, '#142c5b');
    lane.addColorStop(.5, '#0e4170');
    lane.addColorStop(1, '#092039');
    ctx.beginPath();
    ctx.moveTo(ox - topW / 2, topY);
    ctx.lineTo(ox + topW / 2, topY);
    ctx.lineTo(ox + botW / 2, botY);
    ctx.lineTo(ox - botW / 2, botY);
    ctx.closePath();
    ctx.fillStyle = lane;
    ctx.shadowColor = 'rgba(98,246,255,.45)';
    ctx.shadowBlur = 12 * dpr;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(98,246,255,.8)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    for (i = 1; i < 8; i++) {
      var p = i / 8;
      var y = lerp(topY, botY, p);
      var ww = lerp(topW, botW, p);
      ctx.strokeStyle = 'rgba(255,79,216,' + (.16 + p * .2) + ')';
      ctx.beginPath();
      ctx.moveTo(ox - ww / 2, y);
      ctx.lineTo(ox + ww / 2, y);
      ctx.stroke();
    }
    var bx = ox + Math.sin(t / 650) * w * .06;
    var by = h * .71;
    ctx.fillStyle = '#f4fbff';
    ctx.shadowColor = ACCENT;
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(bx, by, Math.max(5, 10 * s), 0, TAU);
    ctx.fill();
    ctx.shadowBlur = 0;
    for (i = 0; i < 10; i++) {
      var row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2);
      var ix = i - row * (row + 1) / 2;
      var px2 = ox + (ix - row / 2) * 13 * s;
      var py2 = h * .31 + row * 11 * s;
      ctx.fillStyle = i % 2 ? '#fff' : '#dceeff';
      ctx.shadowColor = MAGENTA;
      ctx.shadowBlur = 6;
      ctx.beginPath();
      ctx.ellipse(px2, py2, 4 * s, 6 * s, 0, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function mount(container, api) {
    var style = installStyle();
    var root = make('div', { className: 'nb-root', role: 'application', 'aria-label': TITLE });
    var stage = make('div', { className: 'nb-stage' });
    var canvas = make('canvas', { className: 'nb-canvas' });
    stage.appendChild(canvas);
    var top = make('div', { className: 'nb-top' });
    var brand = make('div', { className: 'nb-brand' }, [
      make('span', { text: '🎳' }),
      make('div', {}, [make('b', { text: TITLE }), make('small', { text: ' CURVE SPIN // 60 FPS' })])
    ]);
    var hud = make('div', { className: 'nb-hud' });
    var framePill = make('span', { className: 'nb-pill' });
    var scorePill = make('span', { className: 'nb-pill' });
    var bestPill = make('span', { className: 'nb-pill' });
    hud.appendChild(framePill);
    hud.appendChild(scorePill);
    hud.appendChild(bestPill);
    top.appendChild(brand);
    top.appendChild(hud);
    var controls = make('div', { className: 'nb-controls' });
    var tip = make('div', { className: 'nb-tip', text: '드래그: 위치 · 위로 당기기: 파워 · 좌우: 커브' });
    var smallActions = make('div', { className: 'nb-small-actions' });
    var pauseBtn = make('button', { className: 'nb-icon-button', type: 'button', 'aria-label': '일시정지', text: 'Ⅱ' });
    var resetBtn = make('button', { className: 'nb-icon-button', type: 'button', 'aria-label': '게임 재시작', text: '↻' });
    smallActions.appendChild(pauseBtn);
    smallActions.appendChild(resetBtn);
    controls.appendChild(tip);
    controls.appendChild(smallActions);
    var toast = make('div', { className: 'nb-toast', 'aria-live': 'polite' });
    var startOverlay = make('div', { className: 'nb-overlay' });
    var startPanel = make('div', { className: 'nb-panel' }, [
      make('div', { text: '🎳', style: { fontSize: '42px' } }),
      make('h1', { text: TITLE }),
      make('p', { text: '10프레임 정식 볼링 룰로 스트라이크와 스페어를 노리세요. 공을 드래그해 위치와 파워를 정하고, 좌우로 커브 스핀을 만들어 핀을 연쇄적으로 쓰러뜨릴 수 있습니다.' })
    ]);
    var startActions = make('div', { className: 'nb-actions' });
    var startBtn = make('button', { className: 'nb-button', type: 'button', text: '게임 시작' });
    var helpBtn = make('button', { className: 'nb-button alt', type: 'button', text: '조작 안내' });
    var startHubBtn = make('button', { className: 'nb-button alt', type: 'button', text: '허브로' });
    startActions.appendChild(startBtn);
    startActions.appendChild(helpBtn);
    startActions.appendChild(startHubBtn);
    startPanel.appendChild(startActions);
    startPanel.appendChild(make('p', { className: 'nb-hint', text: 'PC: 마우스 드래그 · 모바일: 터치 드래그 · Space: 발사' }));
    startOverlay.appendChild(startPanel);
    var pauseOverlay = make('div', { className: 'nb-overlay nb-hidden' });
    var pausePanel = make('div', { className: 'nb-panel' }, [
      make('h1', { text: '일시정지' }),
      make('p', { text: '레인의 네온이 잠시 멈췄습니다. 준비되면 계속 플레이하세요.' })
    ]);
    var resumeBtn = make('button', { className: 'nb-button', type: 'button', text: '계속하기' });
    var pauseHubBtn = make('button', { className: 'nb-button alt', type: 'button', text: '허브로' });
    var pauseActions = make('div', { className: 'nb-actions' });
    pauseActions.appendChild(resumeBtn);
    pauseActions.appendChild(pauseHubBtn);
    pausePanel.appendChild(pauseActions);
    pauseOverlay.appendChild(pausePanel);
    var resultOverlay = make('div', { className: 'nb-overlay nb-hidden' });
    var resultPanel = make('div', { className: 'nb-panel nb-scorecard' });
    resultOverlay.appendChild(resultPanel);
    root.appendChild(stage);
    root.appendChild(top);
    root.appendChild(controls);
    root.appendChild(toast);
    root.appendChild(startOverlay);
    root.appendChild(pauseOverlay);
    root.appendChild(resultOverlay);
    container.appendChild(root);

    var ctx = canvas.getContext('2d');
    var alive = true;
    var raf = 0;
    var lastTs = 0;
    var width = 800;
    var height = 600;
    var dpr = 1;
    var resizeObserver = null;
    var timers = [];
    var listeners = [];
    var particles = [];
    var flashes = [];
    var shake = 0;
    // v3.6: 슬로모션 · 전광판 배너 · 연속 스트라이크
    var slowmo = 0;
    var boardBanner = null;
    var strikeStreak = 0;
    var audio = null;
    var audioNodes = [];
    var muted = false;
    var phase = 'menu';
    var paused = false;
    var resolving = false;
    var nextFrameTimer = 0;
    var toastTimer = 0;
    var input = { active: false, id: null, x: 0, y: 0, startX: 0, startY: 0, power: 0, curve: 0 };
    var lane = { topY: 0, foulY: 0, pinY: 0, topW: 0, bottomW: 0 };
    var ball = { x: 0, y: 0, vx: 0, vy: 0, r: 16, curve: 0, spin: 0, trail: [] };
    var pins = [];
    var frame = 1;
    var rollIndex = 0;
    var rolls = [];
    var frameRolls = [];
    var totalScore = 0;
    var best = 0;
    var shotStartX = 0;
    var shotStartY = 0;
    var shotClock = 0;

    function on(el, type, fn, opts) {
      el.addEventListener(type, fn, opts || false);
      listeners.push(function () { el.removeEventListener(type, fn, opts || false); });
    }

    function later(fn, ms) {
      var id = setTimeout(function () {
        var idx = timers.indexOf(id);
        if (idx >= 0) timers.splice(idx, 1);
        if (alive) fn();
      }, ms);
      timers.push(id);
      return id;
    }

    function cancelLater(id) {
      if (!id) return;
      clearTimeout(id);
      var idx = timers.indexOf(id);
      if (idx >= 0) timers.splice(idx, 1);
    }

    // v3.5: 일시정지 중에는 투구 후 전환 타이머를 멈춰 두고 200ms 뒤 재확인한다.
    // (일시정지 상태로 다음 투구·프레임이 진행되던 버그)
    function holdWhilePaused(fn) {
      if (!paused) return false;
      later(function retry() { if (!holdWhilePaused(fn)) fn(); }, 200);
      return true;
    }

    function resize() {
      if (!alive) return;
      var rect = root.getBoundingClientRect();
      width = Math.max(280, rect.width || 800);
      height = Math.max(420, rect.height || 600);
      dpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      lane.topY = height * .18;
      lane.foulY = height * .82;
      lane.pinY = height * .31;
      lane.topW = Math.max(88, width * .18);
      lane.bottomW = Math.min(width * .84, 720);
      ball.r = clamp(width * .023, 11, 20);
      if (phase === 'menu' || phase === 'aim' || phase === 'between') resetBall();
    }

    function laneWidthAt(y) {
      var p = clamp((y - lane.topY) / Math.max(1, lane.foulY - lane.topY), 0, 1);
      return lerp(lane.topW, lane.bottomW, p);
    }

    function laneXAt(y, norm) {
      return width / 2 + norm * laneWidthAt(y) * .48;
    }

    function worldNorm(x, y) {
      return (x - width / 2) / (laneWidthAt(y) * .48);
    }

    function resetBall() {
      ball.x = width / 2;
      ball.y = lane.foulY + ball.r * .8;
      ball.vx = 0;
      ball.vy = 0;
      ball.curve = 0;
      ball.spin = 0;
      ball.trail.length = 0;
      shotClock = 0;
    }

    function createPins() {
      pins.length = 0;
      var rows = [1, 2, 3, 4];
      var idx = 0;
      rows.forEach(function (count, row) {
        for (var i = 0; i < count; i++) {
          var norm = (i - (count - 1) / 2) * .13;
          pins.push({
            id: idx++,
            x: laneXAt(lane.pinY + row * ball.r * 2.2, norm),
            y: lane.pinY + row * ball.r * 2.2,
            baseX: norm,
            baseY: lane.pinY + row * ball.r * 2.2,
            vx: 0,
            vy: 0,
            angle: 0,
            spin: 0,
            down: false,
            fallen: 0,
            hit: 0,
            radius: Math.max(9, ball.r * .7)
          });
        }
      });
    }

    function updateFrameHud() {
      safeText(framePill, 'FRAME ' + frame + ' / 10');
      safeText(scorePill, 'SCORE ' + fmt(totalScore));
      safeText(bestPill, 'BEST ' + fmt(best));
    }

    function loadBest() {
      try {
        best = Number(localStorage.getItem(BEST_KEY) || 0) || 0;
      } catch (e) {
        best = 0;
      }
      try { if (api && api.getBest) best = Math.max(best, api.getBest() || 0); } catch (e) {}
      updateFrameHud();
    }

    function saveBest(value) {
      if (value <= best) return;
      best = value;
      try { localStorage.setItem(BEST_KEY, String(best)); } catch (e) {}
      if (api && api.setBest) api.setBest(best);
      updateFrameHud();
    }

    // 포털 음소거(GameLand.state.sound === false)면 게임 자체 합성음도 무음.
    function portalMuted() {
      try { return !!(window.GameLand && window.GameLand.state && window.GameLand.state.sound === false); } catch (e) { return false; }
    }

    function ensureAudio() {
      if (muted || portalMuted()) return null;
      if (!audio) {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        try { audio = new AC(); } catch (e) { audio = null; }
      }
      if (audio && audio.state === 'suspended') audio.resume();
      return audio;
    }

    function tone(freq, duration, type, gain, slide) {
      if (muted || portalMuted()) return;
      var ac = ensureAudio();
      if (!ac) return;
      var osc = ac.createOscillator();
      var amp = ac.createGain();
      var now = ac.currentTime;
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(Math.max(30, freq), now);
      if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), now + duration);
      amp.gain.setValueAtTime(0.0001, now);
      amp.gain.exponentialRampToValueAtTime(Math.max(.0001, gain || .035), now + .012);
      amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
      osc.connect(amp);
      amp.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration + .03);
      audioNodes.push(osc, amp);
      later(function () {
        var oi = audioNodes.indexOf(osc);
        if (oi >= 0) audioNodes.splice(oi, 1);
        var ai = audioNodes.indexOf(amp);
        if (ai >= 0) audioNodes.splice(ai, 1);
      }, duration * 1000 + 100);
    }

    function noise(duration, gain) {
      if (muted || portalMuted()) return;
      var ac = ensureAudio();
      if (!ac) return;
      var buffer = ac.createBuffer(1, ac.sampleRate * duration, ac.sampleRate);
      var data = buffer.getChannelData(0);
      for (var i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
      var src = ac.createBufferSource();
      var amp = ac.createGain();
      amp.gain.value = gain || .04;
      src.buffer = buffer;
      src.connect(amp);
      amp.connect(ac.destination);
      src.start();
      audioNodes.push(src, amp);
      later(function () {
        var si = audioNodes.indexOf(src);
        if (si >= 0) audioNodes.splice(si, 1);
        var ai = audioNodes.indexOf(amp);
        if (ai >= 0) audioNodes.splice(ai, 1);
      }, duration * 1000 + 80);
    }

    // api.sfx는 객체(함수 아님). 내부 이벤트명을 포털 합성음에 매핑한다.
    // (v1.7 방식: 게임 자체 합성음은 살리고 포털 SFX를 얹는다)
    var SFX_MAP = { launch: 'fire', pin: 'stone', strike: 'win', spare: 'win', miss: 'lose', click: 'click', coin: 'coin' };

    function sfx(name, amount) {
      var mapped = SFX_MAP[name];
      if (mapped && api && api.sfx && typeof api.sfx[mapped] === 'function') {
        try { api.sfx[mapped](); } catch (e) {}
      }
      if (name === 'launch') {
        tone(118, .16, 'triangle', .045, 210);
        noise(.08, .012);
      } else if (name === 'pin') {
        tone(280 + Math.random() * 120, .09, 'square', .035, -90);
        noise(.07, .018);
      } else if (name === 'strike') {
        tone(392, .16, 'sawtooth', .035, 210);
        later(function () { tone(784, .25, 'triangle', .045, 180); }, 75);
        later(function () { tone(1175, .35, 'sine', .04, 0); }, 155);
      } else if (name === 'spare') {
        tone(440, .12, 'triangle', .035, 120);
        later(function () { tone(660, .22, 'triangle', .04, 100); }, 80);
      } else if (name === 'miss') {
        tone(110, .22, 'sine', .03, -30);
      } else if (name === 'click') {
        tone(520, .055, 'square', .02, 0);
      } else if (name === 'coin') {
        tone(880, .08, 'sine', .035, 90);
        later(function () { tone(1320, .14, 'sine', .03, 0); }, 60);
      }
    }

    function addParticle(x, y, color, opts) {
      opts = opts || {};
      particles.push({
        x: x,
        y: y,
        vx: (opts.vx == null ? (Math.random() - .5) * 120 : opts.vx),
        vy: (opts.vy == null ? -Math.random() * 150 : opts.vy),
        life: opts.life || .7,
        max: opts.life || .7,
        size: opts.size || 3,
        color: color || ACCENT,
        gravity: opts.gravity == null ? 170 : opts.gravity,
        glow: opts.glow == null ? 10 : opts.glow,
        square: !!opts.square
      });
    }

    function burst(x, y, color, count, power) {
      count = count || 18;
      power = power || 1;
      for (var i = 0; i < count; i++) {
        var a = Math.random() * TAU;
        var v = (40 + Math.random() * 150) * power;
        addParticle(x, y, color, {
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v,
          size: 2 + Math.random() * 4,
          life: .45 + Math.random() * .65,
          square: Math.random() > .45
        });
      }
    }

    function flash(x, y, color, radius) {
      flashes.push({ x: x, y: y, color: color, radius: radius || 30, life: .45, max: .45 });
    }

    function showToast(text, color) {
      safeText(toast, text);
      toast.style.color = color || ACCENT;
      removeClass(toast, 'show');
      void toast.offsetWidth;
      addClass(toast, 'show');
      if (toastTimer) cancelLater(toastTimer);
      toastTimer = later(function () { removeClass(toast, 'show'); }, 1250);
    }

    // v3.6: 캔버스 네온 전광판 배너 (STRIKE / SPARE / TURKEY)
    function showBanner(text, color, sub) {
      boardBanner = { text: text, color: color || GOLD, sub: sub || '', t: 0, life: 1.7 };
    }

    function drawBanner(t) {
      if (!boardBanner) return;
      var bt = boardBanner.t / boardBanner.life;
      if (bt >= 1) { boardBanner = null; return; }
      var pop = bt < .12 ? .5 + (bt / .12) * .65 : (bt < .24 ? 1.15 - ((bt - .12) / .12) * .15 : 1);
      var fade = bt < .76 ? 1 : Math.max(0, 1 - (bt - .76) / .24);
      var cy = height * .34;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(width / 2, cy);
      ctx.scale(pop, pop);
      var pw = Math.min(width * .78, 420), ph = 86;
      ctx.fillStyle = 'rgba(4,8,22,.72)';
      ctx.strokeStyle = boardBanner.color;
      ctx.lineWidth = 2;
      ctx.shadowColor = boardBanner.color;
      ctx.shadowBlur = 22;
      roundedRect(ctx, -pw / 2, -ph / 2, pw, ph, 14);
      ctx.fill();
      ctx.stroke();
      ctx.globalAlpha = fade * .18;
      ctx.fillStyle = boardBanner.color;
      for (var sl = -ph / 2 + 4; sl < ph / 2; sl += 6) ctx.fillRect(-pw / 2 + 3, sl, pw - 6, 1);
      ctx.globalAlpha = fade;
      var fs = Math.round(ph * .5);
      ctx.font = '900 ' + fs + 'px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(3,6,16,.9)';
      ctx.strokeText(boardBanner.text, 0, boardBanner.sub ? -10 : 0);
      ctx.fillStyle = boardBanner.color;
      ctx.shadowColor = boardBanner.color; ctx.shadowBlur = 26;
      ctx.fillText(boardBanner.text, 0, boardBanner.sub ? -10 : 0);
      var sh = ((t / 700) % 1) * (pw + 160) - pw / 2 - 80;
      var grad = ctx.createLinearGradient(sh - 40, 0, sh + 40, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(.5, 'rgba(255,255,255,.55)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(-pw / 2 + 3, -ph / 2 + 3, pw - 6, ph - 6);
      if (boardBanner.sub) {
        ctx.font = '800 14px ' + FONT;
        ctx.fillStyle = 'rgba(255,255,255,.92)';
        ctx.shadowBlur = 10;
        ctx.fillText(boardBanner.sub, 0, ph / 2 - 16);
      }
      ctx.restore();
    }

    function setPhase(next) {
      phase = next;
      if (next === 'aim') resolving = false; // 다음 투구 준비 시 해제 (한 투구당 resolveRoll 1회)
      if (next === 'aim') tip.textContent = '드래그: 위치 · 위로 당기기: 파워 · 좌우: 커브';
      if (next === 'roll') tip.textContent = '공이 핀을 향해 굴러갑니다…';
      if (next === 'between') tip.textContent = '다음 투구를 준비하세요';
      if (next === 'done') tip.textContent = '스코어카드를 확인하세요';
    }

    function resetRound() {
      if (nextFrameTimer) cancelLater(nextFrameTimer);
      nextFrameTimer = 0;
      frame = 1;
      rollIndex = 0;
      rolls = [];
      frameRolls = [];
      totalScore = 0;
      resolving = false;
      paused = false;
      particles.length = 0;
      flashes.length = 0;
      slowmo = 0;
      boardBanner = null;
      strikeStreak = 0;
      createPins();
      resetBall();
      setPhase('aim');
      startOverlay.classList.add('nb-hidden');
      pauseOverlay.classList.add('nb-hidden');
      resultOverlay.classList.add('nb-hidden');
      updateFrameHud();
    }

    function startGame() {
      ensureAudio();
      sfx('click');
      if (api && api.addPlay) api.addPlay();
      resetRound();
    }

    function togglePause() {
      if (phase === 'menu' || phase === 'done') return;
      paused = !paused;
      if (paused) {
        pauseOverlay.classList.remove('nb-hidden');
        pauseBtn.textContent = '▶';
        sfx('click');
      } else {
        pauseOverlay.classList.add('nb-hidden');
        pauseBtn.textContent = 'Ⅱ';
        lastTs = performance.now();
        sfx('click');
      }
    }

    function handleHelp() {
      showToast('공을 아래에서 위로 당겨 발사!', ACCENT);
      sfx('click');
      later(function () { if (phase === 'menu') removeClass(toast, 'show'); }, 1800);
    }

    function eventPoint(e) {
      var rect = canvas.getBoundingClientRect();
      var touch = e.touches && e.touches[0] ? e.touches[0] : e;
      return { x: touch.clientX - rect.left, y: touch.clientY - rect.top };
    }

    function beginInput(e) {
      if (paused || phase !== 'aim' || resolving) return;
      if (e.button != null && e.button !== 0) return;
      var p = eventPoint(e);
      var nearBall = dist(p.x, p.y, ball.x, ball.y) < Math.max(42, ball.r * 3);
      var inLaunchZone = p.y > lane.foulY - 100;
      if (!nearBall && !inLaunchZone) return;
      if (e.cancelable) e.preventDefault();
      input.active = true;
      input.id = e.pointerId == null ? 'mouse' : e.pointerId;
      input.x = p.x;
      input.y = p.y;
      input.startX = p.x;
      input.startY = p.y;
      input.power = 0;
      input.curve = 0;
      shotStartX = p.x;
      shotStartY = p.y;
      sfx('click');
    }

    function moveInput(e) {
      if (!input.active) return;
      var id = e.pointerId == null ? 'mouse' : e.pointerId;
      if (input.id !== id) return;
      if (e.cancelable) e.preventDefault();
      var p = eventPoint(e);
      input.x = p.x;
      input.y = p.y;
      var pullY = Math.max(0, input.startY - p.y);
      input.power = clamp(pullY / (height * .34), 0, 1);
      input.curve = clamp((p.x - input.startX) / (width * .34), -1, 1);
      ball.x = clamp(p.x, width / 2 - laneWidthAt(lane.foulY) * .37, width / 2 + laneWidthAt(lane.foulY) * .37);
      ball.curve = input.curve;
    }

    function endInput(e) {
      if (!input.active) return;
      var id = e && e.pointerId == null ? 'mouse' : (e ? e.pointerId : 'mouse');
      if (input.id !== id) return;
      if (e && e.cancelable) e.preventDefault();
      var power = input.power;
      var curve = input.curve;
      input.active = false;
      if (power > .055) launch(power, curve);
      else resetBall();
    }

    function keyboard(e) {
      var t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === ' ' || e.code === 'Space') {
        if (t && t.tagName === 'BUTTON') return; // 포커스된 버튼은 네이티브 클릭에 맡긴다 (Space 이중 시작 방지)
        e.preventDefault();
        if (phase === 'menu') startGame();
        else if (phase === 'aim' && !paused) launch(.72, 0);
        else if (paused) togglePause();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        togglePause();
      } else if (e.key === 'r' || e.key === 'R') {
        startGame();
      }
    }

    function launch(power, curve) {
      if (phase !== 'aim' || paused || resolving) return;
      power = clamp(power, .06, 1);
      curve = clamp(curve, -1, 1);
      input.power = power;
      input.curve = curve;
      ball.vy = -(height * (.52 + power * .82));
      ball.vx = curve * width * (.08 + power * .12);
      ball.curve = curve;
      ball.spin = curve * 9;
      ball.trail.length = 0;
      shotClock = 0;
      setPhase('roll');
      sfx('launch');
      showToast(power > .83 ? 'MAX POWER' : (Math.abs(curve) > .65 ? 'CURVE SPIN' : 'ROLL'), power > .83 ? GOLD : ACCENT);
    }

    function pinCollision(p, b) {
      if (p.down) return false;
      var d = dist(p.x, p.y, b.x, b.y);
      var rr = p.radius + b.r * .82;
      if (d > rr) return false;
      var nx = d < .001 ? 0 : (p.x - b.x) / d;
      var ny = d < .001 ? -1 : (p.y - b.y) / d;
      var impact = Math.sqrt(b.vx * b.vx + b.vy * b.vy);
      p.vx += nx * (impact * .35 + Math.abs(b.vx) * .18);
      p.vy += ny * (impact * .35 + Math.abs(b.vy) * .18);
      p.spin += (b.vx - b.x + p.x) * .001 + ball.spin * .08;
      p.hit = .5;
      if (impact > height * .2 || Math.abs(b.vx) > width * .13) {
        p.down = true;
        p.fallen = 1;
      }
      b.vx *= .88;
      b.vy *= .965;
      burst(p.x, p.y, MAGENTA, 7, .45);
      // v3.6: 핀 충돌 스파크 + 강타 시 슬로모션
      sparkBurst(p.x, p.y, impact > height * .5 ? GOLD : '#d8f6ff', impact > height * .5 ? 10 : 5, impact * .55 + .4);
      if (impact > height * .62) slowmo = Math.max(slowmo, .26);
      flash(p.x, p.y, MAGENTA, 26);
      shake = Math.min(12, shake + 2.5);
      sfx('pin');
      return true;
    }

    // v3.6: 네온 스파크 (선 모양 빠른 파티클)
    function sparkBurst(x, y, color, count, power) {
      for (var i = 0; i < count; i++) {
        var a = Math.random() * TAU;
        var v = (80 + Math.random() * 260) * clamp(power, .4, 2);
        particles.push({
          x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
          life: .28 + Math.random() * .22, max: .5, color: color,
          size: 1.6 + Math.random() * 1.8, gravity: 220, glow: 8, square: true
        });
      }
    }

    function chainCollisions() {
      for (var i = 0; i < pins.length; i++) {
        var a = pins[i];
        for (var j = i + 1; j < pins.length; j++) {
          var b = pins[j];
          if (a.down && b.down) continue;
          var d = dist(a.x, a.y, b.x, b.y);
          var rr = a.radius + b.radius;
          if (d < rr) {
            var dx = d < .001 ? 0 : (b.x - a.x) / d;
            var dy = d < .001 ? 0 : (b.y - a.y) / d;
            var push = (rr - d) * .5;
            a.x -= dx * push;
            a.y -= dy * push;
            b.x += dx * push;
            b.y += dy * push;
            var av = a.vx * dx + a.vy * dy;
            var bv = b.vx * dx + b.vy * dy;
            var impulse = (bv - av) * .74;
            a.vx += dx * impulse;
            a.vy += dy * impulse;
            b.vx -= dx * impulse;
            b.vy -= dy * impulse;
            if (Math.abs(impulse) > height * .05) {
              if (!a.down) { a.down = true; a.fallen = 1; }
              if (!b.down) { b.down = true; b.fallen = 1; }
              burst((a.x + b.x) * .5, (a.y + b.y) * .5, GOLD, 4, .25);
            }
          }
        }
      }
    }

    function updateBall(dt) {
      var speed = Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy);
      if (speed < 2 && ball.y < lane.pinY) {
        ball.vy = -height * .18;
      }
      // v3.6: 핀 덱 뒤로 공이 빠져 화면 위로 날아가는 것을 막는다 (포켓에서 멈춤)
      if (ball.y < lane.topY + 26) {
        ball.y = lane.topY + 26;
        ball.vy = Math.abs(ball.vy) * .08;
        ball.vx *= .45;
      }
      ball.vx += ball.curve * width * .26 * dt * (Math.abs(ball.vy) / height);
      ball.vx *= Math.pow(.993, dt * 60);
      ball.vy *= Math.pow(.997, dt * 60);
      ball.x += ball.vx * dt;
      ball.y += ball.vy * dt;
      var edge = laneWidthAt(ball.y) * .46;
      var center = width / 2;
      if (ball.x < center - edge) {
        ball.x = center - edge;
        ball.vx = Math.abs(ball.vx) * .48;
        ball.curve *= -.62;
        burst(ball.x, ball.y, ACCENT, 3, .2);
      }
      if (ball.x > center + edge) {
        ball.x = center + edge;
        ball.vx = -Math.abs(ball.vx) * .48;
        ball.curve *= -.62;
        burst(ball.x, ball.y, ACCENT, 3, .2);
      }
      ball.trail.push({ x: ball.x, y: ball.y, life: 1 });
      if (ball.trail.length > 26) ball.trail.shift();
      for (var i = 0; i < pins.length; i++) pinCollision(pins[i], ball);
      chainCollisions();
      if (!resolving && (ball.y < lane.topY - height * .06 || (speed < height * .08 && ball.y < lane.pinY))) {
        resolving = true;
        resolveRoll();
      }
    }

    function updatePins(dt) {
      for (var i = 0; i < pins.length; i++) {
        var p = pins[i];
        p.hit = Math.max(0, p.hit - dt * 2.2);
        if (p.down) {
          p.fallen = clamp(p.fallen + dt * 2.5, 0, 1);
          p.angle += (p.spin || .3) * dt * 4;
        }
        p.vx *= Math.pow(.91, dt * 60);
        p.vy *= Math.pow(.91, dt * 60);
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        var center = width / 2;
        var edge = laneWidthAt(p.y) * .46;
        if (p.x < center - edge) { p.x = center - edge; p.vx *= -.35; }
        if (p.x > center + edge) { p.x = center + edge; p.vx *= -.35; }
      }
    }

    function updateParticles(dt) {
      for (var i = particles.length - 1; i >= 0; i--) {
        var p = particles[i];
        p.life -= dt;
        if (p.life <= 0) { particles.splice(i, 1); continue; }
        p.vy += p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
      }
      for (i = flashes.length - 1; i >= 0; i--) {
        flashes[i].life -= dt;
        if (flashes[i].life <= 0) flashes.splice(i, 1);
      }
      shake *= Math.pow(.08, dt);
    }

    function fallenCount() {
      var n = 0;
      for (var i = 0; i < pins.length; i++) if (pins[i].down) n++;
      return n;
    }

    function resolveRoll() {
      var knocked = fallenCount();
      rolls.push(knocked);
      frameRolls.push(knocked);
      var isTen = frame === 10;
      var first = frameRolls.length === 1;
      var second = frameRolls.length === 2;
      var strike = first && knocked === PIN_COUNT;
      var spare = second && frameRolls[0] < PIN_COUNT && frameRolls[0] + knocked >= PIN_COUNT;
      if (strike) {
        strikeStreak += 1;
        if (strikeStreak >= 3) {
          showBanner('TURKEY!', '#ffe06a', '3연속 스트라이크!');
        } else {
          showBanner('STRIKE!', GOLD, strikeStreak > 1 ? strikeStreak + '연속 스트라이크' : '');
        }
        sfx('strike');
        slowmo = Math.max(slowmo, .22);
      } else if (spare) {
        strikeStreak = 0;
        showBanner('SPARE!', GREEN, '다음 프레임 보너스');
        sfx('spare');
      } else if (knocked > 0) {
        if (first) strikeStreak = 0;
        showToast('+' + knocked + ' PINS', ACCENT);
      } else {
        if (first) strikeStreak = 0;
        sfx('miss');
      }
      burst(width / 2, lane.pinY, strike ? GOLD : ACCENT, strike ? 34 : 12, strike ? 1.3 : .45);
      later(function () {
        if (!alive || phase === 'done') return; // 종료 후에는 다음 투구로 부활하지 않음
        if (holdWhilePaused(afterRoll)) return; // 일시정지 중이면 200ms 뒤 재시도
        afterRoll();
      }, strike ? 1050 : 850);

      function afterRoll() {
        if (!alive || phase === 'done') return;
        if (isTen) {
          finishTenth(strike, spare);
        } else if (strike || second || spare) {
          finishFrame();
        } else {
          prepareSecondRoll();
        }
      }
    }

    function prepareSecondRoll() {
      setPhase('between');
      later(function () {
        if (!alive || phase === 'done') return; // 종료 후에는 다음 투구로 부활하지 않음
        if (holdWhilePaused(nextRoll)) return; // 일시정지 중이면 200ms 뒤 재시도
        nextRoll();
      }, 430);

      function nextRoll() {
        if (!alive || phase === 'done') return;
        var standing = pins.filter(function (p) { return !p.down; });
        if (!standing.length) { finishFrame(); return; }
        pins = standing;
        setPhase('aim');
        resetBall();
      }
    }

    function finishFrame() {
      frameRolls = [];
      frame++;
      rollIndex++;
      if (frame > 10) { finishGame(); return; }
      createPins();
      resetBall();
      setPhase('aim');
      updateFrameHud();
    }

    function finishTenth(strike, spare) {
      // 10프레임은 기본 2구 + (스트라이크/스페어 시) 보너스 1구.
      // v3.5: 새 랙을 만들지 않는 경로에서는 쓰러진 핀을 반드시 치워야
      //       다음 투구의 쓰러진 핀 수가 누적되지 않는다(예: 7+2=9, 7+0=7, X+7+2=19).
      if (frameRolls.length === 1) {
        if (strike) createPins(); // 첫 투구 스트라이크 → 보너스용 새 랙
        else pins = pins.filter(function (p) { return !p.down; }); // 2구째는 남은 핀 그대로
        resetBall();
        setPhase('aim');
        updateFrameHud();
        return;
      }
      if (frameRolls.length === 2) {
        if (frameRolls[0] === PIN_COUNT) {
          // 첫 투구 스트라이크 → 3구째 (2구째도 스트라이크면 새 랙, 아니면 남은 핀 그대로)
          if (frameRolls[1] === PIN_COUNT) createPins();
          else pins = pins.filter(function (p) { return !p.down; });
          resetBall();
          setPhase('aim');
          updateFrameHud();
          return;
        }
        if (spare) {
          createPins();
          resetBall();
          setPhase('aim');
          updateFrameHud();
          return;
        }
      }
      finishGame();
    }

    function calculateScore() {
      var score = 0;
      var i = 0;
      var frameNo;
      for (frameNo = 0; frameNo < 10; frameNo++) {
        if (i >= rolls.length) break;
        var first = rolls[i];
        if (first === 10) {
          score += 10 + (rolls[i + 1] || 0) + (rolls[i + 2] || 0);
          i += 1;
        } else {
          var second = rolls[i + 1];
          if (second == null) break;
          score += first + second;
          if (first + second >= 10) score += rolls[i + 2] || 0;
          i += 2;
        }
      }
      return score;
    }

    function frameScoreRows() {
      var rows = [];
      var ri = 0;
      var running = 0;
      for (var f = 1; f <= 10; f++) {
        var a = rolls[ri];
        var b = rolls[ri + 1];
        var c = rolls[ri + 2];
        var cells = [];
        if (a === 10) {
          cells.push('X');
          if (f < 10) ri += 1;
          else {
            if (b != null) cells.push(b === 10 ? 'X' : b);
            if (c != null) cells.push(c === 10 ? 'X' : c);
            ri += 1;
          }
        } else {
          cells.push(a == null ? '' : a);
          if (b != null) cells.push(a + b >= 10 ? '/' : b);
          ri += f === 10 ? 2 : 2;
          if (f === 10 && c != null) cells.push(c === 10 ? 'X' : c);
        }
        var framePoints = calculateFramePoints(f);
        running = framePoints;
        rows.push({ f: f, cells: cells, score: framePoints || '' });
      }
      return rows;
    }

    function calculateFramePoints(target) {
      var score = 0;
      var i = 0;
      var completed = 0;
      while (i < rolls.length && completed < target) {
        var a = rolls[i];
        if (a === 10) {
          if (rolls[i + 1] == null || rolls[i + 2] == null) return completed === target - 1 ? '' : score;
          score += 10 + rolls[i + 1] + rolls[i + 2];
          i += 1;
        } else {
          if (rolls[i + 1] == null) return completed === target - 1 ? '' : score;
          score += a + rolls[i + 1];
          if (a + rolls[i + 1] === 10) {
            if (rolls[i + 2] == null) return completed === target - 1 ? '' : score;
            score += rolls[i + 2];
          }
          i += 2;
        }
        completed++;
      }
      return completed >= target ? score : '';
    }

    function finishGame() {
      totalScore = calculateScore();
      saveBest(totalScore);
      setPhase('done');
      if (api && api.addCoins) {
        var coins = Math.min(40, Math.max(1, Math.round(totalScore / 30)));
        try { api.addCoins(coins, '네온 스트라이크 볼링 점수'); } catch (e) {}
      }
      sfx(totalScore >= 200 ? 'strike' : 'coin');
      renderResults();
    }

    function renderResults() {
      resultPanel.textContent = '';
      var heading = make('h1', { text: totalScore >= 200 ? 'NEON PERFECT RUN' : '게임 종료' });
      var sub = make('p', { text: '최종 점수 ' + fmt(totalScore) + '점 · 최고 기록 ' + fmt(best) + '점' });
      resultPanel.appendChild(heading);
      resultPanel.appendChild(sub);
      var table = make('table', { className: 'nb-table' });
      var tr = make('tr');
      for (var h = 1; h <= 10; h++) tr.appendChild(make('th', { text: String(h) }));
      table.appendChild(tr);
      var valueRow = make('tr');
      var rows = frameScoreRows();
      rows.forEach(function (row) {
        valueRow.appendChild(make('td', { text: row.cells.join(' ') + (row.score !== '' ? ' · ' + row.score : '') }));
      });
      table.appendChild(valueRow);
      resultPanel.appendChild(table);
      var actions = make('div', { className: 'nb-actions' });
      var again = make('button', { className: 'nb-button', type: 'button', text: '다시 플레이' });
      var close = make('button', { className: 'nb-button alt', type: 'button', text: '메뉴로' });
      var hub = make('button', { className: 'nb-button alt', type: 'button', text: '허브로' });
      actions.appendChild(again);
      actions.appendChild(close);
      actions.appendChild(hub);
      resultPanel.appendChild(actions);
      on(again, 'click', startGame);
      on(hub, 'click', function () { try { if (api && api.back) api.back(); } catch (e) {} });
      on(close, 'click', function () {
        resultOverlay.classList.add('nb-hidden');
        startOverlay.classList.remove('nb-hidden');
        setPhase('menu');
      });
      resultOverlay.classList.remove('nb-hidden');
    }

    function drawBackground(t) {
      var bg = ctx.createLinearGradient(0, 0, width, height);
      bg.addColorStop(0, '#05091c');
      bg.addColorStop(.55, '#0a1230');
      bg.addColorStop(1, '#17051e');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);
      var glow = ctx.createRadialGradient(width * .5, height * .28, 4, width * .5, height * .28, width * .7);
      glow.addColorStop(0, 'rgba(32,123,220,.18)');
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      for (var i = 0; i < 55; i++) {
        var x = (hashNoise(i * 5.7) * width + t * (i % 3 - 1) * .004) % width;
        if (x < 0) x += width;
        var y = hashNoise(i * 17.2) * height * .75;
        var a = .16 + hashNoise(i * 2.7) * .38;
        ctx.fillStyle = i % 3 ? 'rgba(98,246,255,' + a + ')' : 'rgba(255,79,216,' + a + ')';
        ctx.fillRect(x, y, 1 + hashNoise(i) * 1.5, 1 + hashNoise(i + 4) * 1.5);
      }
    }

    // v3.6: 오일 패턴 캐시 (기하가 바뀔 때만 좌표 계산 → 매 프레임 비용 최소)
    var oilCache = null, oilKey = '';
    function oilStrokes() {
      var key = width + 'x' + height;
      if (oilKey === key && oilCache) return oilCache;
      oilKey = key;
      var out = [];
      var topY = lane.topY, bottomY = lane.foulY + height * .08;
      for (var oi = 0; oi < 7; oi++) {
        var on = (oi - 3) / 3;
        var oyA = lerp(topY, bottomY, .14), oyB = lerp(topY, bottomY, .95);
        var oxA = laneXAt(oyA, on * .52), oxB = laneXAt(oyB, on * .84);
        out.push({
          col: oi % 3 === 0 ? 'rgba(255,79,216,.13)' : (oi % 3 === 1 ? 'rgba(98,246,255,.12)' : 'rgba(196,168,255,.11)'),
          lw: 5 + (oi % 3) * 5,
          ax: oxA, ay: oyA, bx: oxB, by: oyB,
          cx: (oxA + oxB) / 2 + (oi % 2 ? 10 : -10), cy: (oyA + oyB) / 2
        });
      }
      oilCache = out;
      return out;
    }

    function drawLane(t) {
      var cx = width / 2;
      var topY = lane.topY;
      var bottomY = lane.foulY + height * .08;
      var topW = lane.topW;
      var botW = lane.bottomW;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx - topW / 2, topY);
      ctx.lineTo(cx + topW / 2, topY);
      ctx.lineTo(cx + botW / 2, bottomY);
      ctx.lineTo(cx - botW / 2, bottomY);
      ctx.closePath();
      var laneGrad = ctx.createLinearGradient(0, topY, 0, bottomY);
      laneGrad.addColorStop(0, '#10265c');
      laneGrad.addColorStop(.42, '#0b4774');
      laneGrad.addColorStop(1, '#09233f');
      ctx.fillStyle = laneGrad;
      ctx.shadowColor = 'rgba(55,190,255,.35)';
      ctx.shadowBlur = 26;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(98,246,255,.82)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.clip();
      // v3.6: 레인 네온 오일 패턴 — 정적 레이어는 한 번만 그려 캐시하고, 시머는 얇은 띠로(60fps)
      var strokes = oilStrokes();
      for (var si = 0; si < strokes.length; si++) {
        var sk = strokes[si];
        ctx.strokeStyle = sk.col;
        ctx.lineWidth = sk.lw;
        ctx.beginPath();
        ctx.moveTo(sk.ax, sk.ay);
        ctx.quadraticCurveTo(sk.cx, sk.cy, sk.bx, sk.by);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(255,209,102,.22)';
      ctx.lineWidth = 1.4;
      var brkY = lerp(topY, bottomY, .58);
      for (var cv = 0; cv < 3; cv++) {
        var cw2 = laneWidthAt(brkY) * (.2 + cv * .1);
        ctx.beginPath();
        ctx.moveTo(width / 2 - cw2, brkY + cv * 9);
        ctx.quadraticCurveTo(width / 2, brkY + cv * 9 - 12, width / 2 + cw2, brkY + cv * 9);
        ctx.stroke();
      }
      var oilT = t / 1000;
      for (var oi = 0; oi < 3; oi++) {
        var shY = lerp(topY, bottomY, ((oilT * .09 + oi / 3) % 1));
        var shW = laneWidthAt(shY);
        ctx.globalAlpha = .07 + .05 * Math.sin(oilT * 2 + oi);
        ctx.fillStyle = oi === 1 ? 'rgba(98,246,255,1)' : 'rgba(255,120,220,1)';
        ctx.fillRect(width / 2 - shW * .44, shY, shW * .88, 2 + oi);
        ctx.globalAlpha = 1;
      }
      for (var i = 0; i < 12; i++) {
        var p = i / 12;
        var y = lerp(topY, bottomY, p);
        var w = lerp(topW, botW, p);
        ctx.strokeStyle = 'rgba(98,246,255,' + (.06 + p * .06) + ')';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(cx - w / 2, y);
        ctx.lineTo(cx + w / 2, y);
        ctx.stroke();
      }
      for (i = -3; i <= 3; i++) {
        var n = i / 3;
        ctx.strokeStyle = i === 0 ? 'rgba(255,255,255,.19)' : 'rgba(255,79,216,.18)';
        ctx.lineWidth = i === 0 ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(laneXAt(topY, n), topY);
        ctx.lineTo(laneXAt(bottomY, n), bottomY);
        ctx.stroke();
      }
      for (i = 0; i < 8; i++) {
        var dotP = .11 + i * .095;
        var dotY = lerp(topY, bottomY, dotP);
        var dotW = laneWidthAt(dotY) * .27;
        for (var j = -1; j <= 1; j++) {
          ctx.fillStyle = 'rgba(255,209,102,.7)';
          ctx.shadowColor = GOLD;
          ctx.shadowBlur = 6;
          ctx.beginPath();
          ctx.arc(cx + j * dotW * .34, dotY, 2.2, 0, TAU);
          ctx.fill();
        }
      }
      ctx.restore();
      ctx.save();
      var foul = lane.foulY;
      ctx.strokeStyle = 'rgba(255,79,216,.75)';
      ctx.shadowColor = MAGENTA;
      ctx.shadowBlur = 12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx - laneWidthAt(foul) * .48, foul);
      ctx.lineTo(cx + laneWidthAt(foul) * .48, foul);
      ctx.stroke();
      ctx.restore();
      drawGutters(t);
    }

    function drawGutters(t) {
      var cx = width / 2;
      ctx.save();
      ctx.lineWidth = Math.max(5, width * .012);
      ctx.shadowBlur = 15;
      ctx.shadowColor = MAGENTA;
      ctx.strokeStyle = 'rgba(255,79,216,.68)';
      ctx.beginPath();
      ctx.moveTo(cx - lane.topW / 2 - 10, lane.topY);
      ctx.lineTo(cx - lane.bottomW / 2 - 14, lane.foulY + height * .08);
      ctx.moveTo(cx + lane.topW / 2 + 10, lane.topY);
      ctx.lineTo(cx + lane.bottomW / 2 + 14, lane.foulY + height * .08);
      ctx.stroke();
      ctx.shadowColor = ACCENT;
      ctx.strokeStyle = 'rgba(98,246,255,.4)';
      ctx.lineWidth = 1;
      ctx.setLineDash([5, 10]);
      ctx.lineDashOffset = -t / 70;
      ctx.beginPath();
      ctx.moveTo(cx - lane.topW / 2 - 18, lane.topY);
      ctx.lineTo(cx - lane.bottomW / 2 - 23, lane.foulY + height * .08);
      ctx.moveTo(cx + lane.topW / 2 + 18, lane.topY);
      ctx.lineTo(cx + lane.bottomW / 2 + 23, lane.foulY + height * .08);
      ctx.stroke();
      ctx.restore();
    }

    function drawPins(t) {
      for (var i = 0; i < pins.length; i++) {
        var p = pins[i];
        var scale = clamp(1 - (p.y - lane.topY) / height * .22, .72, 1.04);
        var r = p.radius * scale;
        ctx.save();
        ctx.translate(p.x, p.y);
        if (p.down) {
          ctx.rotate(p.angle * p.fallen);
          ctx.globalAlpha = 1 - p.fallen * .06;
        }
        ctx.shadowColor = p.hit > 0 ? GOLD : 'rgba(255,255,255,.65)';
        ctx.shadowBlur = p.hit > 0 ? 18 : 8;
        var pinGrad = ctx.createLinearGradient(-r, -r * 2.2, r, r * 2.2);
        pinGrad.addColorStop(0, '#ffffff');
        pinGrad.addColorStop(.5, '#e8f5ff');
        pinGrad.addColorStop(1, '#9cb6d5');
        ctx.fillStyle = pinGrad;
        ctx.beginPath();
        ctx.ellipse(0, 0, r * .74, r * 1.35, 0, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#ff4f89';
        ctx.fillRect(-r * .56, -r * .42, r * 1.12, Math.max(2, r * .23));
        ctx.fillStyle = 'rgba(255,255,255,.9)';
        ctx.beginPath();
        ctx.arc(-r * .22, -r * .54, r * .15, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    }

    function drawBall(t) {
      if (phase === 'done' || phase === 'menu') return;
      var spd = clamp(Math.sqrt(ball.vx * ball.vx + ball.vy * ball.vy) / (height * .95), 0, 1);
      var spinCol = ball.spin > 0 ? '255,79,216' : (ball.spin < 0 ? '98,246,255' : '190,230,255');
      // v3.6: 회전 스핀 트레일 — 커브 방향에 따라 색이 바뀌고 빠를수록 길고 진하다
      for (var i = 0; i < ball.trail.length; i++) {
        var tr = ball.trail[i];
        var k = i / ball.trail.length;
        var alpha = k * (.14 + spd * .34);
        ctx.fillStyle = 'rgba(' + spinCol + ',' + alpha.toFixed(3) + ')';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, ball.r * (0.14 + k * (0.5 + spd * 0.3)), 0, TAU);
        ctx.fill();
      }
      // 스핀 스월 링
      if (phase === 'roll' && spd > .05) {
        ctx.save();
        ctx.globalAlpha = .35 + spd * .35;
        ctx.strokeStyle = 'rgba(' + spinCol + ',.85)';
        ctx.lineWidth = 2;
        var swirl = t / 240 + (ball.spin || 0);
        ctx.beginPath();
        ctx.ellipse(ball.x, ball.y, ball.r * 1.9, ball.r * .8, swirl % TAU, 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
      ctx.save();
      ctx.translate(ball.x, ball.y);
      var spinAngle = t / 70 * ball.spin;
      ctx.rotate(spinAngle);
      var grad = ctx.createRadialGradient(-ball.r * .35, -ball.r * .45, 2, 0, 0, ball.r * 1.4);
      grad.addColorStop(0, '#ffffff');
      grad.addColorStop(.28, '#b9f9ff');
      grad.addColorStop(.65, '#3c9eff');
      grad.addColorStop(1, '#14205f');
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = 24;
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r, 0, TAU);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255,255,255,.76)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, ball.r * .66, -.8, 1.6);
      ctx.stroke();
      ctx.fillStyle = '#09132e';
      for (i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(-ball.r * .2 + i * ball.r * .2, -ball.r * .12, ball.r * .1, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }

    function drawAim(t) {
      if (phase !== 'aim' || paused) return;
      var power = input.active ? input.power : 0;
      var curve = input.active ? input.curve : 0;
      if (input.active) {
        var targetX = ball.x + curve * width * .18;
        var targetY = ball.y - (80 + power * height * .55);
        ctx.save();
        ctx.setLineDash([6, 9]);
        ctx.lineDashOffset = -t / 50;
        ctx.strokeStyle = power > .78 ? GOLD : ACCENT;
        ctx.shadowColor = ctx.strokeStyle;
        ctx.shadowBlur = 12;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(ball.x, ball.y);
        ctx.quadraticCurveTo(ball.x + curve * width * .05, ball.y - height * .25, targetX, targetY);
        ctx.stroke();
        ctx.restore();
        var meterW = Math.min(180, width * .32);
        var meterX = width / 2 - meterW / 2;
        var meterY = lane.foulY + ball.r * 2.8;
        ctx.fillStyle = 'rgba(4,12,30,.78)';
        roundedRect(ctx, meterX, meterY, meterW, 10, 5);
        ctx.fill();
        ctx.fillStyle = power > .78 ? GOLD : ACCENT;
        roundedRect(ctx, meterX, meterY, meterW * power, 10, 5);
        ctx.fill();
        ctx.font = '900 11px ' + FONT;
        ctx.textAlign = 'center';
        ctx.fillStyle = '#e8fbff';
        ctx.fillText('POWER ' + Math.round(power * 100) + '%   CURVE ' + Math.round(curve * 100), width / 2, meterY + 27);
        ctx.textAlign = 'start';
      }
    }

    function drawParticles() {
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        var alpha = clamp(p.life / p.max, 0, 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.shadowColor = p.color;
        ctx.shadowBlur = p.glow;
        if (p.square) {
          ctx.translate(p.x, p.y);
          ctx.rotate((1 - alpha) * 4);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * alpha, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }
      for (i = 0; i < flashes.length; i++) {
        var f = flashes[i];
        var q = 1 - f.life / f.max;
        ctx.save();
        ctx.globalAlpha = (1 - q) * .65;
        ctx.strokeStyle = f.color;
        ctx.shadowColor = f.color;
        ctx.shadowBlur = 18;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius * easeOut(q), 0, TAU);
        ctx.stroke();
        ctx.restore();
      }
    }

    function render(t) {
      if (!alive) return;
      var dtRaw = lastTs ? Math.min(.032, (t - lastTs) / 1000) : .016;
      lastTs = t;
      // v3.6: 핀 강타 순간 짧은 슬로모션 (연출용, 실제 시간은 dtRaw로 흐름)
      if (slowmo > 0) slowmo = Math.max(0, slowmo - dtRaw);
      var dt = dtRaw * (slowmo > 0 ? .34 : 1);
      if (boardBanner) boardBanner.t += dtRaw;
      if (!paused && phase === 'roll') {
        shotClock += dt;
        updateBall(dt);
        updatePins(dt);
        if (shotClock > 5.4 && !resolving) { resolving = true; resolveRoll(); }
      }
      if (!paused) updateParticles(dt);
      ctx.save();
      var sx = shake ? (Math.random() - .5) * shake : 0;
      var sy = shake ? (Math.random() - .5) * shake : 0;
      ctx.translate(sx, sy);
      drawBackground(t);
      drawLane(t);
      drawPins(t);
      drawBall(t);
      drawAim(t);
      drawParticles();
      drawBanner(t);
      // 슬로모션 비네트
      if (slowmo > 0) {
        var sv = slowmo / .26;
        var vg = ctx.createRadialGradient(width / 2, height * .55, width * .2, width / 2, height * .55, width * .85);
        vg.addColorStop(0, 'rgba(0,0,0,0)');
        vg.addColorStop(1, 'rgba(10,20,48,' + (.45 * sv).toFixed(2) + ')');
        ctx.fillStyle = vg;
        ctx.fillRect(0, 0, width, height);
      }
      ctx.restore();
      raf = requestAnimationFrame(render);
    }

    function onVisibility() {
      if (document.hidden && phase !== 'menu' && phase !== 'done' && !paused) togglePause();
    }

    on(startBtn, 'click', startGame);
    on(helpBtn, 'click', handleHelp);
    on(startHubBtn, 'click', function () { try { if (api && api.back) api.back(); } catch (e) {} });
    on(pauseHubBtn, 'click', function () { try { if (api && api.back) api.back(); } catch (e) {} });
    on(resumeBtn, 'click', togglePause);
    on(pauseBtn, 'click', togglePause);
    on(resetBtn, 'click', startGame);
    on(canvas, 'pointerdown', beginInput);
    on(canvas, 'pointermove', moveInput);
    on(canvas, 'pointerup', endInput);
    on(canvas, 'pointercancel', endInput);
    on(canvas, 'pointerleave', function (e) { if (input.active && e.pointerType === 'mouse') endInput(e); });
    on(window, 'keydown', keyboard);
    on(document, 'visibilitychange', onVisibility);
    if (window.ResizeObserver) {
      resizeObserver = new ResizeObserver(resize);
      resizeObserver.observe(root);
    } else {
      on(window, 'resize', resize);
    }
    loadBest();
    resize();
    createPins();
    resetBall();
    raf = requestAnimationFrame(render);

    return {
      destroy: function () {
        if (!alive) return;
        alive = false;
        if (raf) cancelAnimationFrame(raf);
        raf = 0;
        timers.forEach(function (id) { clearTimeout(id); });
        timers.length = 0;
        listeners.splice(0).forEach(function (off) { try { off(); } catch (e) {} });
        if (resizeObserver) { try { resizeObserver.disconnect(); } catch (e) {} }
        resizeObserver = null;
        audioNodes.splice(0).forEach(function (node) {
          try { node.stop && node.stop(); } catch (e) {}
          try { node.disconnect && node.disconnect(); } catch (e) {}
        });
        if (audio) { try { audio.close(); } catch (e) {} }
        audio = null;
        particles.length = 0;
        flashes.length = 0;
        if (style && style.parentNode) style.parentNode.removeChild(style);
        if (root && root.parentNode) root.parentNode.removeChild(root);
      },
      pause: togglePause,
      resize: resize,
      __qa: {
        state: function () {
          return { phase: phase, frame: frame, rolls: rolls.slice(), frameRolls: frameRolls.slice(), score: totalScore, best: best, paused: paused, pinsDown: fallenCount(), ball: { x: Math.round(ball.x), y: Math.round(ball.y) }, slowmo: +slowmo.toFixed(2), banner: boardBanner ? boardBanner.text : null, strikeStreak: strikeStreak, particles: particles.length };
        },
        start: startGame,
        launch: function (power, curve) { launch(power == null ? 0.72 : power, curve || 0); },
        // v3.5 검증용: 프레임·핀을 직접 세팅해 10프레임 룰을 시뮬레이션한다
        scoreFor: function (list) {
          var keep = rolls;
          rolls = (list || []).slice();
          var s = calculateScore();
          rolls = keep;
          return s;
        },
        setFrame: function (n) {
          frame = n;
          frameRolls = [];
          rolls = [];
          totalScore = 0;
          resolving = false;
          createPins();
          resetBall();
          setPhase('aim');
          updateFrameHud();
        },
        setRolls: function (list) {
          rolls = (list || []).slice();
          frameRolls = [];
          totalScore = calculateScore();
          updateFrameHud();
        },
        knock: function (n) {
          var standing = pins.filter(function (p) { return !p.down; });
          for (var i = 0; i < n && i < standing.length; i++) { standing[i].down = true; standing[i].fallen = 1; }
          resolving = true;
          setPhase('roll');
          resolveRoll();
        },
        tick: function (dt) {
          dt = dt || 0.016;
          if (phase === 'roll') { updateBall(dt); updatePins(dt); }
          updateParticles(dt);
        },
        forceOver: function () { if (phase !== 'done') finishGame(); },
        banner: function (t, sub) { showBanner(t || 'STRIKE!', GOLD, sub || ''); },
        canvasBox: function () { var r = canvas.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }
      }
    };
  }

  var definition = {
    id: GAME_ID,
    title: TITLE,
    emoji: '🎳',
    icon: '🎳',
    genre: 'action',
    badge: '스포츠·아케이드',
    accent: ACCENT,
    desc: '10프레임 정식 볼링 룰과 스트라이크·스페어 보너스, 드래그 파워·커브 스핀, 10핀 연쇄 물리 충돌을 즐기는 60fps 네온 볼링.',
    keywords: '볼링 bowling 스트라이크 스페어 핀 스포츠 아케이드 커브 스핀 네온',
    bestKey: BEST_KEY,
    best: function (value) { return fmt(value) + '점'; },
    bestBetter: function (value, current) { return value > current; },
    preview: function (ctx, w, h, t) { createPreview(ctx, w, h, t); },
    mount: mount,
    create: mount
  };

  GL.register(definition);
})();
