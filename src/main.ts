import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/jetbrains-mono';
import '@fontsource/tiro-devanagari-hindi/400.css';
import './styles/main.css';

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { engine } from './audio/engine';
import { warm } from './audio/bufferPlayer';
import { World, detectTier, webglOK } from './gl/world';
import { GATE, img, reel } from './content';
import { app, $, $$, beatInfo, firstBeat, baseMood, setMood } from './state';
import { beats } from './content';
import { initAnchors, initChapters, initCursor, initMagnetic, initPlayer } from './ui/hud';
import { initAbout, initCrate, initIndustry, initWork } from './sections/first';
import { initContact, initGallery, initLive, initPalette, initReleases, initServices } from './sections/second';

gsap.registerPlugin(ScrollTrigger);
ScrollTrigger.clearScrollMemory('manual');
// Every visit starts at the top: no restored scroll position and no #hash jump behind the gate.
history.scrollRestoration = 'manual';
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
const toTop = () => { scrollTo(0, 0); app.lenis?.scrollTo(0, { immediate: true, force: true }); };
toTop();
addEventListener('load', toTop);
addEventListener('pageshow', toTop);

// Full experience for everyone. The static layout only exists for devices with no WebGL at all.
app.isStatic = !webglOK();
if (!app.isStatic) {
  try { app.world = new World($<HTMLCanvasElement>('#gl'), detectTier()); }
  catch { app.isStatic = true; }
}
if (app.isStatic) document.documentElement.classList.add('static');
else {
  const lenis = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9, touchMultiplier: 1.4 });
  app.lenis = lenis;
  lenis.on('scroll', ScrollTrigger.update);
  lenis.stop();
}

// ---------- build sections ----------
const tickAbout = initAbout();
const tickCrate = initCrate();
initWork();
const tickInd = initIndustry();
initLive();
initReleases();
const tickPal = initPalette();
initServices();
initGallery();
const tickContact = initContact();
const tickPlayer = initPlayer();
const tickCursor = initCursor();
initAnchors();
initMagnetic();

const sections = $$<HTMLElement>('[data-shape]');
const markChapter = initChapters(sections);
const visible = new Map<string, boolean>();
const io = new IntersectionObserver((es) => es.forEach((e) => visible.set((e.target as HTMLElement).id || 'footer', e.isIntersecting)), { rootMargin: '10% 0px' });
sections.forEach((s) => io.observe(s));
const vis = (id: string) => !!visible.get(id);

let booted = false; // first kick has landed
let live = false; // boot reel finished, site is scrollable
let activeSection: HTMLElement = sections[0];
const applyShape = (s: HTMLElement) => {
  const anchor = s.dataset.anchor ? s.querySelector<HTMLElement>(s.dataset.anchor) : null;
  app.world?.setShape(s.dataset.shape!, 1.8, anchor, s.dataset.fit ? Number(s.dataset.fit) : undefined);
};
// the hero DILLIBOY dissolves upward with the first stretch of scroll, fully gone by the time About takes over
// the particles (its top reaches 55% of the screen)
ScrollTrigger.create({
  trigger: '#home', start: 'top top', end: 'bottom top',
  onUpdate: (st) => { if (app.world) app.world.dissolve = Math.min(1, st.progress / 0.42); },
});
sections.forEach((s) => {
  ScrollTrigger.create({
    trigger: s, start: 'top 55%', end: 'bottom 55%',
    onToggle: (self) => {
      if (!self.isActive) return;
      activeSection = s;
      markChapter(s);
      if (live) applyShape(s);
    },
  });
});

// ---------- boot timing (all against the audio clock) ----------
const REV = GATE.revStart;
const BOOT_KICK = firstBeat.kicks.find((k) => k > REV + 0.5)!;
const BEAT = 60 / firstBeat.bpm;
const REEL_END = BOOT_KICK + (reel.length + 1) * BEAT; // one photo per beat, then a beat to resolve; lands on the downbeat two bars later
let reelIdx = -1;
let reelWall = 0;

// ---------- main loop ----------
const palVars = $('#palField').style, badgeVars = $('#badge').style;
gsap.ticker.lagSmoothing(0);
gsap.ticker.add((time, deltaMs) => {
  const dt = Math.min(0.05, deltaMs / 1000);
  app.lenis?.raf(time * 1000);
  engine.update(dt);
  if (booted && !live) tickReel();
  if (app.world) {
    app.world.scrollVel = app.touch ? 0 : app.lenis?.velocity ?? 0;
    app.world.render(dt);
  }
  // --bass drives the playing genre bubble's glow, --kick the contact badge's glow; nothing else reads them
  if (vis('genres')) palVars.setProperty('--bass', engine.levels.bass.toFixed(3));
  if (vis('contact') || vis('footer')) badgeVars.setProperty('--kick', engine.levels.kick.toFixed(3));
  tickCursor(dt);
  if (!live) return;
  tickAbout(dt, vis('about'));
  tickCrate(dt, vis('music'));
  tickInd(dt, vis('experience'));
  tickPal(dt, vis('genres'));
  tickContact(dt, vis('contact') || vis('footer'));
  tickPlayer();
});

// ---------- loader ----------
const reelSrc = (r: string) => img(r, r === 'misc/about' ? 900 : 960);
const reelImgs: HTMLImageElement[] = [];
const preload = [img('misc/about', 1600), img('misc/wreckfest', 1920), img('misc/yaksha', 1920)];
let loaded = 0;
// phones play decoded audio: the loader also waits for the first beat, so HOLD works the moment it appears
const total = preload.length + reel.length + 1 + (app.touch ? 1 : 0);
const bump = () => { loaded++; };
preload.forEach((src) => { const i = new Image(); i.onload = i.onerror = bump; i.src = src; });
reel.forEach((r) => { const i = new Image(); i.onload = i.onerror = bump; i.src = reelSrc(r); reelImgs.push(i); });
document.fonts.ready.then(bump);
engine.preload(firstBeat.src);
// Desktop: the first time Chrome paints the gate's blurred sound-check pills and volume slider, its graphics
// process compiles new shaders (~200ms), which used to stall the screen and the custom cursor just as the
// gate appeared. Paint an invisible copy once during loading instead, so that cost is paid while nothing moves.
if (!app.touch) {
  const warm = document.createElement('div');
  warm.className = 'check';
  warm.setAttribute('aria-hidden', 'true');
  warm.inert = true;
  warm.style.cssText = 'position:fixed;left:0;top:0;opacity:.01;pointer-events:none;z-index:101';
  warm.innerHTML = $('#check').innerHTML.replace(/sid="[^"]*"/g, '');
  $('#loader').appendChild(warm);
  setTimeout(() => warm.remove(), 1200);
}
if (app.touch) warm(firstBeat.src).then(bump, bump);
if (app.touch) {
  const unlock = () => {
    if (booted) { removeEventListener('touchend', unlock, true); removeEventListener('click', unlock, true); return; }
    engine.init();
  };
  addEventListener('touchend', unlock, { capture: true, passive: true });
  addEventListener('click', unlock, { capture: true, passive: true });
}

const count = $('#count'), bar = $('#loadbar'), coords = $('#coords');
const shown = { v: 0 };
const t0 = performance.now();
let lastT = performance.now();
const loaderTick = () => {
  const now = performance.now(), ldt = Math.min(0.25, (now - lastT) / 1000);
  lastT = now;
  const target = (loaded / total) * 100;
  const minT = Math.min(1, (now - t0) / 1800) * 100;
  shown.v += (Math.min(target, minT) - shown.v) * (1 - Math.exp(-ldt * 7));
  if (target >= 100 && minT >= 100 && shown.v > 98.5) shown.v = 100;
  const v = Math.round(shown.v);
  count.textContent = String(v).padStart(3, '0');
  bar.style.transform = `scaleX(${shown.v / 100})`;
  coords.textContent = `${(28.6139 + (Math.random() - 0.5) * 0.001).toFixed(4)}°N ${(77.209 + (Math.random() - 0.5) * 0.001).toFixed(4)}°E`;
  if (v >= 100) {
    gsap.ticker.remove(loaderTick);
    app.world?.loadReel(reelImgs.filter((i) => i.naturalWidth > 0));
    showGate();
  }
};
gsap.ticker.add(loaderTick);

// ---------- gate: holding plays MONEY's engine rev; the site boots on its first kick ----------
function showGate() {
  const loader = $('#loader');
  const gate = $('#gate');
  toTop();
  gate.hidden = false;
  document.body.classList.replace('is-loading', 'is-gated');
  gsap.to(loader, { yPercent: -100, duration: 1.1, ease: 'expo.inOut', onComplete: () => loader.remove() });
  // fade the gate in, then hand every element back to its stylesheet (clearProps): an inline transform left
  // on HOLD sat it 20px low against the hint and blocked the ring's own grow-as-you-charge scale
  const parts = [...gate.children].filter((c) => c.id !== 'hold');
  gsap.from(parts, { opacity: 0, y: 20, stagger: 0.08, duration: 0.8, delay: 0.5, ease: 'power3.out', clearProps: 'transform,translate,opacity' });
  gsap.from('#hold', { opacity: 0, duration: 0.8, delay: 0.66, ease: 'power3.out', clearProps: 'opacity' });

  const hold = $('#hold'), ring = $('#holdRing'), hint = $('#gateHint');
  const info = beatInfo(firstBeat);
  let charge = 0, charging = false, done = false, tries = 0;
  // iPhone: sound may only start when a finger lifts, never as it presses. If HOLD is the first touch, the
  // rev can't play yet: the ring then fills on the clock instead of stalling, and letting go drops the beat.
  let pressT = 0, silent = false;
  const start = () => {
    if (done || charging) return;
    charging = true;
    pressT = performance.now();
    silent = false;
    engine.arm(info, firstBeat.src, REV);
  };
  const stop = () => {
    if (!charging || done) return;
    charging = false;
    if (silent && charge >= 0.98) {
      engine.ctx?.resume();
      engine.jumpTo(BOOT_KICK - 0.02);
      done = true;
      gsap.ticker.remove(gateTick);
      boot(info);
      return;
    }
    engine.disarm(REV);
    tries++;
    hint.textContent = tries > 1 ? 'Almost. Hold until the kick drops.' : 'Keep holding. Let it rev.';
  };
  hold.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (app.touch) hold.setPointerCapture?.(e.pointerId); // a finger drifting off the ring keeps holding
    start();
  });
  if (app.touch) {
    // stop iOS turning a long press into text selection, the magnifier or a scroll (each cancels the hold)
    const block = (e: Event) => e.preventDefault();
    hold.addEventListener('touchstart', block, { passive: false });
    hold.addEventListener('touchmove', block, { passive: false });
  }
  addEventListener('pointerup', stop);
  addEventListener('pointercancel', stop);
  hold.addEventListener('contextmenu', (e) => e.preventDefault());
  hold.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); start(); } });
  hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') stop(); });
  hold.focus({ preventScroll: true });
  initSoundCheck(hint);

  const gateTick = (_t: number, dms: number) => {
    const dt = dms / 1000;
    const t = engine.time;
    if (charging) {
      if (app.touch && engine.ctx?.state !== 'running' && performance.now() - pressT > 120) silent = true;
      const p = silent ? (performance.now() - pressT) / ((BOOT_KICK - REV) * 1000) : (t - REV) / (BOOT_KICK - REV);
      charge = Math.min(1, Math.max(charge, p));
      if (silent && charge >= 1) hint.textContent = 'Let go to drop it.';
    } else charge = Math.max(0, charge - dt * 1.8);
    hold.style.setProperty('--charge', charge.toFixed(3));
    ring.style.strokeDashoffset = String(578 * (1 - charge));
    hold.classList.toggle('shake', charge > 0.5);
    if (app.world) app.world.flash = charge * charge * 0.1;
    if (charging && !done && !silent && t >= BOOT_KICK - 0.004) {
      done = true;
      gsap.ticker.remove(gateTick);
      boot(info);
    }
  };
  gsap.ticker.add(gateTick);
}

/**
 * Sound check on the gate: OCTANE from its intro vocal through the drop, looping, so the volume
 * can be set before entering. It stops on "sounds good" or the moment HOLD is pressed.
 */
function initSoundCheck(hint: HTMLElement) {
  const oct = beats.find((b) => b.id === 'octane')!;
  const loopEnd = oct.drop + (8 * 4 * 60) / oct.bpm; // the drop plus eight bars
  warm(oct.src); // phones decode it ahead, so SOUND CHECK starts at once
  const btn = $('#checkBtn'), txt = $('.check-txt', btn), bars = $$('.check-meter i', btn);
  const vol = $<HTMLInputElement>('#vol'), volVal = $('#volVal');
  const KEY = 'dilliboy-volume';
  let saved = 100;
  try { saved = Number(localStorage.getItem(KEY) ?? 100); } catch { /* storage blocked */ }
  if (!Number.isFinite(saved)) saved = 100;
  const setVol = (v: number) => {
    vol.value = String(v);
    vol.style.setProperty('--v', `${v}%`);
    volVal.textContent = String(v);
    engine.setVolume(v / 100);
  };
  setVol(saved);
  vol.addEventListener('input', () => {
    setVol(Number(vol.value));
    try { localStorage.setItem(KEY, vol.value); } catch { /* storage blocked */ }
  });
  const render = () => {
    const on = engine.checking;
    btn.classList.toggle('on', on);
    btn.setAttribute('aria-pressed', String(on));
    txt.textContent = on ? 'SOUNDS GOOD' : 'SOUND CHECK';
  };
  btn.addEventListener('click', () => {
    if (engine.checking) {
      engine.stopCheck();
      hint.textContent = 'Now press and hold. Let it rev.';
    } else {
      engine.soundCheck(beatInfo(oct), oct.src, 0, loopEnd);
      hint.textContent = 'Set your volume, then hit sounds good.';
    }
    render();
  });
  $('#hold').addEventListener('pointerdown', () => queueMicrotask(render));
  const meter = () => {
    if (!btn.isConnected) { gsap.ticker.remove(meter); return; }
    const L = engine.levels, on = engine.checking;
    bars.forEach((b, i) => {
      const v = on ? [L.bass, L.mid, L.high, L.mid, L.bass][i] * (0.7 + 0.3 * Math.sin(performance.now() / 90 + i * 1.7)) + L.kick * 0.3 : 0;
      b.style.height = `${4 + Math.min(1, v * 1.6) * 12}px`;
    });
    if (!on && btn.classList.contains('on')) render();
  };
  gsap.ticker.add(meter);
}

/** The kick lands: kill the gate, start the photo reel. */
function boot(info: ReturnType<typeof beatInfo>) {
  booted = true;
  engine.fire(info);
  setMood({ ...baseMood, hue: firstBeat.hue, speed: 0.7 + firstBeat.bpm / 260 });
  const gate = $('#gate');
  gate.remove();
  document.body.classList.remove('is-gated');
  document.body.classList.add('is-reel');
  reelWall = performance.now();
  if (app.world) {
    app.world.flash = 1;
    gsap.to(app.world, { flash: 0, duration: 0.45, ease: 'power2.out' });
  } else finishReel();
}

function tickReel() {
  // audio clock when it is running; wall clock as a safety net if playback stalls
  const audioT = engine.playing ? engine.time : BOOT_KICK + (performance.now() - reelWall) / 1000;
  const rt = audioT - BOOT_KICK;
  const idx = Math.floor(rt / BEAT + 0.02);
  if (idx !== reelIdx && idx >= 0 && idx < reel.length) {
    reelIdx = idx;
    app.world?.showReel(idx, BEAT);
    if (idx > 0 && app.world) gsap.fromTo(app.world, { flash: 0.22 }, { flash: 0, duration: BEAT * 0.6 });
  } else if (idx !== reelIdx && idx === reel.length) {
    reelIdx = idx;
    resolveLogo();
  }
  if (audioT >= REEL_END - 0.004 || performance.now() - reelWall > (REEL_END - BOOT_KICK) * 1000 + 1500) finishReel();
}

// ---------- the last beat of the reel: the photo fades as the swarm pulls into the particle DILLIBOY ----------
function resolveLogo() {
  if (!app.world) return;
  app.world.hideReel(BEAT * 0.9);
  app.world.setShape('text', BEAT * 0.95, $('.hero-title'), 1);
}

/** Downbeat two bars later: DILLIBOY has formed, the site opens. */
function finishReel() {
  if (live) return;
  live = true;
  document.body.classList.remove('is-reel');
  document.documentElement.classList.add('is-live');
  $('#player').hidden = false;
  toTop();
  if (app.world) {
    app.world.hideReel(0.15);
    app.world.flash = 0.55;
    gsap.to(app.world, { flash: 0, duration: 0.5, ease: 'power2.out' });
    engine.levels.kick = 1;
    applyShape(activeSection);
    // once the hero has settled, prepare every chapter's formation in the background
    gsap.delayedCall(1.5, () => app.world?.warmShapes(sections.map((s) => s.dataset.shape!)));
  }
  app.lenis?.start();
  ScrollTrigger.refresh();
  gsap.from('.hero-kicker, .hero-cycle, .hero-foot', { opacity: 0, y: 30, stagger: 0.12, duration: 1.2, delay: 0.3, ease: 'power3.out' });
}

if (import.meta.env.DEV) Object.assign(window, { __dbg: { app, engine, ScrollTrigger } });
