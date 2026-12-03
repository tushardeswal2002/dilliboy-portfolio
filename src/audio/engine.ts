// Web Audio core: two decks (main + preview) feeding one analyser.
// Kicks come from onsets precomputed offline (scripts/build-assets.mjs) and are fired
// against the audio clock, so every kick lands — the FFT only supplies smooth band levels.

export type TrackInfo = {
  kind: 'beat' | 'genre'; id: string; title: string; bpm?: number; key?: string; hue: number;
  peaks: number[]; kicks: number[]; duration: number;
};
type Listener = () => void;
import { BufferPlayer, useBuffers } from './bufferPlayer';

/** The slice of HTMLAudioElement the decks use; BufferPlayer implements the same surface. */
interface Media {
  src: string; preload: string; loop: boolean; currentTime: number; playbackRate: number;
  readonly duration: number; readonly paused: boolean;
  play(): Promise<void>; pause(): void; load(): void;
  addEventListener(type: string, fn: () => void): void; removeEventListener(type: string, fn: () => void): void;
}

class Deck {
  el: Media;
  gain!: GainNode;
  info: TrackInfo | null = null;
  kickIdx = 0;
  lastT = 0;
  /** bumps on every tape move so an older ramp stops touching the deck */
  tape = 0;
  stopping = false;
  constructor() {
    if (useBuffers) { this.el = new BufferPlayer(); return; }
    const a = new Audio();
    a.preload = 'none';
    a.crossOrigin = 'anonymous';
    // tape start / stop: speed changes must bend the pitch like a real deck
    const e = a as HTMLAudioElement & { webkitPreservesPitch?: boolean; mozPreservesPitch?: boolean };
    e.preservesPitch = false;
    e.webkitPreservesPitch = false;
    e.mozPreservesPitch = false;
    this.el = a;
  }
  connect(ctx: AudioContext, dest: AudioNode) {
    this.gain = ctx.createGain();
    this.gain.connect(dest);
    if (this.el instanceof BufferPlayer) this.el.attach(ctx, this.gain);
    else ctx.createMediaElementSource(this.el as HTMLAudioElement).connect(this.gain);
  }
  load(src: string) {
    const abs = new URL(src, location.href).href;
    if (this.el.src !== abs) this.el.src = src;
  }
}

const lowerBound = (a: number[], t: number) => { let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < t) lo = m + 1; else hi = m; } return lo; };

export class AudioEngine {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private analyser!: AnalyserNode;
  private freq!: Uint8Array<ArrayBuffer>;
  wave!: Uint8Array<ArrayBuffer>;
  private main = new Deck();
  private prev = new Deck();
  private listeners = new Set<Listener>();
  private kickListeners = new Set<(strength: number) => void>();
  private endListeners = new Set<(info: TrackInfo) => void>();
  private sim = 0;

  current: TrackInfo | null = null;
  previewing: TrackInfo | null = null;
  muted = false;
  levels = { bass: 0, mid: 0, high: 0, kick: 0, energy: 0 };

  get playing() { return !!this.current && !this.main.el.paused && !this.main.stopping; }
  checking = false;
  get progress() { const d = this.main.el.duration; return d ? this.main.el.currentTime / d : 0; }
  get time() { return this.main.el.currentTime; }

  on(fn: Listener) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  onKick(fn: (strength: number) => void) { this.kickListeners.add(fn); return () => this.kickListeners.delete(fn); }
  onEnded(fn: (info: TrackInfo) => void) { this.endListeners.add(fn); }
  private emit() { this.listeners.forEach((f) => f()); }

  /** Safe before any gesture: starts buffering a file so the first play is instant. */
  preload(src: string) { this.main.el.preload = 'auto'; this.main.load(src); this.main.el.load(); }

  /** Must run inside a user gesture. */
  init() {
    if (this.ctx) { this.ctx.resume(); return; }
    // iOS: play through the ringer's silent switch, like a music app (Web Audio is "ambient" by default)
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) try { nav.audioSession.type = 'playback'; } catch { /* older Safari */ }
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume * this.volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.analyser.smoothingTimeConstant = 0.6;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount);
    this.wave = new Uint8Array(this.analyser.fftSize);
    this.master.connect(this.analyser).connect(ctx.destination);
    this.main.connect(ctx, this.master);
    this.prev.connect(ctx, this.master);
    this.loadSamples();
    // iOS only lets audio start from certain gestures, and suspends/interrupts the context on calls,
    // notifications or app switches: wake it on any later tap.
    const wake = () => { if (ctx.state !== 'running') ctx.resume().catch(() => {}); };
    for (const ev of ['touchstart', 'touchend', 'pointerup', 'click', 'keydown'] as const) addEventListener(ev, wake, { capture: true, passive: true });
    this.main.el.addEventListener('ended', () => {
      const info = this.current;
      this.current = null;
      this.emit();
      if (info) this.endListeners.forEach((f) => f(info));
    });
    for (const ev of ['play', 'pause'] as const) this.main.el.addEventListener(ev, () => this.emit());
  }

  async play(info: TrackInfo, src: string, opts: { at?: number; loop?: boolean } = {}) {
    this.init();
    this.endPreview(true);
    this.stopCheck(true);
    const el = this.main.el;
    if (this.current?.id !== info.id) {
      this.main.load(src);
      el.loop = !!opts.loop;
      el.currentTime = opts.at ?? 0;
    }
    this.current = info;
    this.main.info = info;
    this.main.kickIdx = lowerBound(info.kicks, el.currentTime);
    this.tapeStart(this.main);
  }

  // ---------- tape start / tape stop ----------
  // The deck's real playback speed ramps (pitch follows), like a hand on a turntable platter.
  private ramp(d: Deck, from: number, to: number, dur: number, curve: (p: number) => number, done?: () => void) {
    const id = ++d.tape;
    const t0 = performance.now();
    const step = () => {
      if (d.tape !== id) return;
      const p = Math.min(1, (performance.now() - t0) / (dur * 1000));
      d.el.playbackRate = Math.max(0.0625, from + (to - from) * curve(p));
      if (p < 1) setTimeout(step, 12); else done?.();
    };
    step();
  }
  private tapeStart(d: Deck, dur = 0.55) {
    const g = d.gain.gain, t = this.ctx!.currentTime;
    d.stopping = false;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(1, t + dur * 0.5);
    d.el.playbackRate = 0.0625;
    this.emit();
    d.el.play().catch(() => { /* interrupted by a newer play() */ });
    this.ramp(d, 0.0625, 1, dur, (p) => 1 - (1 - p) ** 3);
  }
  private tapeStop(d: Deck, dur = 0.75, done?: () => void) {
    if (d.el.paused || !this.ctx) { d.tape++; d.stopping = false; done?.(); return; }
    d.stopping = true;
    this.emit();
    const g = d.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.setTargetAtTime(0, t + dur * 0.55, dur * 0.18);
    this.ramp(d, d.el.playbackRate, 0.0625, dur, (p) => p * p, () => {
      d.el.pause();
      d.el.playbackRate = 1;
      d.stopping = false;
      this.emit();
      done?.();
    });
  }

  /** Gate: play the rev audibly from `at`. iOS needs play() inside the gesture, so it starts here. */
  arm(info: TrackInfo, src: string, at: number) {
    this.init();
    this.stopCheck(true);
    const el = this.main.el;
    this.main.tape++;
    el.playbackRate = 1;
    this.main.load(src);
    el.loop = false;
    el.currentTime = at;
    this.main.info = info;
    this.main.kickIdx = lowerBound(info.kicks, at);
    const g = this.main.gain.gain, t = this.ctx!.currentTime;
    g.cancelScheduledValues(t);
    g.setValueAtTime(0, t);
    g.linearRampToValueAtTime(1, t + 0.05);
    el.play().catch(() => {});
  }
  /** Move the main deck to a time (seconds), keeping kicks in step. */
  jumpTo(t: number) {
    this.main.el.currentTime = t;
    if (this.main.info) this.main.kickIdx = lowerBound(this.main.info.kicks, t);
  }
  /** Gate released early: fade the rev out and rewind. */
  disarm(at: number) {
    if (this.current || !this.ctx) return;
    const g = this.main.gain.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0, t, 0.04);
    const el = this.main.el;
    setTimeout(() => { if (!this.current) { el.pause(); el.currentTime = at; } }, 180);
  }
  /** Gate completed: the armed track simply keeps playing, now as the current track. */
  fire(info: TrackInfo) {
    const el = this.main.el;
    if (el.paused) el.play().catch(() => {});
    this.current = info;
    this.emit();
  }

  toggle() {
    if (!this.current) return;
    this.init();
    if (this.main.el.paused || this.main.stopping) this.tapeStart(this.main); else this.tapeStop(this.main);
  }
  /** Tape-stop the main deck; `done` runs once it has fully stopped. */
  pause(done?: () => void) { this.tapeStop(this.main, 0.75, done); }

  // ---------- gate sound check: loop a section on the second deck so volume can be set first ----------
  private checkLoop?: () => void;
  soundCheck(info: TrackInfo, src: string, from: number, to: number) {
    this.init();
    const d = this.prev, el = d.el;
    this.checking = true;
    this.previewing = info;
    d.info = info;
    d.load(src);
    el.loop = false;
    el.currentTime = from;
    d.kickIdx = lowerBound(info.kicks, from);
    if (this.checkLoop) el.removeEventListener('timeupdate', this.checkLoop);
    this.checkLoop = () => { if (el.currentTime >= to) { el.currentTime = from; d.kickIdx = lowerBound(info.kicks, from); } };
    el.addEventListener('timeupdate', this.checkLoop);
    this.tapeStart(d, 0.6);
  }
  stopCheck(fast = false) {
    if (!this.checking) return;
    this.checking = false;
    const d = this.prev;
    if (this.checkLoop) d.el.removeEventListener('timeupdate', this.checkLoop);
    const finish = () => { if (!this.checking) { this.previewing = null; d.info = null; this.emit(); } };
    if (fast && this.ctx) {
      d.tape++;
      d.gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.03);
      setTimeout(() => { d.el.pause(); d.el.playbackRate = 1; finish(); }, 150);
    } else this.tapeStop(d, 0.8, finish);
  }
  /** Site volume (0–1), also set by the gate's slider. */
  volume = 1;
  setVolume(v: number) {
    this.volume = v;
    if (this.ctx && !this.muted) this.master.gain.setTargetAtTime(v * v, this.ctx.currentTime, 0.03);
  }
  seek(f: number) {
    const d = this.main.el.duration;
    if (!d) return;
    this.main.el.currentTime = f * d;
    if (this.main.info) this.main.kickIdx = lowerBound(this.main.info.kicks, f * d);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume * this.volume, this.ctx.currentTime, 0.05);
    this.emit();
  }

  endPreview(immediate = false) {
    if (!this.ctx || !this.previewing) return;
    const t = this.ctx.currentTime;
    this.prev.gain.gain.setTargetAtTime(0, t, immediate ? 0.01 : 0.08);
    this.main.gain.gain.setTargetAtTime(1, t, 0.15);
    const el = this.prev.el;
    setTimeout(() => el.pause(), immediate ? 30 : 400);
    this.previewing = null;
    this.prev.info = null;
    this.emit();
  }

  private kick(strength: number) {
    this.levels.kick = Math.max(this.levels.kick, strength);
    this.kickListeners.forEach((f) => f(strength));
  }

  /** Fire every precomputed kick the deck's clock has passed since last frame. */
  private scan(d: Deck) {
    const info = d.info;
    if (!info || d.el.paused || !info.kicks.length) return;
    const t = d.el.currentTime;
    if (t < d.lastT - 0.05) d.kickIdx = lowerBound(info.kicks, t); // seek or loop wrap
    d.lastT = t;
    let fired = false;
    while (d.kickIdx < info.kicks.length && info.kicks[d.kickIdx] <= t) {
      if (!fired && t - info.kicks[d.kickIdx] < 0.15) { this.kick(1); fired = true; }
      d.kickIdx++;
    }
  }

  /** Called every frame. dt in seconds. */
  update(dt: number) {
    const L = this.levels;
    const audible = !!this.ctx && !this.muted && (!this.main.el.paused || !!this.previewing);
    if (audible) {
      this.analyser.getByteFrequencyData(this.freq);
      this.analyser.getByteTimeDomainData(this.wave);
      const band = (a: number, b: number) => { let s = 0; for (let i = a; i < b; i++) s += this.freq[i]; return s / ((b - a) * 255); };
      const bass = band(1, 4), mid = band(6, 60), high = band(80, 300);
      L.bass += (bass - L.bass) * 0.55;
      L.mid += (mid - L.mid) * 0.4;
      L.high += (high - L.high) * 0.4;
      this.scan(this.previewing ? this.prev : this.main);
    } else {
      // idle: a slow synthetic heartbeat so the world never feels dead
      this.sim += dt;
      const ph = (this.sim * 1.1) % 1;
      const beat = Math.exp(-ph * 9) + (ph > 0.22 ? 0.6 * Math.exp(-(ph - 0.22) * 12) : 0);
      L.bass += (0.12 + beat * 0.25 - L.bass) * 0.3;
      L.mid += (0.1 - L.mid) * 0.1;
      L.high += (0.05 - L.high) * 0.1;
      if (this.wave) this.wave.fill(128);
    }
    L.kick = Math.max(0, L.kick - dt * 3.4);
    L.energy = L.bass * 0.55 + L.mid * 0.3 + L.high * 0.15;
  }

  // ---------- sound design ----------
  // Chosen ElevenLabs effects live in /media/sfx; anything without a file (or still loading) falls back to synthesis.
  private samples = new Map<string, AudioBuffer>();
  private loadSamples() {
    for (const name of ['ui-click', 'vinyl-load']) {
      fetch(`/media/sfx/${name}.mp3`)
        .then((r) => r.arrayBuffer())
        .then((b) => this.ctx!.decodeAudioData(b))
        .then((buf) => this.samples.set(name, buf))
        .catch(() => { /* synth fallback stays in place */ });
    }
  }
  private sample(name: string, gain: number, rate = 1) {
    const buf = this.samples.get(name);
    if (!buf || !this.ctx) return false;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain();
    s.buffer = buf;
    s.playbackRate.value = rate;
    g.gain.value = gain;
    s.connect(g).connect(this.master);
    s.start();
    return true;
  }

  /** UI click (ElevenLabs option 1A). `pitch` nudges playback rate a little so repeats don't sound identical. */
  click(pitch = 1) {
    if (!this.ctx || this.muted) return;
    if (this.sample('ui-click', 0.4, Math.min(1.2, Math.max(0.85, 1 + (pitch - 1) * 0.25)))) return;
    this.blip(pitch);
  }

  /** Synth tick, kept for the email-copy confirmation (picked "current"). */
  blip(pitch = 1) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(1800 * pitch, t);
    o.frequency.exponentialRampToValueAtTime(600 * pitch, t + 0.04);
    g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.08);
  }

  /** Loading a record onto the deck (the user's own "vinyl track loading" sample, 1.6s). */
  vinylLoad() {
    if (!this.ctx || this.muted) return;
    this.sample('vinyl-load', 0.9);
  }
}

export const engine = new AudioEngine();
