/* SANDLINE — WebAudio procedural sound engine (v4 "punch" overhaul)
 * 100% synthesized (no files / no network). Layers: transient crack + blast body +
 * sub kick + mechanical action click + reverb tail, glued through soft-clip + compressor.
 * Mobile unlock: silent-buffer kick + resume() retries + global capture gesture listeners.
 */
(function () {
  const SL = (window.SL = window.SL || {});
  const MASTER = 0.82;          // pre-shaper master gain (post: soft-clip -> compressor)
  const DRIVE = 1.65;           // tanh soft-clip drive
  const REVERB_SEND = null;     // per-sound "send" values live in the sound table

  // ---------- cached waveshaper curves ----------
  const curveCache = {};
  function makeCurve(drive) {
    const key = String(drive);
    if (curveCache[key]) return curveCache[key];
    const n = 1024, curve = new Float32Array(n);
    const k = Math.max(0.01, drive), norm = Math.tanh(k);
    for (let i = 0; i < n; i++) {
      const x = (i / (n - 1)) * 2 - 1;
      curve[i] = Math.tanh(k * x) / norm;
    }
    curveCache[key] = curve;
    return curve;
  }

  const A = {
    ctx: null, master: null, comp: null, shaper: null, out: null,
    noiseBuf: null, reverb: null, reverbIn: null, reverbOut: null, silentBuf: null,
    muted: false, ok: false,
    _inited: false, _bind: false, _gestures: 0, _unlockTries: 0, _lastGesture: '',
    _lastResume: '', _unlockAt: 0, _retryT: [], _wasRunning: false,
    _listeners: [], _plays: 0, _last: null, _startedAt: 0, _stateHook: false,

    // ================= INIT =================
    init() {
      if (this._inited) { this._bindGestures(); return this.ok; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { this.ctx = new AC(); }
        const c = this.ctx;
        this.master = c.createGain();
        this.master.gain.value = this.muted ? 0 : MASTER;

        // soft clipper (adds density + keeps transients from hard-clipping)
        this.shaper = c.createWaveShaper();
        this.shaper.curve = makeCurve(DRIVE);
        this.shaper.oversample = '2x';

        // glue compressor (punch + loudness)
        this.comp = c.createDynamicsCompressor();
        try {
          this.comp.threshold.value = -13; this.comp.knee.value = 12;
          this.comp.ratio.value = 5.5; this.comp.attack.value = 0.002; this.comp.release.value = 0.17;
        } catch (e) { }

        // final output trim
        this.out = c.createGain();
        this.out.gain.value = 1.0;

        this.master.connect(this.shaper);
        this.shaper.connect(this.comp);
        this.comp.connect(this.out);
        this.out.connect(c.destination);

        // reverb impulse (synthesized decaying noise, stereo, ~0.9s)
        try {
          this.reverbIn = c.createGain(); this.reverbIn.gain.value = 1.0;
          this.reverb = c.createConvolver();
          this.reverb.buffer = this._makeImpulse(0.9, 2.6);
          this.reverbOut = c.createGain(); this.reverbOut.gain.value = 0.62;
          this.reverbIn.connect(this.reverb); this.reverb.connect(this.reverbOut); this.reverbOut.connect(this.master);
        } catch (e) { this.reverbIn = null; }

        // white noise buffer (2.4s mono)
        const len = Math.floor(c.sampleRate * 2.4);
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;

        // 1-sample silent buffer for mobile unlock kick
        try {
          const sb = c.createBuffer(1, 1, c.sampleRate);
          sb.getChannelData(0)[0] = 0;
          this.silentBuf = sb;
        } catch (e) { this.silentBuf = null; }

        this.ok = true; this._inited = true; this._startedAt = performance.now();
        this._wasRunning = c.state === 'running';

        // react to OS-level state changes (phone call, backgrounding, etc.)
        try {
          c.onstatechange = () => {
            const running = c.state === 'running';
            if (running && !this._wasRunning) this._fireUnlocked('statechange');
            this._wasRunning = running;
          };
        } catch (e) { }

        this._bindGestures();
        // if the context was born running (desktop, or gesture already happened), notify
        if (this._wasRunning) setTimeout(() => this._fireUnlocked('born-running'), 0);
      } catch (e) {
        this.ok = false; this._inited = false;
      }
      return this.ok;
    },

    _makeImpulse(sec, decay) {
      const c = this.ctx, sr = c.sampleRate, n = Math.floor(sr * sec);
      const ir = c.createBuffer(2, n, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          const env = Math.pow(1 - t, decay);
          const w = Math.random() * 2 - 1;
          lp += (w - lp) * (0.35 - 0.28 * t);        // darker tail over time
          data[i] = lp * env;
        }
        // a few early reflections for a courtyard feel
        const taps = [0.013, 0.029, 0.047, 0.071];
        for (let k = 0; k < taps.length; k++) {
          const idx = Math.floor(taps[k] * sr * (1 + ch * 0.07));
          if (idx < n) data[idx] += (k % 2 ? -1 : 1) * (0.5 - k * 0.09);
        }
      }
      return ir;
    },

    // ================= MOBILE UNLOCK =================
    _bindGestures() {
      if (this._bind || typeof window === 'undefined') return;
      this._bind = true;
      const handler = (ev) => {
        this._gestures++;
        this._lastGesture = ev.type || '';
        if (!this._inited) this.init();
        if (this.ok && this.ctx.state === 'running') { this._unlockAt = performance.now(); this._wasRunning = true; return; }
        this.unlock(ev.type || 'gesture');
      };
      const evs = ['touchstart', 'touchend', 'pointerdown', 'pointerup', 'mousedown', 'click', 'keydown'];
      for (const ev of evs) {
        try { window.addEventListener(ev, handler, { capture: true, passive: true }); } catch (e) {
          try { window.addEventListener(ev, handler, true); } catch (e2) { }
        }
      }
      try {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && !this.isUnlocked()) this.unlock('visible');
        });
      } catch (e) { }
      try {
        window.addEventListener('focus', () => { if (this.ok && !this.isUnlocked()) this.unlock('focus'); });
      } catch (e) { }
    },

    _afterState(src, ok) {
      this._lastResume = src + (ok === false ? ':fail' : '');
      const running = !!(this.ok && this.ctx && this.ctx.state === 'running');
      if (running && !this._wasRunning) { this._wasRunning = true; this._fireUnlocked(src); }
      else if (!running) this._wasRunning = false;
    },

    _fireUnlocked(src) {
      const list = this._listeners.slice();
      for (const fn of list) { try { fn(src); } catch (e) { } }
    },

    /** Aggressive unlock: resume() + silent-buffer kick + staggered resume retries. Call from any user gesture. */
    unlock(src) {
      if (!this._inited) this.init();
      if (!this.ok) return false;
      const c = this.ctx;
      if (c.state === 'running') { this._flushRetry(); this._afterState('already-running'); this._unlockAt = performance.now(); return true; }
      this._unlockTries++;
      this._unlockAt = performance.now();
      const tryResume = () => {
        if (c.state === 'running') { this._afterState('already-running'); return; }
        try {
          const p = c.resume();
          if (p && p.then) p.then(() => this._afterState('resume', true)).catch(() => this._afterState('resume', false));
          else this._afterState('resume');
        } catch (e) { this._afterState('resume', false); }
        // 1-sample silent buffer played inside the gesture — required by iOS Safari / some Android WebViews
        try {
          if (this.silentBuf) {
            const s = c.createBufferSource(); s.buffer = this.silentBuf;
            s.connect(c.destination); s.start(0);
            try { s.onended = () => { try { s.disconnect(); } catch (e) { } }; } catch (e) { }
          }
        } catch (e) { }
      };
      tryResume();
      // staggered retries while still suspended (WebView sometimes drops the first resume)
      if (this._retryT.length > 12) this._flushRetry();   // cap timer pile-up from rapid taps
      const delays = [40, 130, 300, 650, 1300, 2400];
      for (const ms of delays) {
        const id = setTimeout(() => {
          if (!this.ok) return;
          if (this.ctx.state === 'running') { this._flushRetry(); this._afterState('retry-running', true); return; }
          try {
            const p = this.ctx.resume();
            if (p && p.then) p.then(() => this._afterState('retry', true)).catch(() => { });
          } catch (e) { }
        }, ms);
        this._retryT.push(id);
      }
      return this.isUnlocked();
    },
    _flushRetry() { for (const id of this._retryT) clearTimeout(id); this._retryT = []; },

    /** legacy alias used by game.js */
    resume() {
      if (this.ok && this.ctx.state === 'running') return;
      this.unlock('resume');
    },

    isUnlocked() { return !!(this.ok && this.ctx && this.ctx.state === 'running'); },

    onUnlock(fn) {
      if (typeof fn !== 'function') return () => { };
      this._listeners.push(fn);
      if (this.isUnlocked()) setTimeout(() => { try { fn('already'); } catch (e) { } }, 0);
      return () => { const i = this._listeners.indexOf(fn); if (i >= 0) this._listeners.splice(i, 1); };
    },

    diag() {
      const c = this.ctx;
      return {
        supported: !!(window.AudioContext || window.webkitAudioContext),
        ok: this.ok, state: c ? c.state : 'none', unlocked: this.isUnlocked(),
        sampleRate: c ? c.sampleRate : 0,
        baseLatency: c && c.baseLatency ? +c.baseLatency.toFixed(4) : null,
        outputLatency: c && c.outputLatency ? +c.outputLatency.toFixed(4) : null,
        muted: this.muted, masterGain: c && this.master ? +this.master.gain.value.toFixed(3) : 0,
        gestures: this._gestures, lastGesture: this._lastGesture, unlockTries: this._unlockTries,
        lastResume: this._lastResume, plays: this._plays, lastPlayed: this._last,
        voicesQueued: this._retryT.length, listeners: this._listeners.length,
        visibility: typeof document !== 'undefined' ? document.visibilityState : null,
        reverb: !!this.reverb, compressor: !!this.comp, shaper: !!this.shaper,
        now: c ? +c.currentTime.toFixed(3) : 0
      };
    },

    setMuted(m) {
      this.muted = !!m;
      if (this.ok && this.master) {
        try { this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER, this.ctx.currentTime, 0.02); }
        catch (e) { this.master.gain.value = this.muted ? 0 : MASTER; }
      }
    },
    toggleMuted() { this.setMuted(!this.muted); return this.muted; },

    // ================= LOW-LEVEL LAYERS =================
    _route(node, o, g) {
      // node -> g (gain envelope) -> master + optional reverb send + optional pan
      const c = this.ctx;
      let tail = g;
      if (o.pan && typeof c.createStereoPanner === 'function') {
        const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, o.pan));
        g.connect(p); tail = p;
      }
      tail.connect(this.master);
      if (o.send && this.reverbIn) {
        const s = c.createGain(); s.gain.value = o.send;
        tail.connect(s); s.connect(this.reverbIn);
      }
    },

    _noise(o) {
      const c = this.ctx, t = c.currentTime + (o.delay || 0);
      const dur = Math.max(0.012, o.dur || 0.1);
      const src = c.createBufferSource(); src.buffer = this.noiseBuf;
      src.playbackRate.value = o.rate || 1;
      let f = c.createBiquadFilter(); f.type = o.type || 'lowpass';
      const fr = Math.max(24, o.freq || 1000);
      f.frequency.setValueAtTime(fr, t);
      if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(24, o.freqEnd), t + (o.freqTime || dur));
      f.Q.value = o.Q || 0.8;
      let node = f;
      src.connect(f);
      if (o.drive) {
        const ws = c.createWaveShaper(); ws.curve = makeCurve(o.drive); ws.oversample = '2x';
        f.connect(ws); node = ws;
      }
      const g = c.createGain();
      const peak = Math.max(0.0004, o.gain || 0.3), att = Math.max(0.0008, o.attack || 0.003);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + att);
      if (o.hold) {
        const ht = Math.max(att + 0.004, dur * (o.holdT || 0.3));
        g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak * o.hold), t + ht);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      } else {
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }
      node.connect(g);
      this._route(node, o, g);
      const off = Math.random() * 0.45;
      src.start(t, off); src.stop(t + dur + 0.05);
    },

    _tone(o) {
      const c = this.ctx, t = c.currentTime + (o.delay || 0);
      const dur = Math.max(0.012, o.dur || 0.1);
      const osc = c.createOscillator(); osc.type = o.type || 'sine';
      const f0 = Math.max(16, o.freq || 440);
      osc.frequency.setValueAtTime(f0, t);
      if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(16, o.freqEnd), t + (o.freqTime || dur));
      if (o.detune) osc.detune.value = o.detune;
      let node = osc;
      if (o.bp) {
        const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(o.bp, t);
        if (o.bpEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.bpEnd), t + dur);
        f.Q.value = o.Q || 2.5; osc.connect(f); node = f;
      } else if (o.lp) {
        const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t);
        if (o.lpEnd) f.frequency.exponentialRampToValueAtTime(Math.max(40, o.lpEnd), t + dur);
        osc.connect(f); node = f;
      }
      if (o.drive) {
        const ws = c.createWaveShaper(); ws.curve = makeCurve(o.drive); ws.oversample = '2x';
        node.connect(ws); node = ws;
      }
      const g = c.createGain();
      const peak = Math.max(0.0004, o.gain || 0.2), att = Math.max(0.0008, o.attack || 0.0025);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + att);
      if (o.hold) {
        const ht = Math.max(att + 0.004, dur * (o.holdT || 0.3));
        g.gain.exponentialRampToValueAtTime(Math.max(0.0003, peak * o.hold), t + ht);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      } else {
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      }
      node.connect(g);
      this._route(node, o, g);
      osc.start(t); osc.stop(t + dur + 0.05);
    },

    _click(delay, gain, freq, pan) {
      // tiny metallic mechanical click (bolt / latch / pin)
      this._noise({ type: 'bandpass', freq: freq || 3900, Q: 5.5, gain: (gain || 0.3), dur: 0.02, delay: delay || 0, attack: 0.001, pan: pan });
      this._tone({ type: 'square', freq: (freq || 3900) * 0.3, freqEnd: (freq || 3900) * 0.16, gain: gain || 0.2, dur: 0.028, delay: (delay || 0) + 0.002, lp: 2400, pan: pan });
    },

    // ================= SOUND TABLE =================
    _playGun(name, N, T) {
      const G = (o) => this._noise(o), O = (o) => this._tone(o);
      switch (name) {
        case 'carbine': // VANDAL-X — punchy assault rifle
          G({ type: 'highpass', freq: 3600, gain: 1.0, dur: 0.05, attack: 0.001, drive: 2.4, send: 0.25 });
          G({ type: 'bandpass', freq: 1600, freqEnd: 380, Q: 0.55, gain: 1.0, dur: 0.14, attack: 0.0012, drive: 1.7, send: 0.5 });
          G({ type: 'lowpass', freq: 950, freqEnd: 150, gain: 0.6, dur: 0.3, delay: 0.004, attack: 0.002, send: 0.9 });
          O({ type: 'sine', freq: 195, freqEnd: 44, gain: 1.25, dur: 0.17, attack: 0.002 });
          O({ type: 'triangle', freq: 96, freqEnd: 40, gain: 0.6, dur: 0.14 });
          this._click(0.036, 0.34, 4300);
          G({ type: 'lowpass', freq: 720, freqEnd: 140, gain: 0.22, dur: 0.46, delay: 0.03, send: 0.85 });
          break;

        case 'phantom': // PHANTOM-S — suppressed carbine: airy pfft + tight thump + action clack
          G({ type: 'bandpass', freq: 2500, freqEnd: 1500, Q: 0.5, gain: 0.8, dur: 0.075, attack: 0.002, drive: 1.2, send: 0.2 });
          G({ type: 'highpass', freq: 5200, gain: 0.24, dur: 0.05, attack: 0.002, send: 0.25 });
          O({ type: 'sine', freq: 175, freqEnd: 56, gain: 0.8, dur: 0.1, attack: 0.002 });
          O({ type: 'triangle', freq: 84, freqEnd: 44, gain: 0.34, dur: 0.085 });
          this._click(0.05, 0.3, 3100);
          G({ type: 'lowpass', freq: 1200, freqEnd: 190, gain: 0.13, dur: 0.24, delay: 0.02, send: 0.6 });
          break;

        case 'shotgun': // BREACHER — twin steel boom
          G({ type: 'highpass', freq: 2600, gain: 0.85, dur: 0.055, attack: 0.001, drive: 2.6 });
          G({ type: 'lowpass', freq: 2500, freqEnd: 150, gain: 1.4, dur: 0.36, attack: 0.002, drive: 2.0, send: 0.85 });
          G({ type: 'bandpass', freq: 1100, freqEnd: 280, Q: 0.5, gain: 0.85, dur: 0.22, attack: 0.0015, send: 0.55 });
          O({ type: 'sine', freq: 122, freqEnd: 30, gain: 1.6, dur: 0.38, attack: 0.003 });
          O({ type: 'square', freq: 66, freqEnd: 28, gain: 0.5, dur: 0.24, lp: 280 });
          this._click(0.05, 0.3, 1900);
          G({ type: 'lowpass', freq: 520, freqEnd: 105, gain: 0.34, dur: 0.85, delay: 0.04, send: 1.0 });
          break;

        case 'sniper': // LONGSIGHT — enormous crack + long echo tail
          G({ type: 'highpass', freq: 2300, gain: 1.3, dur: 0.06, attack: 0.001, drive: 2.8, send: 0.3 });
          G({ type: 'highpass', freq: 5600, gain: 0.5, dur: 0.03, delay: 0.004, drive: 2.0 });
          G({ type: 'bandpass', freq: 900, freqEnd: 170, Q: 0.5, gain: 1.05, dur: 0.26, attack: 0.0015, drive: 1.8, send: 0.75 });
          O({ type: 'sine', freq: 255, freqEnd: 36, gain: 1.3, dur: 0.32, attack: 0.002 });
          O({ type: 'triangle', freq: 62, freqEnd: 33, gain: 0.62, dur: 0.22 });
          this._click(0.06, 0.28, 3600);
          G({ type: 'lowpass', freq: 900, freqEnd: 170, gain: 0.32, dur: 0.5, delay: 0.09, send: 1.0 });
          G({ type: 'lowpass', freq: 500, freqEnd: 120, gain: 0.22, dur: 0.72, delay: 0.22, send: 1.0 });
          G({ type: 'lowpass', freq: 320, freqEnd: 90, gain: 0.15, dur: 1.0, delay: 0.04, send: 1.2 });
          break;

        case 'pistol': // SIDEARM — snappy handgun
          G({ type: 'highpass', freq: 3000, gain: 0.75, dur: 0.038, attack: 0.001, drive: 2.1, send: 0.2 });
          G({ type: 'bandpass', freq: 1700, freqEnd: 480, Q: 0.65, gain: 0.8, dur: 0.1, attack: 0.0014, drive: 1.6, send: 0.4 });
          O({ type: 'sine', freq: 245, freqEnd: 78, gain: 0.9, dur: 0.1, attack: 0.002 });
          O({ type: 'triangle', freq: 112, freqEnd: 58, gain: 0.32, dur: 0.085 });
          this._click(0.03, 0.3, 4500);
          G({ type: 'lowpass', freq: 800, freqEnd: 170, gain: 0.16, dur: 0.26, delay: 0.02, send: 0.6 });
          break;
      }
    },

    _playMech(name, arg) {
      const G = (o) => this._noise(o), O = (o) => this._tone(o);
      switch (name) {
        // ---- reload stages ----
        case 'magOut': // release latch + mag slide out + low knock
        case 'reloadOut':
          G({ type: 'bandpass', freq: 1500, freqEnd: 650, Q: 1.2, gain: 0.42, dur: 0.095, drive: 1.3 });
          this._click(0.008, 0.34, 4100);
          O({ type: 'square', freq: 430, freqEnd: 200, gain: 0.13, dur: 0.06, lp: 1300, delay: 0.03 });
          O({ type: 'sine', freq: 185, freqEnd: 88, gain: 0.38, dur: 0.055, delay: 0.055 });
          break;

        case 'magIn': // slide in + seat clunk + latch click
        case 'reloadIn':
          G({ type: 'bandpass', freq: 850, freqEnd: 1900, Q: 1.1, gain: 0.4, dur: 0.075, drive: 1.2 });
          O({ type: 'sine', freq: 165, freqEnd: 68, gain: 0.62, dur: 0.075, delay: 0.06, attack: 0.002 });
          G({ type: 'bandpass', freq: 1450, Q: 1.6, gain: 0.38, dur: 0.032, delay: 0.064 });
          this._click(0.1, 0.36, 4400);
          break;

        case 'boltRack': // pull + release clack-clack + low lock
          G({ type: 'bandpass', freq: 2400, freqEnd: 1400, Q: 1.5, gain: 0.42, dur: 0.09, drive: 1.3 });
          O({ type: 'square', freq: 720, freqEnd: 400, gain: 0.1, dur: 0.07, lp: 1800 });
          G({ type: 'bandpass', freq: 3400, Q: 4, gain: 0.5, dur: 0.026, delay: 0.13, drive: 1.5 });
          O({ type: 'square', freq: 960, freqEnd: 480, gain: 0.16, dur: 0.03, delay: 0.13, lp: 2500 });
          G({ type: 'bandpass', freq: 2600, Q: 5, gain: 0.44, dur: 0.026, delay: 0.19, drive: 1.5 });
          O({ type: 'square', freq: 700, freqEnd: 360, gain: 0.12, dur: 0.035, delay: 0.19, lp: 2000 });
          O({ type: 'sine', freq: 190, freqEnd: 78, gain: 0.4, dur: 0.065, delay: 0.13 });
          break;

        case 'pump': // shotgun pump: back chk + forward chk-lock
          G({ type: 'bandpass', freq: 1500, freqEnd: 850, Q: 1.5, gain: 0.52, dur: 0.075, drive: 1.4 });
          O({ type: 'square', freq: 520, freqEnd: 290, gain: 0.12, dur: 0.06, lp: 1400 });
          O({ type: 'sine', freq: 150, freqEnd: 75, gain: 0.4, dur: 0.06, delay: 0.16 });
          G({ type: 'bandpass', freq: 2300, Q: 3.2, gain: 0.58, dur: 0.032, delay: 0.16, drive: 1.5 });
          O({ type: 'square', freq: 640, freqEnd: 300, gain: 0.12, dur: 0.05, delay: 0.16, lp: 1500 });
          break;

        case 'swap': // weapon switch rustle + glove slap
          G({ type: 'bandpass', freq: 1800, Q: 0.8, gain: 0.24, dur: 0.095 });
          this._click(0.06, 0.22, 3300);
          O({ type: 'square', freq: 520, freqEnd: 760, gain: 0.06, dur: 0.06, lp: 1800, delay: 0.05 });
          break;

        case 'empty':
          G({ type: 'bandpass', freq: 3200, Q: 5, gain: 0.32, dur: 0.02, drive: 1.4 });
          O({ type: 'square', freq: 1100, freqEnd: 480, gain: 0.09, dur: 0.028, lp: 2600 });
          O({ type: 'sine', freq: 140, freqEnd: 88, gain: 0.14, dur: 0.04, delay: 0.008 });
          break;

        // ---- aiming ----
        case 'adsIn':
          G({ type: 'bandpass', freq: 950, freqEnd: 1500, Q: 0.7, gain: 0.13, dur: 0.07, attack: 0.01 });
          this._click(0.012, 0.12, 3600);
          O({ type: 'sine', freq: 540, gain: 0.04, dur: 0.055, attack: 0.006 });
          break;
        case 'adsOut':
          G({ type: 'bandpass', freq: 1400, freqEnd: 900, Q: 0.7, gain: 0.1, dur: 0.075, attack: 0.01 });
          this._click(0.006, 0.09, 3000);
          break;

        // ---- footsteps ----
        case 'step': {
          const r = 0.85 + Math.random() * 0.3;
          G({ type: 'lowpass', freq: 320 * r, freqEnd: 120, gain: 0.36 * r, dur: 0.085, rate: 0.75 + Math.random() * 0.35 });
          O({ type: 'sine', freq: 92 * r, freqEnd: 54, gain: 0.2, dur: 0.06 });
          G({ type: 'bandpass', freq: 1750, Q: 0.9, gain: 0.085, dur: 0.035, delay: 0.004 });
          break;
        }

        // ---- impacts ----
        case 'hit':
          O({ type: 'sine', freq: 860, freqEnd: 560, gain: 0.26, dur: 0.05 });
          G({ type: 'bandpass', freq: 2400, Q: 1.5, gain: 0.22, dur: 0.035, drive: 1.3 });
          O({ type: 'sine', freq: 200, freqEnd: 95, gain: 0.18, dur: 0.035 });
          break;
        case 'armorHit':
          O({ type: 'triangle', freq: 340, freqEnd: 205, gain: 0.36, dur: 0.115 });
          G({ type: 'bandpass', freq: 1700, Q: 3, gain: 0.32, dur: 0.05, drive: 1.4 });
          O({ type: 'sine', freq: 2250, gain: 0.09, dur: 0.09, send: 0.4 });
          O({ type: 'sine', freq: 125, freqEnd: 60, gain: 0.22, dur: 0.07 });
          break;
        case 'headshot': // metallic "TING!" + tactile thump
          O({ type: 'sine', freq: 1760, gain: 0.5, dur: 0.38, send: 0.55 });
          O({ type: 'sine', freq: 2637, gain: 0.36, dur: 0.48, delay: 0.006, send: 0.55 });
          O({ type: 'triangle', freq: 3520, gain: 0.2, dur: 0.22, delay: 0.004, send: 0.4 });
          O({ type: 'sine', freq: 5274, gain: 0.1, dur: 0.12, delay: 0.01, send: 0.4 });
          G({ type: 'highpass', freq: 5200, gain: 0.3, dur: 0.06, drive: 1.5 });
          O({ type: 'sine', freq: 165, freqEnd: 68, gain: 0.3, dur: 0.06 });
          break;
        case 'shieldHit':
          O({ type: 'triangle', freq: 3200, gain: 0.16, dur: 0.12, send: 0.4 });
          G({ type: 'highpass', freq: 5000, gain: 0.16, dur: 0.03 });
          break;
        case 'shieldBreak': // glassy shatter + downward sweep
          G({ type: 'highpass', freq: 4500, gain: 0.58, dur: 0.24, drive: 1.6, send: 0.75 });
          O({ type: 'sawtooth', freq: 1400, freqEnd: 210, gain: 0.24, dur: 0.3, lp: 3200, drive: 1.3 });
          O({ type: 'sine', freq: 135, freqEnd: 44, gain: 0.5, dur: 0.19 });
          for (let i = 0; i < 6; i++) {
            O({ type: 'triangle', freq: 2100 + Math.random() * 3200, gain: 0.14 + Math.random() * 0.08, dur: 0.14 + Math.random() * 0.24, delay: i * 0.022 + Math.random() * 0.015, send: 0.5 });
          }
          break;

        case 'kill':
          O({ type: 'triangle', freq: 780, gain: 0.3, dur: 0.1, send: 0.4 });
          O({ type: 'triangle', freq: 1170, gain: 0.3, dur: 0.2, delay: 0.07, send: 0.5 });
          O({ type: 'sine', freq: 2340, gain: 0.12, dur: 0.2, delay: 0.07, send: 0.4 });
          O({ type: 'sine', freq: 130, freqEnd: 65, gain: 0.25, dur: 0.08 });
          break;
        case 'multikill': {
          const n = Math.min(6, Math.max(2, arg || 2));
          const base = 587.33;
          for (let i = 0; i < n; i++) {
            const f = base * Math.pow(1.122, i * 2);
            const d = 0.08 + i * 0.065;
            O({ type: 'triangle', freq: f, gain: 0.26, dur: 0.22, delay: d, send: 0.5 });
            O({ type: 'sine', freq: f * 2, gain: 0.14, dur: 0.24, delay: d, send: 0.5 });
            O({ type: 'sawtooth', freq: f * 0.5, gain: 0.07, dur: 0.18, delay: d, lp: 1400 });
          }
          break;
        }

        // ---- voices ----
        case 'hurt': // player takes damage
          O({ type: 'sine', freq: 150, freqEnd: 46, gain: 0.9, dur: 0.22, attack: 0.003, drive: 1.4 });
          G({ type: 'lowpass', freq: 620, freqEnd: 160, gain: 0.52, dur: 0.18, drive: 1.5 });
          G({ type: 'bandpass', freq: 950, Q: 0.8, gain: 0.32, dur: 0.07, drive: 1.6 });
          O({ type: 'sine', freq: 72, freqEnd: 40, gain: 0.45, dur: 0.24, delay: 0.06 });
          break;

        case 'enemyHurt':
        case 'scream': {
          // short vocal-ish pain grunt: sawtooth through formant band + breath noise
          const v = 0.85 + Math.random() * 0.35, pan = (Math.random() * 2 - 1) * 0.4;
          O({ type: 'sawtooth', freq: 210 * v, freqEnd: 118 * v, gain: 0.3, dur: 0.17, bp: 780 * v, bpEnd: 520, Q: 3.5, drive: 1.8, pan: pan, send: 0.25 });
          O({ type: 'square', freq: 105 * v, freqEnd: 62 * v, gain: 0.14, dur: 0.15, bp: 1100, bpEnd: 700, Q: 4, pan: pan });
          G({ type: 'bandpass', freq: 1500 * v, freqEnd: 900, Q: 1.2, gain: 0.18, dur: 0.13, attack: 0.01, pan: pan });
          break;
        }
        case 'enemyHurtShort': {
          const v = 0.9 + Math.random() * 0.35, pan = (Math.random() * 2 - 1) * 0.45;
          O({ type: 'sawtooth', freq: 255 * v, freqEnd: 160 * v, gain: 0.24, dur: 0.09, bp: 950 * v, bpEnd: 640, Q: 3.5, drive: 1.8, pan: pan, send: 0.2 });
          G({ type: 'bandpass', freq: 1900, Q: 1.2, gain: 0.13, dur: 0.07, attack: 0.008, pan: pan });
          break;
        }

        // ---- wave / UI ----
        case 'waveStart':
          O({ type: 'sawtooth', freq: 196, freqEnd: 392, gain: 0.3, dur: 0.5, lp: 1200, drive: 1.4, send: 0.5 });
          O({ type: 'square', freq: 293.66, freqEnd: 587, gain: 0.17, dur: 0.5, lp: 1400, delay: 0.06, send: 0.4 });
          O({ type: 'triangle', freq: 784, gain: 0.26, dur: 0.52, delay: 0.2, send: 0.5 });
          O({ type: 'sawtooth', freq: 293.66, freqEnd: 440, gain: 0.2, dur: 0.55, lp: 1300, delay: 0.32, send: 0.5 });
          G({ type: 'bandpass', freq: 600, freqEnd: 2600, Q: 0.8, gain: 0.26, dur: 0.48, delay: 0.02 });
          O({ type: 'sine', freq: 92, freqEnd: 40, gain: 0.55, dur: 0.42 });
          break;
        case 'waveClear':
          O({ type: 'triangle', freq: 523.25, gain: 0.26, dur: 0.22, send: 0.5 });
          O({ type: 'triangle', freq: 659.25, gain: 0.26, dur: 0.22, delay: 0.11, send: 0.5 });
          O({ type: 'triangle', freq: 783.99, gain: 0.28, dur: 0.36, delay: 0.22, send: 0.55 });
          O({ type: 'triangle', freq: 1046.5, gain: 0.22, dur: 0.5, delay: 0.34, send: 0.6 });
          O({ type: 'sine', freq: 2093, gain: 0.1, dur: 0.5, delay: 0.34, send: 0.6 });
          O({ type: 'sine', freq: 98, gain: 0.3, dur: 0.3 });
          break;

        case 'enemyShoot': {
          const k = Math.min(1.3, Math.max(0.3, arg || 1));
          G({ type: 'bandpass', freq: 900, Q: 0.7, gain: Math.min(0.5, 0.36 * k), dur: 0.11, drive: 1.5 });
          G({ type: 'highpass', freq: 2600, gain: Math.min(0.28, 0.17 * k), dur: 0.035, drive: 1.6 });
          O({ type: 'sine', freq: 168, freqEnd: 58, gain: Math.min(0.48, 0.36 * k), dur: 0.1 });
          break;
        }
        case 'enemyDeath':
          G({ type: 'lowpass', freq: 1500, freqEnd: 105, gain: 0.72, dur: 0.46, drive: 1.6, send: 0.5 });
          O({ type: 'square', freq: 260, freqEnd: 44, gain: 0.32, dur: 0.34, lp: 520, drive: 1.4 });
          G({ type: 'highpass', freq: 3000, gain: 0.2, dur: 0.08, delay: 0.03 });
          O({ type: 'sine', freq: 100, freqEnd: 34, gain: 0.52, dur: 0.32 });
          break;
        case 'spawn':
          G({ type: 'bandpass', freq: 280, freqEnd: 2400, Q: 1.2, gain: 0.3, dur: 0.5, send: 0.6 });
          O({ type: 'sine', freq: 170, freqEnd: 520, gain: 0.24, dur: 0.46, send: 0.5 });
          O({ type: 'triangle', freq: 85, freqEnd: 260, gain: 0.14, dur: 0.42 });
          break;
        case 'ui':
          O({ type: 'sine', freq: 660, freqEnd: 880, gain: 0.2, dur: 0.08 });
          this._click(0.004, 0.1, 4200);
          break;
        case 'uiBig':
          O({ type: 'triangle', freq: 440, freqEnd: 880, gain: 0.3, dur: 0.16, send: 0.3 });
          G({ type: 'bandpass', freq: 1800, Q: 1, gain: 0.16, dur: 0.12 });
          O({ type: 'sine', freq: 110, freqEnd: 55, gain: 0.34, dur: 0.14 });
          break;
        case 'uiBack':
          O({ type: 'sine', freq: 660, freqEnd: 420, gain: 0.16, dur: 0.07 });
          break;
        case 'buzzer': // empty / death
          O({ type: 'sawtooth', freq: 160, freqEnd: 68, gain: 0.34, dur: 0.52, lp: 700, drive: 1.6, send: 0.3 });
          O({ type: 'sawtooth', freq: 80, freqEnd: 40, gain: 0.2, dur: 0.5, lp: 400 });
          O({ type: 'sine', freq: 60, freqEnd: 32, gain: 0.3, dur: 0.3 });
          break;
      }
    },

    // ================= PUBLIC play() =================
    play(name, arg) {
      if (!this.ok) { if (!this._inited) this.init(); if (!this.ok) return false; }
      if (this.muted) return false;
      // if suspended: only try to play if we are inside a very recent user gesture (avoids burst on late unlock)
      if (this.ctx.state !== 'running') {
        if (performance.now() - this._unlockAt > 200) { this.resume(); return false; }
      }
      this._plays++; this._last = name;
      try {
        const guns = { carbine: 1, phantom: 1, shotgun: 1, sniper: 1, pistol: 1 };
        if (guns[name]) this._playGun(name);
        else this._playMech(name, arg);
        return true;
      } catch (e) {
        try { console.warn('SFX error', name, e); } catch (e2) { }
        return false;
      }
    },

    NAMES: ['carbine', 'phantom', 'shotgun', 'sniper', 'pistol', 'empty', 'reloadOut', 'reloadIn', 'magOut', 'magIn', 'boltRack', 'pump',
      'swap', 'adsIn', 'adsOut', 'step', 'headshot', 'hit', 'armorHit', 'shieldHit', 'shieldBreak', 'kill', 'multikill',
      'hurt', 'enemyHurt', 'scream', 'enemyHurtShort', 'waveStart', 'waveClear', 'enemyShoot', 'enemyDeath', 'spawn', 'ui', 'uiBig', 'uiBack', 'buzzer']
  };

  SL.Audio = A;

  // Arm gesture listeners immediately — the context itself is created lazily on the first gesture/init() call.
  try {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { if (!A._inited) A._bindGestures(); });
    else A._bindGestures();
  } catch (e) { }
})();
