// A tiny stand-in for HTMLAudioElement that plays a fully decoded AudioBuffer through Web Audio.
// Used on phones: iOS Safari ignores (or mutes) slow playbackRate on media elements, so tape start/stop
// did nothing there, and the media element's clock drifted from what was heard, which made the visuals lag.
// An AudioBufferSourceNode bends pitch with speed like a real platter, and its clock is the audio clock.

const cache = new Map<string, Promise<AudioBuffer | null>>();
const CACHE_MAX = 3; // main track, sound check and a genre loop: decoded audio is large, keep few
let decoder: BaseAudioContext | null = null;

function decode(url: string, ctx: BaseAudioContext | null) {
  let p = cache.get(url);
  if (p) { cache.delete(url); cache.set(url, p); return p; } // refresh LRU order
  // decoding works before any user gesture on an offline context
  const dc = ctx ?? (decoder ??= new OfflineAudioContext(2, 1, 48000));
  p = fetch(url, { priority: 'high' } as RequestInit) // the beat outranks images on a slow connection
    .then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.arrayBuffer(); })
    .then((b) => dc.decodeAudioData(b))
    .catch(() => { cache.delete(url); return null; });
  cache.set(url, p);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value!);
  return p;
}

export class BufferPlayer extends EventTarget {
  preload = 'none';
  crossOrigin: string | null = null;
  paused = true;
  private ctx: AudioContext | null = null;
  private out: AudioNode | null = null;
  private url = '';
  private buf: AudioBuffer | null = null;
  private pending: Promise<AudioBuffer | null> | null = null;
  private node: AudioBufferSourceNode | null = null;
  private pos = 0; // buffer seconds at `anchor`
  private anchor = 0; // ctx time of the last rebase
  private rate = 1;
  private _loop = false;
  private want = false;
  private ticker = 0;
  private voices = new Set<[AudioBufferSourceNode, GainNode]>();

  attach(ctx: AudioContext, out: AudioNode) { this.ctx = ctx; this.out = out; }

  get src() { return this.url; }
  set src(v: string) {
    const abs = new URL(v, location.href).href;
    if (abs === this.url) return;
    this.halt();
    this.url = abs;
    this.buf = null;
    this.pending = null;
    this.pos = 0;
    if (this.preload !== 'none' || this.want) this.load();
  }
  load() {
    if (!this.url || this.pending) return;
    const url = this.url;
    this.pending = decode(url, this.ctx).then((b) => { if (this.url === url) this.buf = b; return b; });
  }

  get loop() { return this._loop; }
  set loop(v: boolean) { this._loop = v; if (this.node) this.node.loop = v; }
  get duration() { return this.buf ? this.buf.duration : NaN; }

  /** What the listener hears right now: the audio clock minus the device's output latency. */
  get currentTime() {
    if (!this.node || !this.ctx) return this.pos;
    const lat = (this.ctx.outputLatency || 0) + (this.ctx.baseLatency || 0);
    return this.wrap(this.pos + Math.max(0, this.ctx.currentTime - lat - this.anchor) * this.rate);
  }
  set currentTime(t: number) {
    const running = !!this.node;
    this.halt();
    this.pos = Math.max(0, t || 0);
    if (running) this.start();
  }

  get playbackRate() { return this.rate; }
  set playbackRate(r: number) {
    if (this.node && this.ctx) {
      const now = this.ctx.currentTime;
      this.pos = this.wrap(this.pos + (now - this.anchor) * this.rate);
      this.anchor = now;
      this.node.playbackRate.setValueAtTime(r, now);
    }
    this.rate = r;
  }

  async play() {
    this.want = true;
    if (this.paused) { this.paused = false; this.dispatchEvent(new Event('play')); }
    this.load();
    await this.pending;
    if (this.want && !this.node) this.start();
  }
  pause() {
    this.want = false;
    this.halt();
    if (!this.paused) { this.paused = true; this.dispatchEvent(new Event('pause')); }
  }

  private wrap(t: number) {
    const d = this.duration;
    if (!d) return t;
    return this._loop ? t % d : Math.min(t, d);
  }
  private start() {
    if (!this.ctx || !this.out || !this.buf) return;
    this.halt(); // never two sources at once
    const n = this.ctx.createBufferSource(), g = this.ctx.createGain();
    n.buffer = this.buf;
    n.loop = this._loop;
    n.playbackRate.value = this.rate;
    n.connect(g).connect(this.out);
    const at = this.pos >= this.buf.duration ? (this._loop ? 0 : this.buf.duration) : this.pos;
    this.pos = at;
    this.anchor = this.ctx.currentTime;
    n.start(0, at);
    // Safari can fire a source's "ended" while it is still sounding, which used to leave an orphan playing
    // under the next track. The end is decided from our own clock instead; "ended" is ignored.
    this.node = n;
    this.voices.add([n, g]);
    clearInterval(this.ticker);
    this.ticker = window.setInterval(() => {
      if (!this.node) return;
      if (!this._loop && this.currentTimeRaw() >= this.buf!.duration - 0.01) { this.finish(); return; }
      this.dispatchEvent(new Event('timeupdate'));
    }, 50);
  }
  private finish() {
    this.halt();
    this.pos = this.buf?.duration ?? 0;
    this.want = false;
    this.paused = true;
    this.dispatchEvent(new Event('pause'));
    this.dispatchEvent(new Event('ended'));
  }
  /** Silence every source this player ever started (not just the latest), keeping the position. */
  private halt() {
    if (this.node) this.pos = this.currentTimeRaw();
    this.node = null;
    clearInterval(this.ticker);
    for (const [n, g] of this.voices) {
      g.gain.value = 0;
      try { n.stop(); } catch { /* not started / already stopped */ }
      n.disconnect();
      g.disconnect();
    }
    this.voices.clear();
  }
  private currentTimeRaw() {
    return this.ctx ? this.wrap(this.pos + (this.ctx.currentTime - this.anchor) * this.rate) : this.pos;
  }
}

/** Phones (touch-first) play decoded buffers; desktop keeps streaming media elements. */
export const useBuffers = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;

/** Start fetching + decoding a file early (phones only) so pressing play later is instant; resolves when ready. */
export function warm(src: string): Promise<unknown> { return useBuffers ? decode(new URL(src, location.href).href, null) : Promise.resolve(); }
