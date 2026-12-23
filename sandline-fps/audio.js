/* SANDLINE — WebAudio synthesized sound effects (no files) */
(function () {
  const SL = (window.SL = window.SL || {});
  const MASTER = 0.55;

  const A = {
    ctx: null, master: null, noiseBuf: null, muted: false, ok: false,

    init() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = this.muted ? 0 : MASTER;
        const comp = this.ctx.createDynamicsCompressor();
        comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.12;
        this.master.connect(comp); comp.connect(this.ctx.destination);
        const len = this.ctx.sampleRate * 1.2;
        const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
        this.ok = true;
      } catch (e) { this.ok = false; }
      return this.ok;
    },
    resume() { if (this.ok && this.ctx.state === 'suspended') { try { this.ctx.resume(); } catch (e) { } } },
    setMuted(m) {
      this.muted = !!m;
      if (this.ok) this.master.gain.setTargetAtTime(this.muted ? 0 : MASTER, this.ctx.currentTime, 0.02);
    },

    _noise(o) {
      const c = this.ctx, t = c.currentTime + (o.delay || 0);
      const src = c.createBufferSource(); src.buffer = this.noiseBuf;
      src.playbackRate.value = o.rate || 1;
      const f = c.createBiquadFilter(); f.type = o.type || 'lowpass';
      f.frequency.setValueAtTime(o.freq || 1000, t);
      if (o.freqEnd) f.frequency.exponentialRampToValueAtTime(Math.max(30, o.freqEnd), t + o.dur);
      f.Q.value = o.Q || 0.8;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain || 0.3), t + (o.attack || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      src.connect(f); f.connect(g); g.connect(this.master);
      src.start(t, Math.random() * 0.4); src.stop(t + o.dur + 0.03);
    },
    _tone(o) {
      const c = this.ctx, t = c.currentTime + (o.delay || 0);
      const osc = c.createOscillator(); osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(o.freq, t);
      if (o.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(20, o.freqEnd), t + o.dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.gain || 0.2), t + (o.attack || 0.003));
      g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
      let node = osc;
      if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; osc.connect(f); node = f; }
      node.connect(g); g.connect(this.master);
      osc.start(t); osc.stop(t + o.dur + 0.03);
    },

    play(name, arg) {
      if (!this.ok || this.muted) return;
      if (this.ctx.state === 'suspended') this.resume();
      const N = (o) => this._noise(o), T = (o) => this._tone(o);
      switch (name) {
        case 'carbine':
          N({ type: 'highpass', freq: 700, gain: 0.5, dur: 0.12 });
          N({ type: 'bandpass', freq: 1900, Q: 0.7, gain: 0.34, dur: 0.07 });
          T({ type: 'sine', freq: 190, freqEnd: 52, gain: 0.75, dur: 0.15 });
          T({ type: 'triangle', freq: 95, freqEnd: 45, gain: 0.35, dur: 0.11 });
          break;
        case 'phantom': // suppressed: airy pfft + soft thump
          N({ type: 'bandpass', freq: 2300, Q: 0.6, gain: 0.3, dur: 0.085 });
          N({ type: 'highpass', freq: 4200, gain: 0.12, dur: 0.05 });
          T({ type: 'sine', freq: 150, freqEnd: 62, gain: 0.32, dur: 0.085 });
          break;
        case 'shotgun':
          N({ type: 'lowpass', freq: 1400, freqEnd: 180, gain: 0.95, dur: 0.36 });
          N({ type: 'bandpass', freq: 2600, Q: 0.6, gain: 0.3, dur: 0.09 });
          T({ type: 'sine', freq: 105, freqEnd: 34, gain: 1.0, dur: 0.32 });
          T({ type: 'square', freq: 70, freqEnd: 38, gain: 0.22, dur: 0.18, lp: 300 });
          break;
        case 'sniper':
          N({ type: 'highpass', freq: 1600, gain: 0.95, dur: 0.16 });
          N({ type: 'bandpass', freq: 3400, Q: 0.5, gain: 0.4, dur: 0.07 });
          T({ type: 'sine', freq: 260, freqEnd: 48, gain: 0.75, dur: 0.26 });
          N({ type: 'lowpass', freq: 700, freqEnd: 120, gain: 0.42, dur: 0.6, delay: 0.02 });
          N({ type: 'lowpass', freq: 380, gain: 0.13, dur: 0.42, delay: 0.17 });
          break;
        case 'pistol':
          N({ type: 'bandpass', freq: 1300, Q: 0.6, gain: 0.48, dur: 0.1 });
          N({ type: 'highpass', freq: 3200, gain: 0.25, dur: 0.05 });
          T({ type: 'sine', freq: 230, freqEnd: 80, gain: 0.5, dur: 0.1 });
          break;
        case 'empty':
          N({ type: 'highpass', freq: 2600, gain: 0.14, dur: 0.03 });
          T({ type: 'square', freq: 900, freqEnd: 400, gain: 0.05, dur: 0.03, lp: 2000 });
          break;
        case 'reloadOut':
          N({ type: 'bandpass', freq: 1600, Q: 1.2, gain: 0.22, dur: 0.06 });
          T({ type: 'square', freq: 420, freqEnd: 210, gain: 0.07, dur: 0.08, lp: 1200, delay: 0.02 });
          N({ type: 'bandpass', freq: 900, Q: 1.2, gain: 0.14, dur: 0.09, delay: 0.12 });
          break;
        case 'reloadIn':
          N({ type: 'bandpass', freq: 1300, Q: 1.3, gain: 0.26, dur: 0.06 });
          T({ type: 'square', freq: 300, freqEnd: 520, gain: 0.08, dur: 0.07, lp: 1400, delay: 0.03 });
          N({ type: 'highpass', freq: 2400, gain: 0.24, dur: 0.05, delay: 0.14 });
          N({ type: 'highpass', freq: 1800, gain: 0.2, dur: 0.05, delay: 0.21 });
          break;
        case 'pump':
          N({ type: 'bandpass', freq: 1300, Q: 1.4, gain: 0.34, dur: 0.07 });
          N({ type: 'bandpass', freq: 900, Q: 1.4, gain: 0.38, dur: 0.08, delay: 0.17 });
          break;
        case 'swap':
          N({ type: 'bandpass', freq: 2100, Q: 1, gain: 0.14, dur: 0.05 });
          T({ type: 'square', freq: 500, freqEnd: 760, gain: 0.05, dur: 0.06, lp: 1800, delay: 0.04 });
          break;
        case 'step':
          N({ type: 'lowpass', freq: 420, gain: 0.13, dur: 0.075, rate: 0.8 + Math.random() * 0.4 });
          N({ type: 'bandpass', freq: 1500, Q: 1, gain: 0.03, dur: 0.03 });
          break;
        case 'headshot': // metallic "띵!"
          T({ type: 'sine', freq: 1760, gain: 0.34, dur: 0.42 });
          T({ type: 'sine', freq: 2637, gain: 0.26, dur: 0.5, delay: 0.008 });
          T({ type: 'triangle', freq: 3520, gain: 0.14, dur: 0.24, delay: 0.004 });
          N({ type: 'highpass', freq: 5200, gain: 0.18, dur: 0.07 });
          break;
        case 'hit':
          T({ type: 'sine', freq: 820, freqEnd: 560, gain: 0.13, dur: 0.045 });
          N({ type: 'bandpass', freq: 2200, Q: 1.5, gain: 0.12, dur: 0.035 });
          break;
        case 'armorHit': // heavy armor clank
          T({ type: 'triangle', freq: 340, freqEnd: 220, gain: 0.22, dur: 0.12 });
          N({ type: 'bandpass', freq: 1500, Q: 2, gain: 0.18, dur: 0.06 });
          break;
        case 'kill':
          T({ type: 'triangle', freq: 780, gain: 0.22, dur: 0.1 });
          T({ type: 'triangle', freq: 1170, gain: 0.22, dur: 0.18, delay: 0.075 });
          break;
        case 'multikill': {
          const n = Math.min(5, arg || 2);
          const base = 587;
          for (let i = 0; i < n; i++) {
            const f = base * Math.pow(1.122, i * 2);
            T({ type: 'triangle', freq: f, gain: 0.2, dur: 0.2, delay: 0.09 + i * 0.07 });
            T({ type: 'sine', freq: f * 2, gain: 0.1, dur: 0.22, delay: 0.09 + i * 0.07 });
          }
          break;
        }
        case 'hurt':
          T({ type: 'sine', freq: 140, freqEnd: 52, gain: 0.55, dur: 0.2 });
          N({ type: 'lowpass', freq: 520, gain: 0.36, dur: 0.16 });
          break;
        case 'waveStart':
          T({ type: 'sawtooth', freq: 196, freqEnd: 392, gain: 0.16, dur: 0.5, lp: 1200 });
          T({ type: 'square', freq: 293.7, freqEnd: 587, gain: 0.1, dur: 0.5, lp: 1400, delay: 0.06 });
          T({ type: 'triangle', freq: 784, gain: 0.16, dur: 0.5, delay: 0.2 });
          N({ type: 'bandpass', freq: 600, freqEnd: 2400, Q: 0.8, gain: 0.16, dur: 0.45 });
          break;
        case 'waveClear':
          T({ type: 'triangle', freq: 523, gain: 0.2, dur: 0.22 });
          T({ type: 'triangle', freq: 659, gain: 0.2, dur: 0.22, delay: 0.12 });
          T({ type: 'triangle', freq: 784, gain: 0.22, dur: 0.34, delay: 0.24 });
          break;
        case 'enemyShoot':
          N({ type: 'bandpass', freq: 900, Q: 0.7, gain: Math.min(0.3, 0.24 * (arg || 1)), dur: 0.11 });
          T({ type: 'sine', freq: 160, freqEnd: 60, gain: Math.min(0.3, 0.24 * (arg || 1)), dur: 0.1 });
          break;
        case 'enemyDeath':
          N({ type: 'lowpass', freq: 1200, freqEnd: 120, gain: 0.48, dur: 0.42 });
          T({ type: 'square', freq: 260, freqEnd: 48, gain: 0.2, dur: 0.32, lp: 500 });
          N({ type: 'highpass', freq: 3000, gain: 0.12, dur: 0.08, delay: 0.03 });
          break;
        case 'spawn':
          N({ type: 'bandpass', freq: 300, freqEnd: 2200, Q: 1.2, gain: 0.2, dur: 0.5 });
          T({ type: 'sine', freq: 180, freqEnd: 520, gain: 0.16, dur: 0.46 });
          break;
        case 'ui':
          T({ type: 'sine', freq: 660, freqEnd: 880, gain: 0.12, dur: 0.08 });
          break;
        case 'uiBig':
          T({ type: 'triangle', freq: 440, freqEnd: 880, gain: 0.18, dur: 0.16 });
          N({ type: 'bandpass', freq: 1800, Q: 1, gain: 0.1, dur: 0.12 });
          break;
        case 'buzzer': // empty / death
          T({ type: 'sawtooth', freq: 160, freqEnd: 70, gain: 0.22, dur: 0.5, lp: 700 });
          break;
      }
    }
  };

  SL.Audio = A;
})();
