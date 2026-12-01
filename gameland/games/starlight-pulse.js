(function (global) {
  'use strict';

  var GAME_ID = 'starlight-pulse';
  var GAME_NAME = '별자리 펄스';
  var GAME_ICON = '✨';
  var GAME_GENRE = '기억·관찰';
  var GAME_DESC = '밤하늘에 번쩍이는 별자리 신호의 순서와 위치를 기억해 빠르게 재현하세요!';
  var ACCENTS = ['#7c5cff', '#00f0ff'];

  var LOGIC_W = 480;
  var LOGIC_H = 854;
  var MAX_DPR = 2;
  var MAX_COINS_PER_RUN = 40;
  var MAX_LIVES = 3;
  var FEVER_THRESHOLD = 100;
  var FEVER_DURATION = 9.0;

  var NODE_PALETTE = [
    { main: '#00f0ff', glow: 'rgba(0, 240, 255, 0.72)', soft: 'rgba(0, 240, 255, 0.18)' },
    { main: '#7c5cff', glow: 'rgba(124, 92, 255, 0.72)', soft: 'rgba(124, 92, 255, 0.18)' },
    { main: '#ff4fd8', glow: 'rgba(255, 79, 216, 0.72)', soft: 'rgba(255, 79, 216, 0.18)' },
    { main: '#38ff9c', glow: 'rgba(56, 255, 156, 0.72)', soft: 'rgba(56, 255, 156, 0.18)' },
    { main: '#ffd166', glow: 'rgba(255, 209, 102, 0.72)', soft: 'rgba(255, 209, 102, 0.18)' },
    { main: '#ff7b54', glow: 'rgba(255, 123, 84, 0.72)', soft: 'rgba(255, 123, 84, 0.18)' }
  ];

  var KEY_LABELS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', 'Q', 'W'];

  var STAGE_PRESETS = [
    { minStage: 1,  layout: 'hex6',     seqLen: 3, showDur: 0.62, gapDur: 0.24, timePerStep: 2.6, doubleRate: 0.00, decoyRate: 0.00, reverseChance: 0.00 },
    { minStage: 2,  layout: 'hex6',     seqLen: 4, showDur: 0.56, gapDur: 0.22, timePerStep: 2.4, doubleRate: 0.00, decoyRate: 0.00, reverseChance: 0.00 },
    { minStage: 3,  layout: 'ring7',    seqLen: 4, showDur: 0.52, gapDur: 0.20, timePerStep: 2.3, doubleRate: 0.15, decoyRate: 0.00, reverseChance: 0.00 },
    { minStage: 4,  layout: 'oct8',     seqLen: 5, showDur: 0.48, gapDur: 0.19, timePerStep: 2.1, doubleRate: 0.20, decoyRate: 0.12, reverseChance: 0.00 },
    { minStage: 5,  layout: 'grid9',    seqLen: 5, showDur: 0.45, gapDur: 0.18, timePerStep: 2.0, doubleRate: 0.22, decoyRate: 0.16, reverseChance: 0.25 },
    { minStage: 7,  layout: 'grid9',    seqLen: 6, showDur: 0.41, gapDur: 0.16, timePerStep: 1.85, doubleRate: 0.25, decoyRate: 0.20, reverseChance: 0.30 },
    { minStage: 9,  layout: 'const10',  seqLen: 6, showDur: 0.38, gapDur: 0.15, timePerStep: 1.75, doubleRate: 0.28, decoyRate: 0.24, reverseChance: 0.35 },
    { minStage: 11, layout: 'const12',  seqLen: 7, showDur: 0.35, gapDur: 0.14, timePerStep: 1.65, doubleRate: 0.30, decoyRate: 0.26, reverseChance: 0.40 },
    { minStage: 14, layout: 'const12',  seqLen: 8, showDur: 0.31, gapDur: 0.12, timePerStep: 1.50, doubleRate: 0.34, decoyRate: 0.30, reverseChance: 0.45 }
  ];

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    var inv = 1 - clamp(t, 0, 1);
    return 1 - inv * inv * inv;
  }

  function easeOutBack(t) {
    var c1 = 1.70158;
    var c3 = c1 + 1;
    var x = clamp(t, 0, 1) - 1;
    return 1 + c3 * x * x * x + c1 * x * x;
  }

  function randRange(min, max) {
    return min + Math.random() * (max - min);
  }

  function randInt(min, max) {
    return Math.floor(randRange(min, max + 1));
  }

  function safeSfx(api, method) {
    if (!api || !api.sfx || typeof api.sfx !== 'object') {
      return;
    }
    var fn = api.sfx[method];
    if (typeof fn === 'function') {
      try {
        fn.call(api.sfx);
      } catch (e) {
        // ignore audio context errors
      }
    }
  }

  function isEditableElement(el) {
    if (!el || !el.tagName) {
      return false;
    }
    var tag = el.tagName.toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  function getStageConfig(stage) {
    var chosen = STAGE_PRESETS[0];
    for (var i = 0; i < STAGE_PRESETS.length; i++) {
      if (stage >= STAGE_PRESETS[i].minStage) {
        chosen = STAGE_PRESETS[i];
      }
    }
    var extra = Math.max(0, stage - 14);
    return {
      layout: chosen.layout,
      seqLen: Math.min(12, chosen.seqLen + Math.floor(extra / 3)),
      showDur: Math.max(0.24, chosen.showDur - extra * 0.008),
      gapDur: Math.max(0.09, chosen.gapDur - extra * 0.004),
      timePerStep: Math.max(1.15, chosen.timePerStep - extra * 0.02),
      doubleRate: Math.min(0.45, chosen.doubleRate + extra * 0.01),
      decoyRate: Math.min(0.40, chosen.decoyRate + extra * 0.01),
      reverseChance: Math.min(0.55, chosen.reverseChance + extra * 0.01)
    };
  }

  function buildConstellationNodes(layoutName) {
    var cx = LOGIC_W * 0.5;
    var cy = 448;
    var raw = [];
    var i, angle, r;

    if (layoutName === 'hex6') {
      for (i = 0; i < 6; i++) {
        angle = -Math.PI * 0.5 + (i * Math.PI * 2) / 6;
        raw.push({ x: cx + Math.cos(angle) * 140, y: cy + Math.sin(angle) * 150, radius: 36 });
      }
    } else if (layoutName === 'ring7') {
      raw.push({ x: cx, y: cy, radius: 35 });
      for (i = 0; i < 6; i++) {
        angle = -Math.PI * 0.5 + (i * Math.PI * 2) / 6;
        raw.push({ x: cx + Math.cos(angle) * 148, y: cy + Math.sin(angle) * 158, radius: 34 });
      }
    } else if (layoutName === 'oct8') {
      for (i = 0; i < 8; i++) {
        angle = -Math.PI * 0.5 + (i * Math.PI * 2) / 8;
        r = i % 2 === 0 ? 154 : 136;
        raw.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * (r + 14), radius: 32 });
      }
    } else if (layoutName === 'grid9') {
      var cols = 3;
      var rows = 3;
      var sx = 128;
      var sy = 132;
      for (var row = 0; row < rows; row++) {
        for (var col = 0; col < cols; col++) {
          var offsetX = (col - 1) * sx;
          var offsetY = (row - 1) * sy;
          raw.push({ x: cx + offsetX, y: cy + offsetY, radius: 32 });
        }
      }
    } else if (layoutName === 'const10') {
      for (i = 0; i < 2; i++) {
        raw.push({ x: cx + (i === 0 ? -62 : 62), y: cy, radius: 29 });
      }
      for (i = 0; i < 8; i++) {
        angle = -Math.PI * 0.5 + (i * Math.PI * 2) / 8;
        raw.push({ x: cx + Math.cos(angle) * 162, y: cy + Math.sin(angle) * 174, radius: 29 });
      }
    } else {
      var rows12 = 4;
      var cols12 = 3;
      var sx12 = 124;
      var sy12 = 108;
      for (var r12 = 0; r12 < rows12; r12++) {
        for (var c12 = 0; c12 < cols12; c12++) {
          raw.push({
            x: cx + (c12 - 1) * sx12,
            y: cy + (r12 - 1.5) * sy12,
            radius: 28
          });
        }
      }
    }

    var nodes = [];
    for (i = 0; i < raw.length; i++) {
      var pal = NODE_PALETTE[i % NODE_PALETTE.length];
      nodes.push({
        id: i,
        x: raw[i].x,
        y: raw[i].y,
        baseX: raw[i].x,
        baseY: raw[i].y,
        radius: raw[i].radius,
        keyLabel: KEY_LABELS[i] || '',
        color: pal.main,
        glow: pal.glow,
        soft: pal.soft,
        flash: 0,
        flashKind: 'normal',
        pulsePhase: randRange(0, Math.PI * 2),
        errorFlash: 0,
        successFlash: 0,
        hover: 0,
        doublePending: false
      });
    }
    return nodes;
  }

  function buildConstellationEdges(nodes) {
    var edges = [];
    for (var i = 0; i < nodes.length; i++) {
      var bestA = -1;
      var bestB = -1;
      var distA = 1e9;
      var distB = 1e9;
      for (var j = 0; j < nodes.length; j++) {
        if (i === j) {
          continue;
        }
        var dx = nodes[i].baseX - nodes[j].baseX;
        var dy = nodes[i].baseY - nodes[j].baseY;
        var d = Math.hypot(dx, dy);
        if (d < distA) {
          distB = distA;
          bestB = bestA;
          distA = d;
          bestA = j;
        } else if (d < distB) {
          distB = d;
          bestB = j;
        }
      }
      var pairs = [bestA, bestB];
      for (var p = 0; p < pairs.length; p++) {
        var target = pairs[p];
        if (target < 0) {
          continue;
        }
        var a = Math.min(i, target);
        var b = Math.max(i, target);
        var exists = false;
        for (var e = 0; e < edges.length; e++) {
          if (edges[e][0] === a && edges[e][1] === b) {
            exists = true;
            break;
          }
        }
        if (!exists) {
          edges.push([a, b]);
        }
      }
    }
    return edges;
  }

  function drawStarShape(ctx, cx, cy, spikes, outerR, innerR) {
    var rot = (Math.PI / 2) * 3;
    var step = Math.PI / spikes;
    ctx.beginPath();
    ctx.moveTo(cx, cy - outerR);
    for (var i = 0; i < spikes; i++) {
      ctx.lineTo(cx + Math.cos(rot) * outerR, cy + Math.sin(rot) * outerR);
      rot += step;
      ctx.lineTo(cx + Math.cos(rot) * innerR, cy + Math.sin(rot) * innerR);
      rot += step;
    }
    ctx.lineTo(cx, cy - outerR);
    ctx.closePath();
  }

  function drawRoundedRect(ctx, x, y, w, h, r) {
    var rr = Math.min(r, w * 0.5, h * 0.5);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function preview(ctx, w, h, t) {
    var time = typeof t === 'number' ? t : 0;
    ctx.save();

    var bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, '#07091a');
    bg.addColorStop(0.5, '#111536');
    bg.addColorStop(1, '#090b1f');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    var neb1 = ctx.createRadialGradient(w * 0.25, h * 0.28, 4, w * 0.25, h * 0.28, Math.max(w, h) * 0.45);
    neb1.addColorStop(0, 'rgba(124, 92, 255, 0.32)');
    neb1.addColorStop(1, 'rgba(124, 92, 255, 0)');
    ctx.fillStyle = neb1;
    ctx.fillRect(0, 0, w, h);

    var neb2 = ctx.createRadialGradient(w * 0.78, h * 0.72, 4, w * 0.78, h * 0.72, Math.max(w, h) * 0.45);
    neb2.addColorStop(0, 'rgba(0, 240, 255, 0.26)');
    neb2.addColorStop(1, 'rgba(0, 240, 255, 0)');
    ctx.fillStyle = neb2;
    ctx.fillRect(0, 0, w, h);

    for (var s = 0; s < 26; s++) {
      var sx = ((s * 73.13 + time * (8 + (s % 3) * 6)) % (w + 16)) - 8;
      var sy = ((s * 41.7 + Math.sin(time + s) * 4) % h + h) % h;
      var alpha = 0.28 + 0.52 * (0.5 + 0.5 * Math.sin(time * 2.4 + s));
      ctx.fillStyle = 'rgba(220, 235, 255, ' + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(sx, sy, (s % 3) * 0.55 + 0.8, 0, Math.PI * 2);
      ctx.fill();
    }

    var cx = w * 0.5;
    var cy = h * 0.52;
    var rx = Math.min(w, h) * 0.30;
    var ry = Math.min(w, h) * 0.28;
    var pts = [];
    for (var i = 0; i < 6; i++) {
      var a = -Math.PI * 0.5 + (i * Math.PI * 2) / 6 + Math.sin(time * 0.35) * 0.08;
      pts.push({
        x: cx + Math.cos(a) * rx,
        y: cy + Math.sin(a) * ry,
        color: NODE_PALETTE[i].main
      });
    }

    ctx.strokeStyle = 'rgba(130, 155, 255, 0.22)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (var e = 0; e < pts.length; e++) {
      var nxt = pts[(e + 1) % pts.length];
      ctx.moveTo(pts[e].x, pts[e].y);
      ctx.lineTo(nxt.x, nxt.y);
    }
    ctx.stroke();

    var seq = [0, 2, 4, 1, 3, 5];
    var stepFloat = (time * 1.6) % seq.length;
    var stepIdx = Math.floor(stepFloat);
    var frac = stepFloat - stepIdx;
    var curNode = pts[seq[stepIdx]];
    var prevNode = pts[seq[(stepIdx + seq.length - 1) % seq.length]];

    var beamGrad = ctx.createLinearGradient(prevNode.x, prevNode.y, curNode.x, curNode.y);
    beamGrad.addColorStop(0, 'rgba(124, 92, 255, 0.12)');
    beamGrad.addColorStop(1, '#00f0ff');
    ctx.strokeStyle = beamGrad;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(prevNode.x, prevNode.y);
    ctx.lineTo(lerp(prevNode.x, curNode.x, easeOutCubic(Math.min(1, frac * 1.8))), lerp(prevNode.y, curNode.y, easeOutCubic(Math.min(1, frac * 1.8))));
    ctx.stroke();

    for (var n = 0; n < pts.length; n++) {
      var isLit = n === seq[stepIdx];
      var nr = Math.max(6, Math.min(w, h) * 0.055);
      if (isLit) {
        var ringR = nr * (1.4 + frac * 1.5);
        ctx.strokeStyle = 'rgba(0, 240, 255, ' + (1 - frac).toFixed(2) + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pts[n].x, pts[n].y, ringR, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = isLit ? '#ffffff' : 'rgba(20, 26, 56, 0.9)';
      ctx.strokeStyle = pts[n].color;
      ctx.lineWidth = isLit ? 2.6 : 1.6;
      ctx.beginPath();
      ctx.arc(pts[n].x, pts[n].y, isLit ? nr * 1.15 : nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();
  }

  function injectStyles(styleId) {
    var existing = document.getElementById(styleId);
    if (existing) {
      return existing;
    }
    var style = document.createElement('style');
    style.id = styleId;
    style.textContent = [
      '.sp-root{position:relative;width:100%;height:100%;overflow:hidden;background:#050714;display:flex;align-items:center;justify-content:center;user-select:none;-webkit-user-select:none;touch-action:none;font-family:"Pretendard","Apple SD Gothic Neo","Noto Sans KR",system-ui,-apple-system,sans-serif;color:#eef3ff;}',
      '.sp-stage{position:relative;flex:0 0 auto;width:480px;height:854px;transform-origin:center center;overflow:hidden;border-radius:16px;box-shadow:0 18px 60px rgba(0,0,0,0.65),0 0 0 1px rgba(124,92,255,0.28);background:#070a1c;}',
      '.sp-canvas{position:absolute;inset:0;width:480px;height:854px;display:block;}',
      '.sp-overlay{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;background:radial-gradient(circle at 50% 32%,rgba(24,30,74,0.96),rgba(4,7,18,0.98));z-index:10;}',
      '.sp-overlay[hidden]{display:none;}',
      '.sp-card{width:100%;max-width:388px;padding:26px 22px;border-radius:20px;background:linear-gradient(160deg,rgba(18,24,56,0.95),rgba(10,13,34,0.97));border:1px solid rgba(124,92,255,0.45);box-shadow:0 16px 42px rgba(0,0,0,0.55),inset 0 0 24px rgba(0,240,255,0.08);text-align:center;}',
      '.sp-badge{display:inline-block;padding:5px 12px;border-radius:999px;font-size:12px;font-weight:700;letter-spacing:0.08em;color:#00f0ff;background:rgba(0,240,255,0.12);border:1px solid rgba(0,240,255,0.35);margin-bottom:10px;}',
      '.sp-title{margin:0 0 8px;font-size:32px;font-weight:800;letter-spacing:-0.02em;background:linear-gradient(90deg,#ffffff,#9ceeff,#c7b6ff);-webkit-background-clip:text;background-clip:text;color:transparent;}',
      '.sp-sub{margin:0 0 18px;font-size:14px;line-height:1.55;color:#b8c4e8;}',
      '.sp-rules{text-align:left;margin:0 0 20px;padding:12px 14px;border-radius:14px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);font-size:13px;line-height:1.65;color:#d6e0ff;}',
      '.sp-rule-row{margin:3px 0;}',
      '.sp-btn{width:100%;padding:14px 18px;border:none;border-radius:14px;font-size:16px;font-weight:800;letter-spacing:0.02em;color:#060916;background:linear-gradient(90deg,#00f0ff,#7c5cff);box-shadow:0 8px 24px rgba(0,240,255,0.32);cursor:pointer;transition:transform 0.12s ease,filter 0.12s ease;}',
      '.sp-btn:hover{filter:brightness(1.08);}',
      '.sp-btn:active{transform:scale(0.97);}',
      '.sp-btn-secondary{margin-top:10px;background:rgba(255,255,255,0.08);color:#e5ecff;box-shadow:none;border:1px solid rgba(255,255,255,0.16);}',
      '.sp-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:0 0 18px;}',
      '.sp-stat-box{padding:11px 10px;border-radius:12px;background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.09);}',
      '.sp-stat-label{font-size:11px;color:#93a3cf;margin-bottom:4px;}',
      '.sp-stat-val{font-size:20px;font-weight:800;color:#ffffff;}',
      '.sp-hud-bar{position:absolute;left:14px;right:14px;bottom:14px;display:flex;gap:8px;z-index:5;pointer-events:auto;}',
      '.sp-hud-bar[hidden]{display:none;}',
      '.sp-item-btn{flex:1;padding:10px 8px;border-radius:12px;border:1px solid rgba(124,92,255,0.42);background:rgba(12,17,42,0.86);color:#eef4ff;font-size:12px;font-weight:700;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;transition:transform 0.1s ease,border-color 0.15s ease,opacity 0.15s ease;}',
      '.sp-item-btn:active{transform:scale(0.96);}',
      '.sp-item-btn[disabled]{opacity:0.42;cursor:not-allowed;}',
      '.sp-item-key{font-size:10px;color:#8fa4d8;font-weight:600;}',
      '.sp-top-pause{position:absolute;top:14px;right:14px;width:36px;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,0.2);background:rgba(10,14,34,0.75);color:#eef4ff;font-size:15px;font-weight:800;cursor:pointer;z-index:6;display:flex;align-items:center;justify-content:center;}',
      '.sp-top-pause[hidden]{display:none;}'
    ].join('\n');
    document.head.appendChild(style);
    return style;
  }

  function create(root, api) {
    var safeApi = api || {};
    var styleId = 'sp-style-' + GAME_ID;
    var styleEl = injectStyles(styleId);

    var container = document.createElement('div');
    container.className = 'sp-root';

    var stageEl = document.createElement('div');
    stageEl.className = 'sp-stage';

    var canvas = document.createElement('canvas');
    canvas.className = 'sp-canvas';
    stageEl.appendChild(canvas);

    var pauseBtn = document.createElement('button');
    pauseBtn.type = 'button';
    pauseBtn.className = 'sp-top-pause';
    pauseBtn.textContent = '⏸';
    pauseBtn.setAttribute('aria-label', '일시정지');
    pauseBtn.hidden = true;
    stageEl.appendChild(pauseBtn);

    var hudBar = document.createElement('div');
    hudBar.className = 'sp-hud-bar';
    hudBar.hidden = true;

    function makeItemButton(title, hotkey) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sp-item-btn';
      var lbl = document.createElement('span');
      lbl.textContent = title;
      var cnt = document.createElement('span');
      cnt.className = 'sp-item-key';
      cnt.textContent = hotkey;
      btn.appendChild(lbl);
      btn.appendChild(cnt);
      return { btn: btn, lbl: lbl, cnt: cnt };
    }

    var echoItemUI = makeItemButton('👁 잔상 재현 (1)', 'H');
    var freezeItemUI = makeItemButton('❄ 시간 정지 (1)', 'F');
    var shieldItemUI = makeItemButton('🛡 실드 대기 (0)', '자동');

    hudBar.appendChild(echoItemUI.btn);
    hudBar.appendChild(freezeItemUI.btn);
    hudBar.appendChild(shieldItemUI.btn);
    stageEl.appendChild(hudBar);

    var startOverlay = document.createElement('div');
    startOverlay.className = 'sp-overlay';
    var startCard = document.createElement('div');
    startCard.className = 'sp-card';

    var startBadge = document.createElement('div');
    startBadge.className = 'sp-badge';
    startBadge.textContent = 'MEMORY · OBSERVATION';

    var startTitle = document.createElement('h2');
    startTitle.className = 'sp-title';
    startTitle.textContent = GAME_NAME;

    var startSub = document.createElement('p');
    startSub.className = 'sp-sub';
    startSub.textContent = '별자리에 번쩍이는 신호의 순서와 위치를 기억해 빠르게 재현하세요.';

    var startRules = document.createElement('div');
    startRules.className = 'sp-rules';
    var ruleTexts = [
      '• 관찰 단계에서 켜지는 별의 순서를 기억하고 그대로 터치/클릭',
      '• 황금 이중 링은 2회 연속 입력, 붉은 글리치 신호는 무시',
      '• 역전파 경보 시 신호를 역순으로 입력하면 보너스 획득',
      '• 키보드 1~9/0/Q/W 또는 방향키+Space, 아이템 H/F 지원'
    ];
    for (var rIdx = 0; rIdx < ruleTexts.length; rIdx++) {
      var rowEl = document.createElement('div');
      rowEl.className = 'sp-rule-row';
      rowEl.textContent = ruleTexts[rIdx];
      startRules.appendChild(rowEl);
    }

    var startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'sp-btn';
    startBtn.textContent = '신호 관측 시작';

    startCard.appendChild(startBadge);
    startCard.appendChild(startTitle);
    startCard.appendChild(startSub);
    startCard.appendChild(startRules);
    startCard.appendChild(startBtn);
    startOverlay.appendChild(startCard);
    stageEl.appendChild(startOverlay);

    var pauseOverlay = document.createElement('div');
    pauseOverlay.className = 'sp-overlay';
    pauseOverlay.hidden = true;
    var pauseCard = document.createElement('div');
    pauseCard.className = 'sp-card';
    var pauseTitle = document.createElement('h2');
    pauseTitle.className = 'sp-title';
    pauseTitle.textContent = '일시정지';
    var pauseSub = document.createElement('p');
    pauseSub.className = 'sp-sub';
    pauseSub.textContent = '잠시 숨을 고르고 별자리 신호를 이어가세요.';
    var resumeBtn = document.createElement('button');
    resumeBtn.type = 'button';
    resumeBtn.className = 'sp-btn';
    resumeBtn.textContent = '계속하기';
    var pauseRestartBtn = document.createElement('button');
    pauseRestartBtn.type = 'button';
    pauseRestartBtn.className = 'sp-btn sp-btn-secondary';
    pauseRestartBtn.textContent = '처음부터 다시';
    pauseCard.appendChild(pauseTitle);
    pauseCard.appendChild(pauseSub);
    pauseCard.appendChild(resumeBtn);
    pauseCard.appendChild(pauseRestartBtn);
    pauseOverlay.appendChild(pauseCard);
    stageEl.appendChild(pauseOverlay);

    var overOverlay = document.createElement('div');
    overOverlay.className = 'sp-overlay';
    overOverlay.hidden = true;
    var overCard = document.createElement('div');
    overCard.className = 'sp-card';
    var overBadge = document.createElement('div');
    overBadge.className = 'sp-badge';
    overBadge.textContent = 'SIGNAL LOST';
    var overTitle = document.createElement('h2');
    overTitle.className = 'sp-title';
    overTitle.textContent = '관측 종료';

    var statsGrid = document.createElement('div');
    statsGrid.className = 'sp-stats';

    function makeStatBox(labelText) {
      var box = document.createElement('div');
      box.className = 'sp-stat-box';
      var l = document.createElement('div');
      l.className = 'sp-stat-label';
      l.textContent = labelText;
      var v = document.createElement('div');
      v.className = 'sp-stat-val';
      v.textContent = '0';
      box.appendChild(l);
      box.appendChild(v);
      return { box: box, val: v };
    }

    var statScore = makeStatBox('최종 점수');
    var statBest = makeStatBox('최고 기록');
    var statStage = makeStatBox('도달 스테이지');
    var statCoins = makeStatBox('획득 코인');

    statsGrid.appendChild(statScore.box);
    statsGrid.appendChild(statBest.box);
    statsGrid.appendChild(statStage.box);
    statsGrid.appendChild(statCoins.box);

    var retryBtn = document.createElement('button');
    retryBtn.type = 'button';
    retryBtn.className = 'sp-btn';
    retryBtn.textContent = '다시 도전';

    overCard.appendChild(overBadge);
    overCard.appendChild(overTitle);
    overCard.appendChild(statsGrid);
    overCard.appendChild(retryBtn);
    overOverlay.appendChild(overCard);
    stageEl.appendChild(overOverlay);

    container.appendChild(stageEl);
    root.appendChild(container);

    var ctx = canvas.getContext('2d');
    var destroyed = false;
    var rafId = 0;
    var lastTime = 0;
    var elapsed = 0;
    var dpr = 1;

    var state = {
      mode: 'start',
      paused: false,
      playReported: false,
      score: 0,
      bestScore: 0,
      stage: 1,
      lives: MAX_LIVES,
      combo: 0,
      maxCombo: 0,
      coinsEarned: 0,
      feverGauge: 0,
      feverActive: false,
      feverTimer: 0,
      freezeTimer: 0,
      items: {
        echo: 1,
        freeze: 1,
        shield: 0
      },
      phase: 'idle',
      phaseTimer: 0,
      recallLimit: 8,
      recallLeft: 8,
      isReverse: false,
      nodes: buildConstellationNodes('hex6'),
      edges: [],
      sequence: [],
      expectedSequence: [],
      playIndex: 0,
      showIndex: 0,
      showStepTimer: 0,
      showGap: false,
      decoyNodeId: -1,
      decoyTimer: 0,
      cursorIndex: 0,
      cursorVisible: false,
      shakeMag: 0,
      shakeX: 0,
      shakeY: 0,
      bannerText: '',
      bannerColor: '#00f0ff',
      bannerTimer: 0,
      lastTapNode: -1,
      stageClearDelay: 0
    };
    state.edges = buildConstellationEdges(state.nodes);

    // 포털 최고 기록을 HUD·결과 화면에 처음부터 이어받는다 (v4.0 검수)
    try {
      var _portalBest = (safeApi && typeof safeApi.getBest === 'function') ? safeApi.getBest() : 0;
      if (typeof _portalBest === 'number' && isFinite(_portalBest) && _portalBest > state.bestScore) {
        state.bestScore = _portalBest;
      }
    } catch (e) { /* ignore */ }

    var stars = [];
    var particles = [];
    var shockwaves = [];
    var trails = [];
    var floatingTexts = [];
    var bgNebulae = [
      { x: 110, y: 210, r: 210, color: 'rgba(124, 92, 255, 0.20)', speed: 0.14 },
      { x: 375, y: 610, r: 230, color: 'rgba(0, 240, 255, 0.17)', speed: -0.11 },
      { x: 250, y: 420, r: 190, color: 'rgba(255, 79, 216, 0.12)', speed: 0.08 }
    ];

    function initStarfield() {
      stars = [];
      for (var layer = 0; layer < 3; layer++) {
        var count = layer === 0 ? 45 : (layer === 1 ? 30 : 18);
        for (var i = 0; i < count; i++) {
          stars.push({
            x: randRange(0, LOGIC_W),
            y: randRange(0, LOGIC_H),
            r: layer === 0 ? randRange(0.7, 1.3) : (layer === 1 ? randRange(1.2, 2.0) : randRange(1.8, 2.8)),
            speed: layer === 0 ? 8 : (layer === 1 ? 18 : 34),
            twinkle: randRange(0, Math.PI * 2),
            layer: layer
          });
        }
      }
    }
    initStarfield();

    function updateLayoutScale() {
      if (destroyed) {
        return;
      }
      var rect = container.getBoundingClientRect();
      var availW = rect.width || LOGIC_W;
      var availH = rect.height || LOGIC_H;
      var scale = Math.min(availW / LOGIC_W, availH / LOGIC_H);
      stageEl.style.transform = 'scale(' + scale.toFixed(4) + ')';

      var nextDpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      if (nextDpr !== dpr || canvas.width !== Math.round(LOGIC_W * nextDpr)) {
        dpr = nextDpr;
        canvas.width = Math.round(LOGIC_W * dpr);
        canvas.height = Math.round(LOGIC_H * dpr);
      }
    }

    function reportPlayOnce() {
      if (!state.playReported) {
        state.playReported = true;
        if (typeof safeApi.addPlay === 'function') {
          try {
            safeApi.addPlay();
          } catch (e) {
            // ignore
          }
        }
      }
    }

    function awardCoins(amount) {
      if (amount <= 0 || state.coinsEarned >= MAX_COINS_PER_RUN) {
        return;
      }
      var grant = Math.min(amount, MAX_COINS_PER_RUN - state.coinsEarned);
      if (grant <= 0) {
        return;
      }
      state.coinsEarned += grant;
      if (typeof safeApi.addCoins === 'function') {
        try {
          safeApi.addCoins(grant);
        } catch (e) {
          // ignore
        }
      }
    }

    function syncBestScore() {
      if (state.score > state.bestScore) {
        state.bestScore = state.score;
        if (typeof safeApi.setBest === 'function') {
          try {
            safeApi.setBest(state.bestScore);
          } catch (e) {
            // ignore
          }
        }
      }
    }

    function showBanner(text, color, duration) {
      state.bannerText = text;
      state.bannerColor = color || '#00f0ff';
      state.bannerTimer = duration || 1.6;
    }

    function spawnFloatingText(x, y, text, color, size) {
      floatingTexts.push({
        x: x,
        y: y,
        vy: -54,
        text: text,
        color: color || '#ffffff',
        size: size || 18,
        life: 0.95,
        maxLife: 0.95
      });
    }

    function spawnParticles(x, y, color, count, speedScale) {
      var n = count || 18;
      var spd = speedScale || 1;
      for (var i = 0; i < n; i++) {
        var ang = randRange(0, Math.PI * 2);
        var mag = randRange(55, 220) * spd;
        particles.push({
          x: x,
          y: y,
          vx: Math.cos(ang) * mag,
          vy: Math.sin(ang) * mag,
          r: randRange(1.8, 4.4),
          color: color,
          life: randRange(0.35, 0.78),
          maxLife: 0.78
        });
      }
    }

    function spawnShockwave(x, y, color, maxR, width) {
      shockwaves.push({
        x: x,
        y: y,
        r: 12,
        maxR: maxR || 92,
        color: color || '#00f0ff',
        width: width || 3.5,
        life: 0.45,
        maxLife: 0.45
      });
    }

    function spawnTrail(x1, y1, x2, y2, color, thickness) {
      var ghosts = Math.min(6, 1 + Math.floor(state.combo / 2));
      trails.push({
        x1: x1,
        y1: y1,
        x2: x2,
        y2: y2,
        color: color,
        thickness: thickness || (3 + Math.min(5, state.combo * 0.4)),
        ghosts: ghosts,
        life: 0.55 + Math.min(0.45, state.combo * 0.04),
        maxLife: 0.55 + Math.min(0.45, state.combo * 0.04)
      });
    }

    function triggerShake(mag) {
      state.shakeMag = Math.max(state.shakeMag, mag);
    }

    function updateItemButtons() {
      var canUse = state.mode === 'playing' && !state.paused && state.phase === 'recall';
      echoItemUI.lbl.textContent = '👁 잔상 재현 (' + state.items.echo + ')';
      echoItemUI.btn.disabled = !canUse || state.items.echo <= 0;

      freezeItemUI.lbl.textContent = '❄ 시간 정지 (' + state.items.freeze + ')';
      freezeItemUI.btn.disabled = !canUse || state.items.freeze <= 0 || state.freezeTimer > 0;

      shieldItemUI.lbl.textContent = '🛡 실드 (' + state.items.shield + ')';
      shieldItemUI.btn.disabled = true;
      shieldItemUI.btn.style.borderColor = state.items.shield > 0 ? 'rgba(56, 255, 156, 0.75)' : 'rgba(124, 92, 255, 0.35)';
    }

    function buildStage(stageNum) {
      var cfg = getStageConfig(stageNum);
      state.nodes = buildConstellationNodes(cfg.layout);
      state.edges = buildConstellationEdges(state.nodes);
      state.cursorIndex = 0;
      state.lastTapNode = -1;
      state.decoyNodeId = -1;
      state.decoyTimer = 0;

      var seq = [];
      var prevId = -1;
      for (var i = 0; i < cfg.seqLen; i++) {
        var nextId = randInt(0, state.nodes.length - 1);
        if (nextId === prevId) {
          nextId = (nextId + randInt(1, state.nodes.length - 1)) % state.nodes.length;
        }
        var isDouble = Math.random() < cfg.doubleRate;
        seq.push({
          nodeId: nextId,
          kind: isDouble ? 'double' : 'normal',
          hitsRequired: isDouble ? 2 : 1
        });
        prevId = nextId;
      }

      state.isReverse = stageNum >= 5 && Math.random() < cfg.reverseChance;
      state.sequence = seq;
      state.expectedSequence = state.isReverse ? seq.slice().reverse() : seq.slice();
      state.playIndex = 0;
      state.showIndex = 0;
      state.showGap = true;
      state.showStepTimer = 0.55;
      state.phase = 'observe';
      state.recallLimit = cfg.seqLen * cfg.timePerStep + (state.isReverse ? 1.8 : 0.8);
      state.recallLeft = state.recallLimit;

      for (var n = 0; n < state.nodes.length; n++) {
        state.nodes[n].doublePending = false;
      }

      if (state.isReverse) {
        showBanner('⚠ 역전파 경보! 역순으로 재현하세요', '#ff4fd8', 2.2);
      } else {
        showBanner('STAGE ' + stageNum + ' · 신호를 기억하세요', '#00f0ff', 1.4);
      }

      updateItemButtons();
    }

    function startNewRun() {
      reportPlayOnce();
      state.mode = 'playing';
      state.paused = false;
      state.score = 0;
      state.stage = 1;
      state.lives = MAX_LIVES;
      state.combo = 0;
      state.maxCombo = 0;
      state.coinsEarned = 0;
      state.feverGauge = 0;
      state.feverActive = false;
      state.feverTimer = 0;
      state.freezeTimer = 0;
      state.items.echo = 1;
      state.items.freeze = 1;
      state.items.shield = 1;
      particles = [];
      shockwaves = [];
      trails = [];
      floatingTexts = [];

      startOverlay.hidden = true;
      pauseOverlay.hidden = true;
      overOverlay.hidden = true;
      pauseBtn.hidden = false;
      hudBar.hidden = false;

      safeSfx(safeApi, 'tap');
      buildStage(1);
    }

    function endGame() {
      state.mode = 'gameover';
      state.phase = 'idle';
      state.paused = false;
      syncBestScore();
      safeSfx(safeApi, 'over');

      pauseBtn.hidden = true;
      hudBar.hidden = true;
      pauseOverlay.hidden = true;
      overOverlay.hidden = false;

      statScore.val.textContent = String(state.score);
      statBest.val.textContent = String(state.bestScore);
      statStage.val.textContent = 'STAGE ' + state.stage;
      statCoins.val.textContent = '+' + state.coinsEarned;
    }

    function activateFever() {
      state.feverActive = true;
      state.feverTimer = FEVER_DURATION;
      state.feverGauge = FEVER_THRESHOLD;
      safeSfx(safeApi, 'fever');
      triggerShake(10);
      showBanner('🔥 FEVER TIME! 점수 3배 + 시간 감속', '#ffd166', 2.0);
      spawnShockwave(LOGIC_W * 0.5, 448, '#ffd166', 230, 5);
      spawnParticles(LOGIC_W * 0.5, 448, '#ffd166', 32, 1.3);
    }

    function useEchoItem() {
      if (state.mode !== 'playing' || state.paused || state.phase !== 'recall' || state.items.echo <= 0) {
        return;
      }
      state.items.echo -= 1;
      state.phase = 'observe';
      state.showIndex = 0;
      state.showGap = true;
      state.showStepTimer = 0.35;
      safeSfx(safeApi, 'tap');
      showBanner('👁 잔상 재현 발동! 패턴을 다시 확인하세요', '#00f0ff', 1.6);
      updateItemButtons();
    }

    function useFreezeItem() {
      if (state.mode !== 'playing' || state.paused || state.phase !== 'recall' || state.items.freeze <= 0 || state.freezeTimer > 0) {
        return;
      }
      state.items.freeze -= 1;
      state.freezeTimer = 4.2;
      safeSfx(safeApi, 'score');
      showBanner('❄ 시간 정지! 4초간 타이머 고정', '#7ceeff', 1.5);
      spawnShockwave(LOGIC_W * 0.5, 165, '#7ceeff', 150, 4);
      updateItemButtons();
    }

    function handleNodeInput(nodeId) {
      if (state.mode !== 'playing' || state.paused || state.phase !== 'recall') {
        return;
      }
      if (nodeId < 0 || nodeId >= state.nodes.length) {
        return;
      }
      reportPlayOnce();

      var node = state.nodes[nodeId];
      var expected = state.expectedSequence[state.playIndex];
      if (!expected) {
        return;
      }

      if (expected.nodeId === nodeId) {
        if (expected.kind === 'double' && !node.doublePending) {
          node.doublePending = true;
          node.flash = 1.0;
          node.flashKind = 'double';
          node.successFlash = 0.65;
          safeSfx(safeApi, 'tap');
          spawnShockwave(node.x, node.y, '#ffd166', 64, 3);
          spawnParticles(node.x, node.y, '#ffd166', 12, 0.85);
          spawnFloatingText(node.x, node.y - 26, '1/2 DOUBLE!', '#ffd166', 15);
          return;
        }

        node.doublePending = false;
        node.flash = 1.0;
        node.flashKind = expected.kind;
        node.successFlash = 1.0;

        if (state.lastTapNode >= 0 && state.lastTapNode < state.nodes.length) {
          var prev = state.nodes[state.lastTapNode];
          spawnTrail(prev.x, prev.y, node.x, node.y, state.feverActive ? '#ffd166' : node.color);
        }
        state.lastTapNode = nodeId;

        state.combo += 1;
        if (state.combo > state.maxCombo) {
          state.maxCombo = state.combo;
        }

        var comboMult = 1 + Math.min(4, Math.floor(state.combo / 3));
        var feverMult = state.feverActive ? 3 : 1;
        var speedRatio = clamp(state.recallLeft / Math.max(1, state.recallLimit), 0, 1);
        var basePts = expected.kind === 'double' ? 160 : 100;
        var reverseBonus = state.isReverse ? 1.35 : 1.0;
        var gained = Math.round(basePts * comboMult * feverMult * reverseBonus * (0.8 + speedRatio * 0.5));

        state.score += gained;
        syncBestScore();

        if (!state.feverActive) {
          state.feverGauge = Math.min(FEVER_THRESHOLD, state.feverGauge + (expected.kind === 'double' ? 18 : 13));
          if (state.feverGauge >= FEVER_THRESHOLD) {
            activateFever();
          }
        }

        if (state.combo > 0 && state.combo % 4 === 0) {
          safeSfx(safeApi, 'combo');
        } else {
          safeSfx(safeApi, 'score');
        }

        spawnShockwave(node.x, node.y, state.feverActive ? '#ffd166' : node.color, 84 + Math.min(40, state.combo * 3), 3.5);
        spawnParticles(node.x, node.y, state.feverActive ? '#ffd166' : node.color, 16 + Math.min(18, state.combo), 1.0 + Math.min(0.4, state.combo * 0.03));
        spawnFloatingText(node.x, node.y - 30, '+' + gained, state.feverActive ? '#ffd166' : '#ffffff', 19);
        triggerShake(2.5 + Math.min(4.5, state.combo * 0.25));

        state.playIndex += 1;
        if (state.playIndex >= state.expectedSequence.length) {
          completeStage();
        }
      } else {
        handleMistake(node);
      }
    }

    function completeStage() {
      state.phase = 'clear';
      state.stageClearDelay = 1.05;
      var stageBonus = 200 + state.stage * 65;
      if (state.feverActive) {
        stageBonus = Math.round(stageBonus * 2);
      }
      state.score += stageBonus;
      syncBestScore();
      awardCoins(state.stage >= 6 ? 4 : 3);

      if (state.stage % 3 === 0) {
        state.items.echo = Math.min(3, state.items.echo + 1);
        spawnFloatingText(LOGIC_W * 0.5, 340, '+1 잔상 재현 획득!', '#00f0ff', 17);
      } else if (state.stage % 4 === 0) {
        state.items.freeze = Math.min(3, state.items.freeze + 1);
        spawnFloatingText(LOGIC_W * 0.5, 340, '+1 시간 정지 획득!', '#7ceeff', 17);
      } else if (state.stage % 5 === 0) {
        state.items.shield = Math.min(2, state.items.shield + 1);
        spawnFloatingText(LOGIC_W * 0.5, 340, '+1 실드 충전!', '#38ff9c', 17);
      }

      safeSfx(safeApi, 'combo');
      showBanner('✨ STAGE ' + state.stage + ' CLEAR! +' + stageBonus, '#38ff9c', 1.2);
      spawnShockwave(LOGIC_W * 0.5, 448, '#38ff9c', 210, 4.5);
      spawnParticles(LOGIC_W * 0.5, 448, '#38ff9c', 28, 1.2);
      updateItemButtons();
    }

    function handleMistake(wrongNode) {
      if (state.items.shield > 0) {
        state.items.shield -= 1;
        safeSfx(safeApi, 'hit');
        triggerShake(7);
        if (wrongNode) {
          wrongNode.errorFlash = 0.8;
          spawnShockwave(wrongNode.x, wrongNode.y, '#38ff9c', 78, 3.5);
        }
        showBanner('🛡 실드가 오답을 방어했습니다!', '#38ff9c', 1.4);
        updateItemButtons();
        return;
      }

      state.lives -= 1;
      state.combo = 0;
      state.feverGauge = Math.max(0, state.feverGauge - 28);
      safeSfx(safeApi, 'hit');
      triggerShake(13);

      if (wrongNode) {
        wrongNode.errorFlash = 1.0;
        spawnParticles(wrongNode.x, wrongNode.y, '#ff4d6d', 22, 1.1);
        spawnShockwave(wrongNode.x, wrongNode.y, '#ff4d6d', 96, 4);
        spawnFloatingText(wrongNode.x, wrongNode.y - 28, 'MISS!', '#ff4d6d', 20);
      }

      var expected = state.expectedSequence[state.playIndex];
      if (expected && state.nodes[expected.nodeId]) {
        state.nodes[expected.nodeId].flash = 1.0;
        state.nodes[expected.nodeId].flashKind = 'hint';
      }

      if (state.lives <= 0) {
        endGame();
        return;
      }

      showBanner('신호 불일치! 패턴을 다시 관측합니다', '#ff4d6d', 1.5);
      state.playIndex = 0;
      state.lastTapNode = -1;
      for (var i = 0; i < state.nodes.length; i++) {
        state.nodes[i].doublePending = false;
      }
      state.phase = 'observe';
      state.showIndex = 0;
      state.showGap = true;
      state.showStepTimer = 0.7;
      state.recallLeft = state.recallLimit;
      updateItemButtons();
    }

    function handleTimeout() {
      handleMistake(null);
    }

    function isExternallyPaused() {
      if (safeApi && typeof safeApi.paused === 'boolean' && safeApi.paused) {
        return true;
      }
      if (safeApi && typeof safeApi.isPaused === 'function') {
        try {
          if (safeApi.isPaused()) {
            return true;
          }
        } catch (e) {
          // ignore
        }
      }
      return false;
    }

    function setPaused(nextPaused) {
      if (state.mode !== 'playing') {
        return;
      }
      state.paused = Boolean(nextPaused);
      pauseOverlay.hidden = !state.paused;
      pauseBtn.textContent = state.paused ? '▶' : '⏸';
      updateItemButtons();
    }

    function updateSimulation(dt) {
      elapsed += dt;

      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        st.y += st.speed * dt * (state.feverActive ? 2.2 : 1.0);
        if (st.y > LOGIC_H + 6) {
          st.y = -6;
          st.x = randRange(0, LOGIC_W);
        }
      }

      if (state.bannerTimer > 0) {
        state.bannerTimer = Math.max(0, state.bannerTimer - dt);
      }

      if (state.shakeMag > 0.1) {
        state.shakeX = randRange(-state.shakeMag, state.shakeMag);
        state.shakeY = randRange(-state.shakeMag, state.shakeMag);
        state.shakeMag *= Math.pow(0.0012, dt);
      } else {
        state.shakeMag = 0;
        state.shakeX = 0;
        state.shakeY = 0;
      }

      for (var n = 0; n < state.nodes.length; n++) {
        var node = state.nodes[n];
        node.pulsePhase += dt * 2.2;
        node.x = node.baseX + Math.cos(node.pulsePhase * 0.7 + n) * 2.4;
        node.y = node.baseY + Math.sin(node.pulsePhase * 0.9 + n) * 2.8;
        if (node.flash > 0) {
          node.flash = Math.max(0, node.flash - dt * 1.9);
        }
        if (node.errorFlash > 0) {
          node.errorFlash = Math.max(0, node.errorFlash - dt * 2.1);
        }
        if (node.successFlash > 0) {
          node.successFlash = Math.max(0, node.successFlash - dt * 2.4);
        }
      }

      for (var p = particles.length - 1; p >= 0; p--) {
        var pt = particles[p];
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vx *= Math.pow(0.18, dt);
        pt.vy *= Math.pow(0.18, dt);
        pt.life -= dt;
        if (pt.life <= 0) {
          particles.splice(p, 1);
        }
      }

      for (var sw = shockwaves.length - 1; sw >= 0; sw--) {
        var ring = shockwaves[sw];
        ring.life -= dt;
        var prog = 1 - ring.life / ring.maxLife;
        ring.r = lerp(12, ring.maxR, easeOutCubic(prog));
        if (ring.life <= 0) {
          shockwaves.splice(sw, 1);
        }
      }

      for (var tr = trails.length - 1; tr >= 0; tr--) {
        trails[tr].life -= dt;
        if (trails[tr].life <= 0) {
          trails.splice(tr, 1);
        }
      }

      for (var ft = floatingTexts.length - 1; ft >= 0; ft--) {
        var f = floatingTexts[ft];
        f.y += f.vy * dt;
        f.vy *= Math.pow(0.35, dt);
        f.life -= dt;
        if (f.life <= 0) {
          floatingTexts.splice(ft, 1);
        }
      }

      if (state.mode !== 'playing') {
        return;
      }

      if (state.feverActive) {
        state.feverTimer -= dt;
        state.feverGauge = Math.max(0, (state.feverTimer / FEVER_DURATION) * FEVER_THRESHOLD);
        if (state.feverTimer <= 0) {
          state.feverActive = false;
          state.feverTimer = 0;
          state.feverGauge = 0;
        }
      }

      if (state.freezeTimer > 0) {
        state.freezeTimer = Math.max(0, state.freezeTimer - dt);
        if (state.freezeTimer === 0) {
          updateItemButtons();
        }
      }

      if (state.decoyTimer > 0) {
        state.decoyTimer = Math.max(0, state.decoyTimer - dt);
        if (state.decoyTimer === 0) {
          state.decoyNodeId = -1;
        }
      }

      var cfg = getStageConfig(state.stage);

      if (state.phase === 'observe') {
        state.showStepTimer -= dt;
        if (state.showStepTimer <= 0) {
          if (state.showGap) {
            if (state.showIndex >= state.sequence.length) {
              state.phase = 'recall';
              state.showGap = false;
              showBanner(state.isReverse ? '🔄 역순으로 재현하세요!' : '⚡ 지금 재현하세요!', state.isReverse ? '#ff4fd8' : '#38ff9c', 1.2);
              updateItemButtons();
            } else {
              var item = state.sequence[state.showIndex];
              var targetNode = state.nodes[item.nodeId];
              if (targetNode) {
                targetNode.flash = 1.0;
                targetNode.flashKind = item.kind;
                spawnShockwave(targetNode.x, targetNode.y, item.kind === 'double' ? '#ffd166' : targetNode.color, 76, 3.2);
                spawnParticles(targetNode.x, targetNode.y, item.kind === 'double' ? '#ffd166' : targetNode.color, 10, 0.7);
                if (state.showIndex > 0) {
                  var prevItem = state.sequence[state.showIndex - 1];
                  var prevNode = state.nodes[prevItem.nodeId];
                  if (prevNode) {
                    spawnTrail(prevNode.x, prevNode.y, targetNode.x, targetNode.y, item.kind === 'double' ? '#ffd166' : targetNode.color, 3.2);
                  }
                }
                safeSfx(safeApi, 'tap');
              }

              if (Math.random() < cfg.decoyRate && state.nodes.length > 2) {
                var decoy = randInt(0, state.nodes.length - 1);
                if (decoy === item.nodeId) {
                  decoy = (decoy + 1) % state.nodes.length;
                }
                state.decoyNodeId = decoy;
                state.decoyTimer = cfg.showDur * 0.85;
              }

              state.showGap = false;
              state.showStepTimer = cfg.showDur;
            }
          } else {
            state.showIndex += 1;
            state.showGap = true;
            state.showStepTimer = cfg.gapDur;
          }
        }
      } else if (state.phase === 'recall') {
        if (state.freezeTimer <= 0) {
          var drainRate = state.feverActive ? 0.65 : 1.0;
          state.recallLeft -= dt * drainRate;
          if (state.recallLeft <= 0) {
            state.recallLeft = 0;
            handleTimeout();
          }
        }
      } else if (state.phase === 'clear') {
        state.stageClearDelay -= dt;
        if (state.stageClearDelay <= 0) {
          state.stage += 1;
          buildStage(state.stage);
        }
      }
    }

    function renderBackground() {
      var bgGrad = ctx.createLinearGradient(0, 0, 0, LOGIC_H);
      bgGrad.addColorStop(0, '#050817');
      bgGrad.addColorStop(0.48, '#0c1130');
      bgGrad.addColorStop(1, '#060919');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);

      for (var b = 0; b < bgNebulae.length; b++) {
        var nb = bgNebulae[b];
        var nx = nb.x + Math.sin(elapsed * nb.speed + b) * 26;
        var ny = nb.y + Math.cos(elapsed * nb.speed * 0.8 + b) * 22;
        var grad = ctx.createRadialGradient(nx, ny, 8, nx, ny, nb.r);
        grad.addColorStop(0, nb.color);
        grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, LOGIC_W, LOGIC_H);
      }

      ctx.save();
      ctx.translate(LOGIC_W * 0.5, 448);
      ctx.rotate(elapsed * 0.04);
      ctx.strokeStyle = 'rgba(124, 92, 255, 0.09)';
      ctx.lineWidth = 1;
      for (var r = 90; r <= 270; r += 60) {
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();

      for (var s = 0; s < stars.length; s++) {
        var st = stars[s];
        var tw = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(elapsed * (1.8 + st.layer) + st.twinkle));
        ctx.fillStyle = st.layer === 2 ? 'rgba(170, 238, 255, ' + tw.toFixed(2) + ')' : 'rgba(220, 232, 255, ' + (tw * 0.75).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function renderConstellation() {
      ctx.save();
      ctx.lineWidth = 1.6;
      for (var e = 0; e < state.edges.length; e++) {
        var a = state.nodes[state.edges[e][0]];
        var b = state.nodes[state.edges[e][1]];
        if (!a || !b) {
          continue;
        }
        ctx.strokeStyle = state.isReverse ? 'rgba(255, 79, 216, 0.22)' : 'rgba(120, 155, 255, 0.18)';
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }

      for (var t = 0; t < trails.length; t++) {
        var tr = trails[t];
        var alpha = clamp(tr.life / tr.maxLife, 0, 1);
        for (var g = 0; g < tr.ghosts; g++) {
          var spread = (g - (tr.ghosts - 1) * 0.5) * 3.2;
          ctx.strokeStyle = tr.color;
          ctx.globalAlpha = alpha * (g === 0 ? 0.85 : 0.28);
          ctx.lineWidth = Math.max(1.5, tr.thickness - g * 0.6);
          ctx.beginPath();
          ctx.moveTo(tr.x1 + spread, tr.y1 + spread * 0.5);
          ctx.lineTo(tr.x2 + spread, tr.y2 + spread * 0.5);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;

      for (var sw = 0; sw < shockwaves.length; sw++) {
        var ring = shockwaves[sw];
        ctx.strokeStyle = ring.color;
        ctx.globalAlpha = clamp(ring.life / ring.maxLife, 0, 1);
        ctx.lineWidth = ring.width;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;

      for (var i = 0; i < state.nodes.length; i++) {
        var node = state.nodes[i];
        var isDecoy = state.decoyNodeId === i && state.decoyTimer > 0;
        var scale = 1 + node.flash * 0.22 + node.successFlash * 0.12;
        var rad = node.radius * scale;

        if (state.cursorVisible && state.cursorIndex === i && state.phase === 'recall') {
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 2.2;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.arc(node.x, node.y, rad + 10, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        var glowR = rad * (1.7 + node.flash * 1.1);
        var glowGrad = ctx.createRadialGradient(node.x, node.y, rad * 0.2, node.x, node.y, glowR);
        if (isDecoy || node.errorFlash > 0.1) {
          glowGrad.addColorStop(0, 'rgba(255, 77, 109, 0.72)');
          glowGrad.addColorStop(1, 'rgba(255, 77, 109, 0)');
        } else if (node.flashKind === 'double' && (node.flash > 0.05 || node.doublePending)) {
          glowGrad.addColorStop(0, 'rgba(255, 209, 102, 0.85)');
          glowGrad.addColorStop(1, 'rgba(255, 209, 102, 0)');
        } else {
          glowGrad.addColorStop(0, node.flash > 0.05 ? node.glow : node.soft);
          glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        }
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = node.flash > 0.25 ? '#ffffff' : 'rgba(13, 18, 44, 0.92)';
        if (isDecoy) {
          ctx.fillStyle = 'rgba(72, 12, 28, 0.92)';
        }
        ctx.strokeStyle = isDecoy ? '#ff4d6d' : (node.errorFlash > 0.1 ? '#ff4d6d' : (node.flashKind === 'double' && (node.flash > 0.05 || node.doublePending) ? '#ffd166' : node.color));
        ctx.lineWidth = node.flash > 0.1 ? 3.5 : 2.2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        if ((node.flashKind === 'double' && node.flash > 0.08) || node.doublePending) {
          ctx.strokeStyle = '#ffd166';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(node.x, node.y, rad + 7, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (isDecoy) {
          ctx.strokeStyle = '#ff4d6d';
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.moveTo(node.x - 10, node.y - 10);
          ctx.lineTo(node.x + 10, node.y + 10);
          ctx.moveTo(node.x + 10, node.y - 10);
          ctx.lineTo(node.x - 10, node.y + 10);
          ctx.stroke();
        } else {
          ctx.fillStyle = node.flash > 0.25 ? node.color : 'rgba(230, 240, 255, 0.88)';
          drawStarShape(ctx, node.x, node.y, 4, rad * 0.42, rad * 0.18);
          ctx.fill();
        }

        if (node.keyLabel) {
          ctx.font = '700 11px system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(184, 202, 240, 0.78)';
          ctx.fillText(node.keyLabel, node.x, node.y + rad + 14);
        }
      }

      for (var p = 0; p < particles.length; p++) {
        var pt = particles[p];
        ctx.fillStyle = pt.color;
        ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      for (var f = 0; f < floatingTexts.length; f++) {
        var ft = floatingTexts[f];
        ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
        ctx.font = '800 ' + ft.size + 'px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    function renderHUD() {
      if (state.mode !== 'playing') {
        return;
      }

      ctx.save();

      drawRoundedRect(ctx, 14, 14, 404, 86, 16);
      ctx.fillStyle = 'rgba(10, 15, 38, 0.80)';
      ctx.fill();
      ctx.strokeStyle = state.feverActive ? 'rgba(255, 209, 102, 0.75)' : 'rgba(124, 92, 255, 0.36)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillStyle = '#8fa3d4';
      ctx.fillText('SCORE', 28, 24);
      ctx.font = '800 24px system-ui, sans-serif';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(String(state.score), 28, 40);

      ctx.textAlign = 'center';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillStyle = '#8fa3d4';
      ctx.fillText('STAGE', 206, 24);
      ctx.font = '800 22px system-ui, sans-serif';
      ctx.fillStyle = '#00f0ff';
      ctx.fillText(String(state.stage), 206, 41);

      ctx.textAlign = 'right';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.fillStyle = '#8fa3d4';
      ctx.fillText('LIVES', 402, 24);
      var hearts = '';
      for (var h = 0; h < MAX_LIVES; h++) {
        hearts += h < state.lives ? '♥ ' : '♡ ';
      }
      ctx.font = '800 19px system-ui, sans-serif';
      ctx.fillStyle = '#ff5e84';
      ctx.fillText(hearts.trim(), 404, 42);

      var gaugeX = 28;
      var gaugeY = 76;
      var gaugeW = 374;
      var gaugeH = 10;
      drawRoundedRect(ctx, gaugeX, gaugeY, gaugeW, gaugeH, 5);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
      ctx.fill();
      var feverFill = clamp(state.feverGauge / FEVER_THRESHOLD, 0, 1);
      if (feverFill > 0) {
        drawRoundedRect(ctx, gaugeX, gaugeY, Math.max(10, gaugeW * feverFill), gaugeH, 5);
        var fGrad = ctx.createLinearGradient(gaugeX, 0, gaugeX + gaugeW, 0);
        fGrad.addColorStop(0, '#7c5cff');
        fGrad.addColorStop(0.5, '#00f0ff');
        fGrad.addColorStop(1, '#ffd166');
        ctx.fillStyle = fGrad;
        ctx.fill();
      }

      var barY = 114;
      drawRoundedRect(ctx, 18, barY, LOGIC_W - 36, 12, 6);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.fill();

      var timeRatio = state.phase === 'recall' ? clamp(state.recallLeft / Math.max(0.1, state.recallLimit), 0, 1) : 1;
      if (timeRatio > 0) {
        drawRoundedRect(ctx, 18, barY, (LOGIC_W - 36) * timeRatio, 12, 6);
        ctx.fillStyle = state.freezeTimer > 0 ? '#7ceeff' : (timeRatio < 0.28 ? '#ff4d6d' : (state.phase === 'observe' ? '#7c5cff' : '#00f0ff'));
        ctx.fill();
      }

      var dotsY = 148;
      var totalSteps = state.expectedSequence.length;
      var dotSpacing = Math.min(28, 360 / Math.max(1, totalSteps));
      var startX = LOGIC_W * 0.5 - ((totalSteps - 1) * dotSpacing) * 0.5;
      for (var d = 0; d < totalSteps; d++) {
        var dx = startX + d * dotSpacing;
        var done = state.phase === 'recall' && d < state.playIndex;
        var active = (state.phase === 'recall' && d === state.playIndex) || (state.phase === 'observe' && d === state.showIndex);
        ctx.beginPath();
        ctx.arc(dx, dotsY, active ? 7 : 5, 0, Math.PI * 2);
        ctx.fillStyle = done ? '#38ff9c' : (active ? '#ffffff' : 'rgba(255, 255, 255, 0.22)');
        ctx.fill();
      }

      if (state.combo >= 2 || state.feverActive) {
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '800 18px system-ui, sans-serif';
        ctx.fillStyle = state.feverActive ? '#ffd166' : '#00f0ff';
        var label = state.feverActive ? ('🔥 FEVER ×3  ·  ' + state.combo + ' COMBO') : (state.combo + ' COMBO ×' + (1 + Math.min(4, Math.floor(state.combo / 3))));
        ctx.fillText(label, LOGIC_W * 0.5, 180);
      }

      if (state.bannerTimer > 0 && state.bannerText) {
        var bAlpha = clamp(state.bannerTimer * 1.4, 0, 1);
        ctx.globalAlpha = bAlpha;
        drawRoundedRect(ctx, 36, 718, LOGIC_W - 72, 42, 12);
        ctx.fillStyle = 'rgba(10, 14, 34, 0.88)';
        ctx.fill();
        ctx.strokeStyle = state.bannerColor;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '700 14px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(state.bannerText, LOGIC_W * 0.5, 739);
        ctx.globalAlpha = 1;
      }

      if (state.feverActive) {
        var pulse = 0.45 + 0.45 * Math.sin(elapsed * 8);
        ctx.strokeStyle = 'rgba(255, 209, 102, ' + pulse.toFixed(2) + ')';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, LOGIC_W - 8, LOGIC_H - 8);
      } else if (state.isReverse && state.phase === 'recall') {
        var rPulse = 0.3 + 0.35 * Math.sin(elapsed * 6);
        ctx.strokeStyle = 'rgba(255, 79, 216, ' + rPulse.toFixed(2) + ')';
        ctx.lineWidth = 6;
        ctx.strokeRect(3, 3, LOGIC_W - 6, LOGIC_H - 6);
      }

      ctx.restore();
    }

    function renderFrame() {
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.translate(state.shakeX, state.shakeY);
      renderBackground();
      renderConstellation();
      renderHUD();
      ctx.restore();
    }

    function loop(ts) {
      if (destroyed) {
        return;
      }
      if (!lastTime) {
        lastTime = ts;
      }
      var rawDt = (ts - lastTime) / 1000;
      lastTime = ts;
      var dt = Math.min(0.05, Math.max(0, rawDt));

      var pausedNow = state.paused || isExternallyPaused();
      if (!pausedNow) {
        updateSimulation(dt);
      }
      renderFrame();
      rafId = window.requestAnimationFrame(loop);
    }

    function getCanvasPoint(ev) {
      var rect = canvas.getBoundingClientRect();
      var x = ((ev.clientX - rect.left) / (rect.width || 1)) * LOGIC_W;
      var y = ((ev.clientY - rect.top) / (rect.height || 1)) * LOGIC_H;
      return { x: x, y: y };
    }

    function findHitNode(x, y) {
      var bestIdx = -1;
      var bestDist = 1e9;
      for (var i = 0; i < state.nodes.length; i++) {
        var n = state.nodes[i];
        var d = Math.hypot(x - n.x, y - n.y);
        if (d <= n.radius + 14 && d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      return bestIdx;
    }

    function onPointerDown(ev) {
      if (destroyed || state.paused || isExternallyPaused()) {
        return;
      }
      if (state.mode !== 'playing' || state.phase !== 'recall') {
        return;
      }
      var pt = getCanvasPoint(ev);
      var hit = findHitNode(pt.x, pt.y);
      if (hit >= 0) {
        state.cursorVisible = false;
        handleNodeInput(hit);
      }
    }

    function onKeyDown(ev) {
      if (destroyed) {
        return;
      }
      if (isEditableElement(document.activeElement)) {
        return;
      }
      if (isExternallyPaused()) {
        return;
      }

      var key = ev.key || '';
      var upper = key.toUpperCase();

      if (state.mode === 'start' && (key === 'Enter' || key === ' ')) {
        ev.preventDefault();
        startNewRun();
        return;
      }
      if (state.mode === 'gameover' && (key === 'Enter' || key === ' ')) {
        ev.preventDefault();
        startNewRun();
        return;
      }

      if (state.mode === 'playing' && (upper === 'P' || key === 'Escape')) {
        ev.preventDefault();
        setPaused(!state.paused);
        return;
      }

      if (state.paused || state.mode !== 'playing') {
        return;
      }

      if (upper === 'H') {
        ev.preventDefault();
        useEchoItem();
        return;
      }
      if (upper === 'F') {
        ev.preventDefault();
        useFreezeItem();
        return;
      }

      if (state.phase !== 'recall') {
        return;
      }

      for (var i = 0; i < state.nodes.length; i++) {
        if (state.nodes[i].keyLabel === upper) {
          ev.preventDefault();
          state.cursorVisible = false;
          handleNodeInput(i);
          return;
        }
      }

      if (key === 'ArrowRight' || key === 'ArrowDown') {
        ev.preventDefault();
        state.cursorVisible = true;
        state.cursorIndex = (state.cursorIndex + 1) % state.nodes.length;
      } else if (key === 'ArrowLeft' || key === 'ArrowUp') {
        ev.preventDefault();
        state.cursorVisible = true;
        state.cursorIndex = (state.cursorIndex + state.nodes.length - 1) % state.nodes.length;
      } else if (key === ' ' || key === 'Enter') {
        if (state.cursorVisible) {
          ev.preventDefault();
          handleNodeInput(state.cursorIndex);
        }
      }
    }

    function onStartClick() {
      startNewRun();
    }

    function onPauseClick() {
      setPaused(!state.paused);
    }

    function onResumeClick() {
      setPaused(false);
    }

    function onRetryClick() {
      startNewRun();
    }

    function onEchoClick() {
      useEchoItem();
    }

    function onFreezeClick() {
      useFreezeItem();
    }

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', updateLayoutScale);
    startBtn.addEventListener('click', onStartClick);
    pauseBtn.addEventListener('click', onPauseClick);
    resumeBtn.addEventListener('click', onResumeClick);
    pauseRestartBtn.addEventListener('click', onRetryClick);
    retryBtn.addEventListener('click', onRetryClick);
    echoItemUI.btn.addEventListener('click', onEchoClick);
    freezeItemUI.btn.addEventListener('click', onFreezeClick);

    updateLayoutScale();
    rafId = window.requestAnimationFrame(loop);

    function destroy() {
      if (destroyed) {
        return;
      }
      destroyed = true;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', updateLayoutScale);
      startBtn.removeEventListener('click', onStartClick);
      pauseBtn.removeEventListener('click', onPauseClick);
      resumeBtn.removeEventListener('click', onResumeClick);
      pauseRestartBtn.removeEventListener('click', onRetryClick);
      retryBtn.removeEventListener('click', onRetryClick);
      echoItemUI.btn.removeEventListener('click', onEchoClick);
      freezeItemUI.btn.removeEventListener('click', onFreezeClick);

      if (container.parentNode) {
        container.parentNode.removeChild(container);
      }
      if (styleEl && styleEl.parentNode) {
        styleEl.parentNode.removeChild(styleEl);
      }
    }

    if (safeApi && typeof safeApi.setPauseHandler === 'function') {
      safeApi.setPauseHandler(function (v) {
        setPaused(!!v);
      });
    }

    return {
      pause: function () {
        setPaused(true);
      },
      resume: function () {
        setPaused(false);
      },
      restart: function () {
        startNewRun();
      },
      destroy: destroy,
      __qa: !window.__GL_QA ? undefined : {
        state: function () {
          return {
            mode: state.mode, paused: state.paused, phase: state.phase,
            score: state.score, best: state.bestScore, stage: state.stage,
            lives: state.lives, combo: state.combo, maxCombo: state.maxCombo,
            coins: state.coinsEarned, fever: state.feverActive,
            seqLen: state.sequence.length, playIndex: state.playIndex,
            items: { echo: state.items.echo, freeze: state.items.freeze, shield: state.items.shield }
          };
        }
      }
    };
  }

  if (global.GameLand && typeof global.GameLand.register === 'function') {
    global.GameLand.register({
      id: GAME_ID,
      name: GAME_NAME,
      icon: GAME_ICON,
      genre: GAME_GENRE,
      desc: GAME_DESC,
      accents: ACCENTS,
      isNew: true,
      preview: preview,
      create: create
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
