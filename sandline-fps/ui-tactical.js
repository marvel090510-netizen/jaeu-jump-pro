/* ============================================================================
 * SANDLINE FPS — ui-tactical.js  (4차-A · tactical mobile-FPS UI kit)
 *   • Loader  : #sl-loader splash with real 0–100% progress + 4 stages + fadeOut()
 *   • Joystick: fixed, always-visible analog stick (base + 8-dir ticks + knob)
 *   • Buttons : SVG icon buttons (FIRE / ADS / RELOAD+ring / JUMP) replacing text circles
 *   • Title   : restructures #title into a cinematic wide lobby (no HTML edits needed)
 *   • Audio   : "TAP FOR SOUND" unlock chip that auto-hides once AudioContext is running
 *
 * Public API:  window.SL.UITactical   (see bottom of file)
 * Standalone:  include ui-tactical.css + this file AFTER the DOM (script at end of body).
 * ========================================================================== */
(function () {
  const SL = (window.SL = window.SL || {});
  const VERSION = '1.0.0';
  const $ = (id) => document.getElementById(id);
  const bodyClass = () => (document.body ? document.body.classList : null);

  // ==========================================================================
  // SVG ICONS
  // ==========================================================================
  const ICON = {
    fire: '<svg class="tt-ico" viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="27" fill="none" stroke="currentColor" stroke-width="2.2" opacity=".5"/>' +
      '<path d="M32 5v8M32 51v8M5 32h8M51 32h8" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" opacity=".9"/>' +
      '<path d="M32 14c4.8 4.6 7.2 10 7.2 15.8V43H24.8V29.8C24.8 24 27.2 18.6 32 14z" fill="currentColor"/>' +
      '<rect x="22.8" y="45" width="18.4" height="4.6" rx="1.2" fill="currentColor"/>' +
      '<path d="M32 21v17" stroke="rgba(0,0,0,.32)" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>',
    ads: '<svg class="tt-ico" viewBox="0 0 64 64" aria-hidden="true">' +
      '<circle cx="32" cy="32" r="18" fill="none" stroke="currentColor" stroke-width="2.6"/>' +
      '<circle cx="32" cy="32" r="2.8" fill="currentColor"/>' +
      '<path d="M32 4v14M32 46v14M4 32h14M46 32h14" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>' +
      '<path d="M32 22v6M32 36v6M22 32h6M36 32h6" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" opacity=".85"/>' +
      '<path d="M14 8l4 4M50 8l-4 4M14 56l4-4M50 56l-4-4" stroke="currentColor" stroke-width="2" stroke-linecap="round" opacity=".65"/>' +
      '</svg>',
    reload: '<svg class="tt-ico" viewBox="0 0 64 64" aria-hidden="true">' +
      '<path d="M50 31a18 18 0 1 0-2 9.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>' +
      '<path d="M50 16v12H38" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
      '<rect x="25.5" y="26" width="13" height="20" rx="2.4" fill="currentColor"/>' +
      '<path d="M28.5 31.5h7M28.5 36.5h7" stroke="rgba(0,0,0,.42)" stroke-width="2" stroke-linecap="round"/>' +
      '</svg>',
    jump: '<svg class="tt-ico" viewBox="0 0 64 64" aria-hidden="true">' +
      '<path d="M32 10L50 32H40.5V45H23.5V32H14z" fill="currentColor"/>' +
      '<path d="M18 54h28" stroke="currentColor" stroke-width="3.6" stroke-linecap="round"/>' +
      '<path d="M24.5 39.5h15" stroke="rgba(0,0,0,.28)" stroke-width="2"/>' +
      '</svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.4v15.2L20 12z" fill="currentColor"/></svg>',
    target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7.5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/><path d="M12 1.8v4M12 18.2v4M1.8 12h4M18.2 12h4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1" fill="currentColor"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L13 18V6L7.6 9.5H4z" fill="currentColor"/><path d="M16 9a4.6 4.6 0 0 1 0 6M18.6 6.4a8 8 0 0 1 0 11.2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.6L13 18V6L7.6 9.5H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    gear: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" stroke-width="1.6" opacity=".55"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2.6v2.6M12 18.8v2.6M2.6 12h2.6M18.8 12h2.6M5.4 5.4l1.9 1.9M16.7 16.7l1.9 1.9M18.6 5.4l-1.9 1.9M7.3 16.7l-1.9 1.9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>'
  };

  // ==========================================================================
  // ENVIRONMENT HELPERS
  // ==========================================================================
  function isTouchDevice() {
    try {
      return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
        ('ontouchstart' in window) || ((navigator.maxTouchPoints || 0) > 0);
    } catch (e) { return false; }
  }
  function isTouchUI() {
    const c = bodyClass();
    return !!(c && (c.contains('mobile') || c.contains('sl-force-touch')));
  }

  // ==========================================================================
  // 1. LOADER  (#sl-loader)
  // ==========================================================================
  const STAGES = [
    { id: 'engine', label: '3D 엔진 초기화', pct: [0, 22] },
    { id: 'weapons', label: '무기 5종 로드', pct: [22, 64] },
    { id: 'map', label: '수원 인계동 맵 구성', pct: [64, 92] },
    { id: 'ready', label: '준비 완료', pct: [92, 100] }
  ];

  let weaponsResolved = false, weaponsHook = null;
  function weaponsDone() {
    const W = window.SL && SL.Weapons;
    if (!W) return true;
    if (weaponsResolved) return true;
    if (W.ready && typeof W.ready.then === 'function') {
      if (!weaponsHook) {
        try { weaponsHook = W.ready.then(() => { weaponsResolved = true; }, () => { weaponsResolved = true; }); }
        catch (e) { weaponsResolved = true; }
      }
      return false;
    }
    if (W.loadState) {
      const ks = Object.keys(W.loadState);
      if (ks.length) return ks.every(k => W.loadState[k] !== 'loading');
    }
    return true;
  }

  const Loader = {
    el: null, _visible: false, _pct: 0, _stage: 0, _label: STAGES[0].label,
    _manual: false, _auto: false, _done: false, _autoTimer: 0, _fadeT: 0, _autoP: 0, _autoT0: 0, _autoT: 0,
    STAGES,

    build() {
      if (this.el) return this;
      const el = document.createElement('div');
      el.id = 'sl-loader';
      el.setAttribute('role', 'progressbar');
      el.setAttribute('aria-label', 'SANDLINE 로딩');
      el.setAttribute('aria-valuemin', '0'); el.setAttribute('aria-valuemax', '100'); el.setAttribute('aria-valuenow', '0');
      let steps = '';
      for (let i = 0; i < STAGES.length; i++) steps += '<div class="sl-ld-step" data-i="' + i + '"><i></i><span>' + STAGES[i].label + '</span></div>';
      el.innerHTML =
        '<div class="sl-ld-grid"></div><div class="sl-ld-diag"></div><div class="sl-ld-glow"></div><div class="sl-ld-vig"></div>' +
        '<div class="sl-ld-frame"><i></i><i></i><i></i><i></i></div>' +
        '<div class="sl-ld-top"><span>TACTICAL FIREARMS SIMULATION // <b>WEBGL</b></span><span>BUILD 4.0 · SUWON INGYE-DONG</span></div>' +
        '<div class="sl-ld-center">' +
          '<div class="sl-ld-emblem"><svg viewBox="0 0 120 132" aria-hidden="true">' +
            '<defs><linearGradient id="slLdg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4fe6da"/><stop offset="1" stop-color="#ff8a5c"/></linearGradient></defs>' +
            '<polygon points="60,4 112,32 112,100 60,128 8,100 8,32" fill="#07101a" stroke="url(#slLdg)" stroke-width="3"/>' +
            '<polygon points="60,16 101,38 101,94 60,116 19,94 19,38" fill="none" stroke="rgba(255,255,255,.32)" stroke-width="1.4"/>' +
            '<path d="M31 42 L60 68 L89 42" fill="none" stroke="#ffffff" stroke-width="5" stroke-linejoin="miter"/>' +
            '<path d="M31 61 L60 87 L89 61" fill="none" stroke="#4fe6da" stroke-width="5" stroke-linejoin="miter" opacity=".92"/>' +
            '<path d="M45 97 H75" stroke="#ffb15e" stroke-width="4"/>' +
          '</svg></div>' +
          '<h1 class="sl-ld-logo">SANDLINE</h1>' +
          '<div class="sl-ld-sub">사암 중정 · 수원 인계동 — 5무기 웨이브 아레나 FPS</div>' +
          '<div class="sl-ld-rule"></div>' +
        '</div>' +
        '<div class="sl-ld-bottom">' +
          '<div class="sl-ld-stage"><span class="sl-ld-stageno" id="sl-ld-idx">01</span><span class="sl-ld-stagetext" id="sl-ld-stage">' + STAGES[0].label + '</span><span class="sl-ld-pct" id="sl-ld-pct">0%</span></div>' +
          '<div class="sl-ld-bar"><div class="sl-ld-fill" id="sl-ld-fill"></div><div class="sl-ld-sweep"></div></div>' +
          '<div class="sl-ld-steps" id="sl-ld-steps">' + steps + '</div>' +
          '<div class="sl-ld-tip">TIP · 조이스틱을 크게 밀수록 빠르게 이동합니다 · 정조준(ADS) 중에는 반동과 탄 퍼짐이 줄어듭니다</div>' +
        '</div>';
      document.body.appendChild(el);
      this.el = el;
      this._fill = el.querySelector('#sl-ld-fill');
      this._pctEl = el.querySelector('#sl-ld-pct');
      this._idxEl = el.querySelector('#sl-ld-idx');
      this._stageEl = el.querySelector('#sl-ld-stage');
      this._steps = Array.prototype.slice.call(el.querySelectorAll('.sl-ld-step'));
      return this;
    },

    _render() {
      if (!this.el) return;
      const p = Math.max(0, Math.min(100, this._pct));
      this.el.style.setProperty('--pct', p.toFixed(1) + '%');
      this.el.setAttribute('aria-valuenow', String(Math.round(p)));
      if (this._pctEl) this._pctEl.textContent = Math.round(p) + '%';
      if (this._idxEl) this._idxEl.textContent = '0' + (this._stage + 1);
      if (this._stageEl) this._stageEl.textContent = this._label || STAGES[this._stage].label;
      for (let i = 0; i < this._steps.length; i++) {
        const s = this._steps[i];
        const done = i < this._stage || (this._done && i <= this._stage);
        s.classList.toggle('done', done);
        s.classList.toggle('on', i === this._stage && !done);
      }
    },

    /** Show the splash. opts.auto (default true) runs a self-driving progress if no manual API is called. */
    show(opts) {
      this.build();
      this._manual = false; this._auto = false; this._done = false;
      this._pct = 0; this._stage = 0; this._label = STAGES[0].label; this._autoP = 0;
      clearTimeout(this._fadeT); clearInterval(this._autoTimer); this._autoTimer = 0;
      const el = this.el;
      el.classList.remove('gone');
      void el.offsetWidth;
      el.classList.add('on');
      document.body.classList.add('sl-loading');
      this._visible = true;
      this._render();
      if (!opts || opts.auto !== false) this._startAuto();
      return this;
    },

    /** Manual progress: pct 0..100, optional stage text override. Cancels the auto driver. */
    progress(pct, label) {
      this._manual = true; this._auto = false;
      if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = 0; }
      if (typeof pct === 'number' && isFinite(pct)) this._pct = Math.max(0, Math.min(100, pct));
      if (label) this._label = String(label);
      this._render();
      return this;
    },

    /** Jump to a stage (number 0..3 or id: engine|weapons|map|ready). Never moves the bar backwards. */
    setStage(i) {
      this._manual = true; this._auto = false;
      if (typeof i === 'string') { const k = STAGES.findIndex(s => s.id === i); if (k >= 0) i = k; }
      i = Math.max(0, Math.min(STAGES.length - 1, i | 0));
      this._stage = i; this._label = STAGES[i].label;
      if (this._pct < STAGES[i].pct[0]) this._pct = STAGES[i].pct[0];
      this._render();
      return this;
    },

    /** 100% + all steps done; optionally auto fade out. */
    finish(fadeMs) {
      this._manual = true; this._auto = false;
      if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = 0; }
      this._pct = 100; this._stage = STAGES.length - 1; this._done = true; this._label = STAGES[STAGES.length - 1].label;
      this._render();
      if (fadeMs !== false) return this.fadeOut(fadeMs == null ? 520 : fadeMs);
      return Promise.resolve(true);
    },

    /** Fade out and remove from hit-testing. Returns a Promise resolved when hidden. */
    fadeOut(ms) {
      ms = ms == null ? 560 : ms;
      this._auto = false; this._manual = true;
      if (this._autoTimer) { clearInterval(this._autoTimer); this._autoTimer = 0; }
      this._done = true; this._stage = STAGES.length - 1; this._pct = 100; this._label = STAGES[STAGES.length - 1].label;
      this._render();
      const el = this.el;
      this._visible = false;
      if (!el) return Promise.resolve(true);
      el.classList.remove('on');
      clearTimeout(this._fadeT);
      return new Promise((resolve) => {
        this._fadeT = setTimeout(() => {
          el.classList.add('gone');
          document.body.classList.remove('sl-loading');
          try { Hint.refresh(); } catch (e) { }
          resolve(true);
        }, ms + 20);
      });
    },

    hide() {
      if (!this.el) return;
      clearTimeout(this._fadeT); clearInterval(this._autoTimer); this._autoTimer = 0;
      this._auto = false; this._visible = false;
      this.el.classList.remove('on'); this.el.classList.add('gone');
      document.body.classList.remove('sl-loading');
    },

    isVisible() { return !!this._visible; },

    // ---- self-driving progress (used when the integration agent relies on auto) ----
    _startAuto() {
      this._auto = true; this._manual = false; this._autoT0 = performance.now(); this._autoP = 0; this._autoT = 0;
      clearInterval(this._autoTimer);
      this._autoTimer = setInterval(() => this._autoStep(), 40);
    },
    _applyAuto(pct, stage) {
      if (pct > this._pct) this._pct = Math.min(100, pct);
      if (stage > this._stage) { this._stage = Math.min(STAGES.length - 1, stage); this._label = STAGES[this._stage].label; }
      this._render();
    },
    _autoStep() {
      if (!this._auto || this._manual) { clearInterval(this._autoTimer); this._autoTimer = 0; return; }
      const el = performance.now() - this._autoT0;
      const gameOk = !!(window.SL && SL.game && SL.game.api);
      const wDone = weaponsDone();
      if (el > 9000) { this._autoFinish(); return; }
      switch (this._autoP) {
        case 0: // engine boot (min 260ms so the stage is readable)
          this._applyAuto(Math.min(8 + el * 0.045, 20), 0);
          if (gameOk && el > 260) { this._autoP = 1; this._autoT = performance.now(); }
          break;
        case 1: { // weapons
          const t = performance.now() - this._autoT;
          const pct = wDone ? Math.min(64, 24 + t * 0.09) : Math.min(58, 24 + t * 0.05);
          this._applyAuto(Math.max(this._pct, pct), 1);
          if ((wDone && t > 280 && pct >= 63.5) || t > 3200) { this._autoP = 2; this._autoT = performance.now(); }
          break;
        }
        case 2: { // map
          const t = performance.now() - this._autoT;
          const pct = Math.min(92, 64 + t * 0.13);
          this._applyAuto(Math.max(this._pct, pct), 2);
          if (pct >= 92 && t > 280) { this._autoP = 3; this._autoT = performance.now(); }
          break;
        }
        case 3: { // ready
          const t = performance.now() - this._autoT;
          const pct = Math.min(100, 92 + t * 0.06);
          this._applyAuto(Math.max(this._pct, pct), 3);
          if (pct >= 100 && t > 200) { this._autoP = 4; this._autoT = performance.now(); }
          break;
        }
        case 4:
          if (performance.now() - this._autoT > 180) this._autoFinish();
          break;
      }
    },
    _autoFinish() {
      this._auto = false;
      clearInterval(this._autoTimer); this._autoTimer = 0;
      this._pct = 100; this._stage = STAGES.length - 1; this._done = true; this._label = STAGES[this._stage].label;
      this._render();
      clearTimeout(this._fadeT);
      this._fadeT = setTimeout(() => { if (!this._manual) this.fadeOut(560); }, 160);
    }
  };

  // ==========================================================================
  // 2. JOYSTICK  (#sl-joy — fixed analog base + 8-dir tick ring + thumb knob)
  // ==========================================================================
  function joyRingSvg() {
    let s = '<circle class="outer" cx="100" cy="100" r="97"/><circle class="inner" cx="100" cy="100" r="70"/>';
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4 - Math.PI / 2;
      const card = i % 2 === 0;
      const r1 = card ? 77 : 84, r2 = card ? 93 : 91;
      const x1 = 100 + Math.cos(a) * r1, y1 = 100 + Math.sin(a) * r1;
      const x2 = 100 + Math.cos(a) * r2, y2 = 100 + Math.sin(a) * r2;
      const cls = 'tk' + (card ? ' card' : '') + (i === 0 ? ' n' : '');
      s += '<line class="' + cls + '" x1="' + x1.toFixed(1) + '" y1="' + y1.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) + '"/>';
    }
    // 4 inner direction diamonds (N/E/S/W)
    for (let i = 0; i < 4; i++) {
      s += '<rect class="tk card" x="97" y="24" width="6" height="6" transform="rotate(45 100 27) rotate(' + (i * 90) + ' 100 100)" opacity=".7"/>';
    }
    return s;
  }

  const Joystick = {
    el: null, base: null, zone: null, knob: null, dir: null,
    _pid: null, _x: 0, _y: 0, _bound: false, _enabled: true,
    autoBind: true,
    onChange: null,

    build() {
      if (this.el) return this;
      const host = $('hud') || document.body;
      const el = document.createElement('div');
      el.id = 'sl-joy';
      el.innerHTML =
        '<div id="sl-joy-zone"></div>' +
        '<div id="sl-joy-base">' +
          '<svg class="sl-joy-ring" viewBox="0 0 200 200" aria-hidden="true">' + joyRingSvg() + '</svg>' +
          '<div class="sl-joy-dir"></div>' +
          '<div id="sl-joy-knob"></div>' +
        '</div>';
      host.appendChild(el);
      this.el = el;
      this.zone = el.querySelector('#sl-joy-zone');
      this.base = el.querySelector('#sl-joy-base');
      this.knob = el.querySelector('#sl-joy-knob');
      this.dir = el.querySelector('.sl-joy-dir');
      return this;
    },

    bind() {
      if (this._bound || !this.el) return;
      this._bound = true;
      const zone = this.zone;
      const down = (e) => {
        if (!this._enabled || this._pid !== null) return;
        const g = window.SL && SL.game;
        if (g && g.state && g.state !== 'playing') return;
        this._pid = e.pointerId != null ? e.pointerId : 't';
        try { if (e.pointerId != null) zone.setPointerCapture(e.pointerId); } catch (err) { }
        if (e.cancelable) e.preventDefault();
        this._updateFromPoint(e.clientX, e.clientY, true);
      };
      const move = (e) => {
        if (this._pid === null || (e.pointerId != null && e.pointerId !== this._pid)) return;
        if (e.cancelable) e.preventDefault();
        this._updateFromPoint(e.clientX, e.clientY, false);
      };
      const up = (e) => {
        if (this._pid === null) return;
        if (e && e.pointerId != null && e.pointerId !== this._pid) return;
        this.reset();
      };
      if (window.PointerEvent) {
        zone.addEventListener('pointerdown', down);
        zone.addEventListener('pointermove', move);
        zone.addEventListener('pointerup', up);
        zone.addEventListener('pointercancel', up);
        zone.addEventListener('lostpointercapture', up);
      } else {
        zone.addEventListener('touchstart', (e) => { const t = e.changedTouches[0]; if (t) down({ pointerId: t.identifier, clientX: t.clientX, clientY: t.clientY, cancelable: true, preventDefault: () => e.preventDefault() }); }, { passive: false });
        zone.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) if (t.identifier === this._pid) { move({ pointerId: t.identifier, clientX: t.clientX, clientY: t.clientY, cancelable: true, preventDefault: () => e.preventDefault() }); } }, { passive: false });
        const te = (e) => { for (const t of e.changedTouches) if (t.identifier === this._pid) this.reset(); };
        zone.addEventListener('touchend', te); zone.addEventListener('touchcancel', te);
        zone.addEventListener('mousedown', (e) => { down({ pointerId: 'm', clientX: e.clientX, clientY: e.clientY, cancelable: true, preventDefault: () => e.preventDefault() }); e.preventDefault(); });
        window.addEventListener('mousemove', (e) => { if (this._pid === 'm') move({ pointerId: 'm', clientX: e.clientX, clientY: e.clientY, cancelable: true, preventDefault: () => { } }); });
        window.addEventListener('mouseup', () => { if (this._pid === 'm') this.reset(); });
      }
      window.addEventListener('blur', () => this.reset());
      return this;
    },

    _updateFromPoint(cx, cy, isDown) {
      const r = this.base.getBoundingClientRect();
      if (!r.width) return;
      const bx = r.left + r.width / 2, by = r.top + r.height / 2;
      const R = r.width * 0.30;                 // knob travel radius
      let dx = cx - bx, dy = cy - by;
      const len = Math.hypot(dx, dy);
      let nx = 0, ny = 0, kx = 0, ky = 0;
      if (len > R * 0.12) {
        const cl = Math.min(len, R);
        nx = (dx / len) * (cl / R); ny = (dy / len) * (cl / R);
        kx = (dx / len) * cl; ky = (dy / len) * cl;
      }
      this._x = Math.max(-1, Math.min(1, nx)); this._y = Math.max(-1, Math.min(1, ny));
      this.knob.style.transform = 'translate(calc(-50% + ' + kx.toFixed(1) + 'px), calc(-50% + ' + ky.toFixed(1) + 'px))';
      const ang = Math.atan2(ky, kx) * 180 / Math.PI + 90;
      this.dir.style.setProperty('--dir', ang.toFixed(1) + 'deg');
      this.base.classList.toggle('active', (this._x !== 0 || this._y !== 0 || !!isDown));
      this._applyInput();
      return { x: this._x, y: this._y };
    },

    _applyInput() {
      if (this.autoBind) {
        const g = window.SL && SL.game;
        if (g && g.input) { g.input.joyX = this._x; g.input.joyY = this._y; }
      }
      if (typeof this.onChange === 'function') { try { this.onChange(this._x, this._y); } catch (e) { } }
    },

    /** Programmatic value (-1..1 each axis; +y = backward/down on screen). */
    setValue(x, y) {
      if (!this.el) this.build();
      x = Math.max(-1, Math.min(1, +x || 0)); y = Math.max(-1, Math.min(1, +y || 0));
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      this._x = x; this._y = y;
      const R = this.base.getBoundingClientRect().width * 0.30;
      this.knob.style.transform = 'translate(calc(-50% + ' + (x * R).toFixed(1) + 'px), calc(-50% + ' + (y * R).toFixed(1) + 'px))';
      this.dir.style.setProperty('--dir', (Math.atan2(y, x) * 180 / Math.PI + 90).toFixed(1) + 'deg');
      this.base.classList.toggle('active', len > 0.02);
      this._applyInput();
      return this.getValue();
    },

    reset() {
      this._pid = null; this._x = 0; this._y = 0;
      if (this.knob) this.knob.style.transform = 'translate(-50%,-50%)';
      if (this.base) this.base.classList.remove('active');
      this._applyInput();
    },

    getValue() { return { x: this._x, y: this._y }; },
    setEnabled(on) { this._enabled = !!on; if (!on) this.reset(); }
  };

  // ==========================================================================
  // 3. BUTTONS  (icon touch controls + reload ring + pulse)
  // ==========================================================================
  const RELOAD_RING_C = 185.4; // 2πr for r=29.5 in the 64 viewBox

  function setReloadRing(pct) {
    const ring = document.querySelector('#btnReload .tt-ring .fill');
    if (!ring) return;
    const p = Math.max(0, Math.min(100, +pct || 0));
    ring.style.strokeDashoffset = String(RELOAD_RING_C * (1 - p / 100));
  }

  let shotTimer = 0;
  function pulseFire() {
    const fb = $('btnFire'); if (!fb) return;
    fb.classList.remove('shot'); void fb.offsetWidth; fb.classList.add('shot');
    clearTimeout(shotTimer);
    shotTimer = setTimeout(() => { if (fb) fb.classList.remove('shot'); }, 190);
  }

  function decorateButtons() {
    const fire = $('btnFire');
    if (fire) {
      fire.classList.add('tt-btn', 'tt-fire'); fire.innerHTML = ICON.fire + '<span class="tt-lbl">FIRE</span>';
      const press = () => { fire.classList.add('firing'); };
      const release = () => setTimeout(() => {
        const g = window.SL && SL.game;
        if (!(g && g.input && g.input.fire)) fire.classList.remove('firing');
      }, 0);
      ['pointerdown', 'touchstart', 'mousedown'].forEach(ev => fire.addEventListener(ev, press, { passive: true }));
      ['pointerup', 'pointercancel', 'touchend', 'touchcancel', 'mouseup'].forEach(ev => fire.addEventListener(ev, release, { passive: true }));
    }
    const ads = $('btnAds');
    if (ads) { ads.classList.add('tt-btn', 'tt-ads'); ads.innerHTML = ICON.ads + '<span class="tt-lbl">ADS</span>'; }
    const jump = $('btnJump');
    if (jump) { jump.classList.add('tt-btn', 'tt-jump'); jump.innerHTML = ICON.jump + '<span class="tt-lbl">JUMP</span>'; }
    const reload = $('btnReload');
    if (reload) {
      reload.classList.add('tt-btn', 'tt-reload');
      reload.innerHTML =
        '<svg class="tt-ring" viewBox="0 0 64 64" aria-hidden="true"><circle class="bg" cx="32" cy="32" r="29.5"/><circle class="fill" cx="32" cy="32" r="29.5"/></svg>' +
        ICON.reload + '<span class="tt-lbl">RELOAD</span>';
    }
  }

  function decorateIconButtons() {
    const put = (id, svg) => { const b = $(id); if (b) { b.innerHTML = svg; b.classList.add('tt-ico'); } };
    put('btnPause', ICON.pause);
    put('btnFull', ICON.full);
    put('btnSens', ICON.gear);
    decorateSoundButtons();
    watchSoundButtons();
  }
  function soundSvgFor(btn) {
    const off = (btn.textContent || '').indexOf('🔇') >= 0 || btn.getAttribute('data-sound') === 'off';
    return off ? ICON.soundOff : ICON.soundOn;
  }
  function decorateSoundButtons() {
    ['btnMute', 'btnSoundTitle'].forEach((id) => {
      const b = $(id); if (!b) return;
      b.innerHTML = soundSvgFor(b); b.classList.add('tt-ico');
    });
  }
  function watchSoundButtons() {
    // game.js's updateSoundIcons() writes emoji textContent — re-swap it to SVG when that happens.
    ['btnMute', 'btnSoundTitle'].forEach((id) => {
      const b = $(id); if (!b || b._slWatch) return; b._slWatch = true;
      try {
        const mo = new MutationObserver(() => {
          if (b.querySelector('svg')) return;
          b.innerHTML = soundSvgFor(b);
          b.classList.add('tt-ico');
        });
        mo.observe(b, { childList: true, characterData: true, subtree: true });
      } catch (e) { }
    });
  }

  // ==========================================================================
  // 4. TITLE — cinematic wide lobby restructure
  // ==========================================================================
  function buildTitle() {
    const title = $('title'); if (!title || title._slBuilt) return;
    title._slBuilt = true;
    title.insertAdjacentHTML('afterbegin',
      '<div class="sl-frame" aria-hidden="true"><i></i><i></i><i></i><i></i></div>' +
      '<div class="sl-side" aria-hidden="true">SANDLINE // SUWON INGYE-DONG // 5 WEAPONS // TACTICAL FPS 4.0</div>');

    // top-left header cluster
    const head = document.createElement('div'); head.className = 'sl-head';
    ['.t-kicker', '.t-logo', '.t-sub'].forEach((sel) => { const el = title.querySelector(sel); if (el) head.appendChild(el); });
    if (head.childNodes.length) title.appendChild(head);

    // bottom cinematic action bar
    const bar = document.createElement('div'); bar.className = 'sl-bottombar';
    const bl = document.createElement('div'); bl.className = 'sl-bl';
    const br = document.createElement('div'); br.className = 'sl-br';
    bar.appendChild(bl); bar.appendChild(br); title.appendChild(bar);
    const map = $('mapToggle'); if (map) bl.appendChild(map);
    const skin = $('skinPickTitle'); if (skin) bl.appendChild(skin);
    const best = $('bestTitle'); if (best) br.appendChild(best);
    const note = $('loadNote'); if (note) br.appendChild(note);
    const btns = title.querySelector('.t-btns'); if (btns) br.appendChild(btns);

    // action button contents (same <button> elements, listeners untouched)
    const bw = $('btnWave');
    if (bw) bw.innerHTML = '<span class="tb-ico">' + ICON.play + '</span><span class="tb-txt"><span class="tb-en">PLAY · WAVE MODE</span><b class="tb-main">웨이브 시작</b></span>';
    const ba = $('btnAim');
    if (ba) ba.innerHTML = '<span class="tb-ico">' + ICON.target + '</span><span class="tb-txt"><span class="tb-en">AIM RANGE</span><b class="tb-main">사격장</b><em>30킬 타임어택</em></span>';
  }

  // ==========================================================================
  // 5. AUDIO UNLOCK HINT CHIP
  // ==========================================================================
  const Hint = {
    el: null,
    build() {
      if (this.el) return;
      const el = document.createElement('div');
      el.id = 'sl-audio-hint';
      el.setAttribute('role', 'button');
      el.innerHTML = ICON.soundOff + '<b>탭해서 사운드 켜기</b><em>TAP FOR SOUND</em>';
      const kick = (e) => {
        if (e && e.cancelable && e.type !== 'click') { /* don't swallow */ }
        try { if (SL.Audio) { SL.Audio.init(); SL.Audio.unlock('hint'); SL.Audio.play('ui'); } } catch (err) { }
        setTimeout(() => this.refresh(), 60);
      };
      el.addEventListener('click', kick);
      el.addEventListener('pointerdown', kick);
      document.body.appendChild(el);
      this.el = el;
    },
    refresh() {
      if (!this.el) return;
      let show = false;
      const A = window.SL && SL.Audio;
      if (A) {
        let unlocked = false;
        try { unlocked = A.isUnlocked ? A.isUnlocked() : false; } catch (e) { }
        const titleOn = !!document.querySelector('#title.show');
        const hudOn = !!document.querySelector('#hud.show');
        show = !unlocked && !A.muted && (titleOn || !hudOn);
      }
      this.el.classList.toggle('on', !!show);
    }
  };

  // ==========================================================================
  // 6. rAF DRIVER — mirrors game state onto the touch buttons
  //    (reload ring %, fire press glow/punch, ADS active border)
  // ==========================================================================
  let rafN = 0;
  const mirror = { fire: false, ads: false, ringPct: -1, reloading: false };
  function tick() {
    requestAnimationFrame(tick);
    try {
      if (!isTouchUI()) { rafN++; if ((rafN % 30) === 0) Hint.refresh(); return; }
      const rb = $('reloadBar'), rf = $('reloadFill'), rbtn = $('btnReload');
      if (rb && rf && rbtn) {
        const on = rb.classList.contains('show');
        const pct = on ? (parseFloat(rf.style.width) || 0) : 0;
        if (on !== mirror.reloading) { mirror.reloading = on; rbtn.classList.toggle('reloading', on); if (!on) { mirror.ringPct = -1; setReloadRing(0); } }
        if (on && pct !== mirror.ringPct) { mirror.ringPct = pct; setReloadRing(pct); }
      }
      const g = window.SL && SL.game;
      if (g && g.input) {
        const f = !!g.input.fire;
        if (f !== mirror.fire) {
          mirror.fire = f;
          const fb = $('btnFire');
          if (fb) fb.classList.toggle('firing', f);
          if (f) pulseFire();
        }
        const ads = !!(g.wp && (g.wp.adsToggle || g.wp.adsHeld));
        if (ads !== mirror.ads) {
          mirror.ads = ads;
          const ab = $('btnAds');
          if (ab) ab.classList.toggle('active', ads);
        }
      }
    } catch (e) { }
    rafN++;
    if ((rafN % 30) === 0) Hint.refresh();
  }

  // ==========================================================================
  // 7. PUBLIC API
  // ==========================================================================
  let inited = false;

  const api = {
    version: VERSION,
    Loader: Loader,
    Joystick: Joystick,
    Title: { build: buildTitle },
    Buttons: {
      pulse: (which) => { if (!which || which === 'fire') pulseFire(); },
      setReload: (pct) => { setReloadRing(pct == null ? 0 : pct); },
      setAds: (on) => { const b = $('btnAds'); if (b) b.classList.toggle('active', !!on); },
      setActive: (which, on) => { const b = $('btn' + which.charAt(0).toUpperCase() + which.slice(1)); if (b) b.classList.toggle('active', !!on); },
      decorate: decorateButtons
    },
    audio: { refresh: () => Hint.refresh(), hintEl: () => Hint.el },
    get forceTouch() { return !!api._forceTouch; },
    _forceTouch: false,
    touchMode: 'auto',

    isTouchDevice: isTouchDevice,
    isTouchUI: isTouchUI,

    /** Force-show the touch controls on desktop (true) / back to auto (false or null). */
    setForceTouch(on) {
      api._forceTouch = !!on;
      api.touchMode = on ? 'force' : 'auto';
      const bc = document.body.classList;
      bc.toggle('sl-force-touch', !!on);
      if (on) bc.add('mobile');
      else if (!isTouchDevice()) bc.remove('mobile');
      return api._forceTouch;
    },

    init(opts) {
      if (inited) return api;
      inited = true;
      const bc = document.body.classList;
      bc.add('sl-ui');
      const touch = isTouchDevice();
      bc.toggle('sl-touch', touch);
      document.documentElement.classList.add('sl-ui-root');

      buildTitle();
      decorateButtons();
      decorateIconButtons();
      Joystick.build(); Joystick.bind();
      Hint.build();
      Loader.build();

      // optional force flags: ?touch=1 | ?touch=0
      let q = null;
      try { q = new URLSearchParams(location.search).get('touch'); } catch (e) { }
      if (q === '1' || q === 'true') api.setForceTouch(true);
      else if (q === '0' || q === 'false') { /* keep auto */ }

      if (!opts || opts.auto !== false) Loader.show({ auto: true });
      requestAnimationFrame(tick);
      setTimeout(() => { try { Hint.refresh(); } catch (e) { } }, 30);
      return api;
    },

    debug() {
      const btn = (id) => { const b = $(id); return b ? { ok: true, svg: !!b.querySelector('svg'), cls: b.className } : { ok: false }; };
      const jr = Joystick.base ? Joystick.base.getBoundingClientRect() : null;
      return {
        version: VERSION, inited,
        touchDevice: isTouchDevice(), touchUI: isTouchUI(), forceTouch: api._forceTouch,
        bodyClass: document.body.className,
        window: { w: window.innerWidth, h: window.innerHeight, dpr: window.devicePixelRatio || 1 },
        loader: { exists: !!Loader.el, visible: Loader._visible, pct: Math.round(Loader._pct), stage: Loader._stage, label: Loader._label, manual: Loader._manual, auto: Loader._auto, done: Loader._done },
        joystick: { exists: !!Joystick.el, x: Joystick._x, y: Joystick._y, active: !!(Joystick.base && Joystick.base.classList.contains('active')), rect: jr ? { l: Math.round(jr.left), t: Math.round(jr.top), w: Math.round(jr.width), h: Math.round(jr.height) } : null },
        buttons: { fire: btn('btnFire'), ads: btn('btnAds'), reload: btn('btnReload'), jump: btn('btnJump'), pause: btn('btnPause'), mute: btn('btnMute'), full: btn('btnFull'), soundTitle: btn('btnSoundTitle'), sens: btn('btnSens') },
        title: { built: !!($('title') && $('title')._slBuilt), head: !!document.querySelector('.sl-head'), bar: !!document.querySelector('.sl-bottombar'), btnWaveHtml: !!($('btnWave') && $('btnWave').querySelector('.tb-main')) },
        audio: (window.SL && SL.Audio && SL.Audio.diag) ? SL.Audio.diag() : null,
        hintOn: !!(Hint.el && Hint.el.classList.contains('on'))
      };
    }
  };

  SL.UITactical = api;

  // ---- auto-init ----
  function autoInit() {
    try { api.init(); } catch (e) { try { console.warn('UITactical init error', e); } catch (e2) { } }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', autoInit);
  } else {
    autoInit();
  }
})();
