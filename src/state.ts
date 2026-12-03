import gsap from 'gsap';
import type Lenis from 'lenis';
import type { World } from './gl/world';
import { engine, type TrackInfo } from './audio/engine';
import { beats, type Beat, type Mood } from './content';

export const app = {
  world: null as World | null,
  lenis: null as Lenis | null,
  isStatic: false,
  touch: matchMedia('(pointer: coarse)').matches,
};

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => root.querySelector(sel) as T;
export const $$ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document) => [...root.querySelectorAll(sel)] as T[];

export const baseMood: Mood = { hue: 340, speed: 1, chaos: 0.3, scan: 0, warm: 0, shake: 0 };

/** Push a new mood/hue into the world and CSS at once. */
export function setMood(m: Mood) {
  document.documentElement.style.setProperty('--hue', String(m.hue));
  const w = app.world;
  if (!w) return;
  const { hue, ...rest } = m;
  w.setHue(hue);
  gsap.to(w.mood, { ...rest, duration: 1.2, ease: 'power2.out' });
}

export const beatInfo = (b: Beat): TrackInfo => ({ kind: 'beat', id: b.id, title: b.title, bpm: b.bpm, key: b.key, hue: b.hue, peaks: b.peaks, kicks: b.kicks, duration: b.duration });

export function playBeat(b: Beat, fromDrop = false) {
  engine.play(beatInfo(b), b.src, { at: fromDrop ? b.drop : 0 });
  setMood({ ...baseMood, hue: b.hue, speed: 0.7 + b.bpm / 260 });
}

export const firstBeat = beats.find((b) => b.id === 'money')!;
