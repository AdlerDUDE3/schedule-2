import type { Settings } from '../ui/settings';

export type SfxId = 'step_grass' | 'step_wood' | 'step_asphalt' | 'door' | 'buzz' | 'click' | 'crate' | 'pickup' | 'payphone_ring' | 'mission';
export type Ambience = 'day' | 'night' | 'interior' | 'none';

/** Everything is synthesized with Web Audio — no sound files. */
class SfxEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private sfxBus!: GainNode;
  private musicBus!: GainNode;
  private ambBus!: GainNode;
  private noise!: AudioBuffer;
  private amb: Ambience = 'none';
  private ambNodes: AudioNode[] = [];
  private ambTimer = 0;
  private radioNodes: { stop(): void } | null = null;
  private vols = { master: 0.8, music: 0.5, sfx: 0.8 };

  /** Creates the audio context (call from a user gesture; safe to call repeatedly). */
  init(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);
    this.ambBus = ctx.createGain();
    this.ambBus.connect(this.sfxBus);
    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.applyVolumes();
    const want = this.amb;
    this.amb = 'none';
    this.ambience(want);
  }

  setVolumes(s: Pick<Settings, 'master' | 'music' | 'sfx'>): void {
    this.vols = { master: s.master, music: s.music, sfx: s.sfx };
    this.applyVolumes();
  }

  private applyVolumes(): void {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(this.vols.master, t, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.vols.sfx, t, 0.05);
    this.musicBus.gain.setTargetAtTime(this.vols.music, t, 0.05);
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private noiseBurst(t: number, filter: BiquadFilterType, freq: number, q: number, peak: number, decay: number, out: AudioNode = this.sfxBus): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter();
    f.type = filter;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    this.env(g, t, peak, 0.004, decay);
    src.connect(f).connect(g).connect(out);
    src.start(t, Math.random() * 1.5);
    src.stop(t + decay + 0.05);
  }

  private tone(t: number, type: OscillatorType, freq: number, peak: number, attack: number, decay: number, out: AudioNode = this.sfxBus, endFreq?: number): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + attack + decay);
    const g = ctx.createGain();
    this.env(g, t, peak, attack, decay);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  play(id: SfxId): void {
    if (!this.ctx || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime + 0.005;
    switch (id) {
      case 'step_grass':
        this.noiseBurst(t, 'lowpass', 900 + Math.random() * 300, 0.7, 0.16, 0.09);
        break;
      case 'step_wood':
        this.noiseBurst(t, 'bandpass', 380 + Math.random() * 80, 2.5, 0.35, 0.07);
        this.tone(t, 'sine', 120, 0.12, 0.003, 0.06);
        break;
      case 'step_asphalt':
        this.noiseBurst(t, 'highpass', 1800 + Math.random() * 600, 0.8, 0.09, 0.05);
        this.noiseBurst(t, 'lowpass', 500, 0.7, 0.08, 0.05);
        break;
      case 'door':
        this.tone(t, 'sawtooth', 220, 0.03, 0.05, 0.35, this.sfxBus, 160);
        this.noiseBurst(t + 0.32, 'lowpass', 260, 1, 0.6, 0.18);
        this.tone(t + 0.32, 'sine', 70, 0.35, 0.005, 0.2);
        break;
      case 'buzz':
        for (const k of [0, 0.32]) {
          const o = this.ctx.createOscillator();
          o.type = 'square';
          o.frequency.value = 180;
          const f = this.ctx.createBiquadFilter();
          f.type = 'lowpass';
          f.frequency.value = 700;
          const g = this.ctx.createGain();
          g.gain.setValueAtTime(0.0001, t + k);
          g.gain.exponentialRampToValueAtTime(0.18, t + k + 0.015);
          g.gain.setValueAtTime(0.18, t + k + 0.2);
          g.gain.exponentialRampToValueAtTime(0.0001, t + k + 0.24);
          o.connect(f).connect(g).connect(this.sfxBus);
          o.start(t + k);
          o.stop(t + k + 0.26);
        }
        break;
      case 'click':
        this.tone(t, 'square', 1800, 0.06, 0.001, 0.025);
        break;
      case 'crate':
        this.noiseBurst(t, 'bandpass', 300, 3, 0.4, 0.12);
        this.tone(t, 'triangle', 160, 0.2, 0.003, 0.12, this.sfxBus, 110);
        this.noiseBurst(t + 0.09, 'bandpass', 700, 4, 0.15, 0.08);
        break;
      case 'pickup':
        this.tone(t, 'sine', 660, 0.16, 0.005, 0.09);
        this.tone(t + 0.07, 'sine', 990, 0.14, 0.005, 0.12);
        break;
      case 'payphone_ring': {
        // two classic double-rings: 440+480 Hz, warbled
        for (const k of [0, 0.5, 2.0, 2.5]) {
          for (const fq of [440, 480]) {
            const o = this.ctx.createOscillator();
            o.frequency.value = fq;
            const lfo = this.ctx.createOscillator();
            lfo.frequency.value = 20;
            const lg = this.ctx.createGain();
            lg.gain.value = 0.05;
            const g = this.ctx.createGain();
            g.gain.value = 0;
            lfo.connect(lg).connect(g.gain);
            g.gain.setValueAtTime(0.06, t + k);
            g.gain.setValueAtTime(0, t + k + 0.4);
            o.connect(g).connect(this.sfxBus);
            o.start(t + k);
            lfo.start(t + k);
            o.stop(t + k + 0.42);
            lfo.stop(t + k + 0.42);
          }
        }
        break;
      }
      case 'mission':
        [523, 659, 784, 1047].forEach((f, i) => this.tone(t + i * 0.09, 'triangle', f, 0.18, 0.01, 0.35));
        this.tone(t + 0.36, 'sine', 1568, 0.08, 0.01, 0.6);
        break;
    }
  }

  /** Background bed: wind + birds by day, crickets at night, a quiet room tone inside. */
  ambience(kind: Ambience): void {
    if (kind === this.amb) return;
    this.amb = kind;
    if (!this.ctx) return;
    for (const n of this.ambNodes) {
      try {
        (n as AudioScheduledSourceNode).stop?.();
      } catch {
        /* already stopped */
      }
      n.disconnect();
    }
    this.ambNodes = [];
    clearInterval(this.ambTimer);
    if (kind === 'none') return;
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = kind === 'interior' ? 180 : 420;
    const g = ctx.createGain();
    g.gain.value = kind === 'interior' ? 0.05 : 0.07;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = kind === 'interior' ? 20 : 160;
    lfo.connect(lg).connect(f.frequency);
    src.connect(f).connect(g).connect(this.ambBus);
    src.start();
    lfo.start();
    this.ambNodes.push(src, lfo, f, g, lg);
    if (kind === 'interior') return;
    this.ambTimer = window.setInterval(() => {
      if (!this.ctx || this.ctx.state !== 'running') return;
      const t = this.ctx.currentTime + 0.05;
      if (kind === 'day' && Math.random() < 0.45) {
        // a short birdsong: 2–5 chirps sliding down
        const n = 2 + Math.floor(Math.random() * 4);
        const base = 2400 + Math.random() * 1600;
        for (let i = 0; i < n; i++) this.tone(t + i * 0.11, 'sine', base * (1 + Math.random() * 0.15), 0.025, 0.01, 0.07, this.ambBus, base * 0.7);
      } else if (kind === 'night') {
        // crickets: a pulsed high tone
        const fq = 4300 + Math.random() * 400;
        for (let i = 0; i < 3; i++) this.tone(t + i * 0.055, 'sine', fq, 0.012, 0.004, 0.03, this.ambBus);
      }
    }, kind === 'night' ? 420 : 900);
  }

  /** The RV radio / intro score: a lo-fi four-chord loop. */
  radio(on: boolean): void {
    if (!on) {
      this.radioNodes?.stop();
      this.radioNodes = null;
      return;
    }
    if (this.radioNodes || !this.ctx) return;
    const ctx = this.ctx;
    const out = ctx.createBiquadFilter();
    out.type = 'lowpass';
    out.frequency.value = 1600;
    const g = ctx.createGain();
    g.gain.value = 0.5;
    out.connect(g).connect(this.musicBus);
    // vinyl-ish hiss
    const hiss = ctx.createBufferSource();
    hiss.buffer = this.noise;
    hiss.loop = true;
    const hf = ctx.createBiquadFilter();
    hf.type = 'highpass';
    hf.frequency.value = 3000;
    const hg = ctx.createGain();
    hg.gain.value = 0.012;
    hiss.connect(hf).connect(hg).connect(g);
    hiss.start();
    // Am – F – C – G, 2.4 s per chord
    const chords = [
      [220, 261.6, 329.6],
      [174.6, 220, 261.6],
      [130.8, 196, 261.6],
      [196, 246.9, 293.7],
    ];
    const bar = 2.4;
    let next = ctx.currentTime + 0.1;
    let i = 0;
    const schedule = (): void => {
      while (next < ctx.currentTime + 1.5) {
        const ch = chords[i % chords.length]!;
        for (const f of ch) {
          const o = ctx.createOscillator();
          o.type = 'triangle';
          o.frequency.value = f;
          o.detune.value = (Math.random() - 0.5) * 12;
          const eg = ctx.createGain();
          eg.gain.setValueAtTime(0.0001, next);
          eg.gain.exponentialRampToValueAtTime(0.05, next + 0.25);
          eg.gain.exponentialRampToValueAtTime(0.0001, next + bar);
          o.connect(eg).connect(out);
          o.start(next);
          o.stop(next + bar + 0.05);
        }
        // bass on beats 1 and 3, a soft hat on the off-beats
        for (const k of [0, bar / 2]) this.tone(next + k, 'sine', ch[0]! / 2, 0.16, 0.01, 0.5, out);
        for (let b = 0; b < 4; b++) this.noiseBurst(next + b * (bar / 4) + bar / 8, 'highpass', 7000, 1, 0.02, 0.03, out);
        next += bar;
        i++;
      }
    };
    schedule();
    const timer = window.setInterval(schedule, 500);
    this.radioNodes = {
      stop: () => {
        clearInterval(timer);
        g.gain.setTargetAtTime(0, ctx.currentTime, 0.2);
        setTimeout(() => {
          hiss.stop();
          g.disconnect();
        }, 800);
      },
    };
  }
}

export const Sfx = new SfxEngine();
