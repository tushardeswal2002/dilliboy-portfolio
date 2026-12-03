import gsap from 'gsap';
import { engine } from '../audio/engine';
import { app, $, $$ } from '../state';

/** Draw a peaks array as a bar waveform with a played/unplayed split. */
export function drawPeaks(c: HTMLCanvasElement, peaks: number[], progress: number, accent: string, live = 0) {
  const g = c.getContext('2d')!;
  const dpr = Math.min(devicePixelRatio, 2);
  const w = c.clientWidth, h = c.clientHeight;
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, h);
  const n = Math.min(peaks.length, Math.floor(w / 3));
  const bw = w / n;
  for (let i = 0; i < n; i++) {
    const p = peaks[Math.floor((i / n) * peaks.length)];
    const bh = Math.max(1.5, p * h * (0.85 + live * 0.15));
    g.fillStyle = i / n < progress ? accent : 'rgba(237,234,228,0.25)';
    g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 1.2), bh);
  }
}

let accentHue: string | null = null, accentVal = '#ff1f6b';
/** The live accent colour. Cached per --hue: getComputedStyle every frame could force a style pass. */
export const accentCss = () => {
  const hue = document.documentElement.style.getPropertyValue('--hue');
  if (hue !== accentHue) { accentHue = hue; accentVal = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || '#ff1f6b'; }
  return accentVal;
};

export function initPlayer() {
  const el = $('#player'), btn = $('#plToggle'), title = $('#plTitle'), sub = $('#plSub'), mute = $('#plMute');
  const wave = $<HTMLCanvasElement>('#plWave');
  const bars = $$('.bars i', mute);
  const sync = () => {
    const c = engine.previewing ?? engine.current;
    title.textContent = c ? c.title : 'Pick a sound';
    sub.textContent = c ? (c.kind === 'beat' ? `${c.bpm} BPM · ${c.key}${engine.previewing ? ' · PREVIEW' : ''}` : 'GENRE LOOP') : 'nothing playing';
    el.classList.toggle('is-playing', engine.playing);
    el.classList.toggle('muted', engine.muted);
    btn.setAttribute('aria-label', engine.playing ? 'Pause' : 'Play');
    mute.setAttribute('aria-label', engine.muted ? 'Unmute' : 'Mute');
  };
  engine.on(sync);
  sync();
  btn.addEventListener('click', () => engine.toggle());
  mute.addEventListener('click', () => { engine.init(); engine.setMuted(!engine.muted); });
  wave.addEventListener('click', (e) => { const r = wave.getBoundingClientRect(); engine.seek((e.clientX - r.left) / r.width); });
  const L = engine.levels;
  return () => {
    const c = engine.current;
    drawPeaks(wave, c?.peaks ?? new Array(60).fill(0.08), engine.progress, accentCss(), L.bass);
    const lv = [L.bass, L.mid, L.high, L.kick];
    bars.forEach((b, i) => b.style.setProperty('--b', String(Math.min(1, lv[i] * 1.4))));
  };
}

export function initCursor() {
  if (app.touch) return () => {};
  document.documentElement.classList.add('has-cursor');
  const cur = $('#cursor'), label = $('#cursorLabel');
  const scope = $<HTMLCanvasElement>('#cursorScope');
  const g = scope.getContext('2d')!;
  let x = innerWidth / 2, y = innerHeight / 2, tx = x, ty = y, seen = false;
  cur.style.visibility = 'hidden';
  addEventListener('pointermove', (e) => {
    tx = e.clientX; ty = e.clientY;
    if (!seen) { seen = true; x = tx; y = ty; cur.style.visibility = ''; }
  }, { passive: true });
  document.addEventListener('pointerover', (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>('[data-cursor], a, button');
    const txt = t?.dataset.cursor ?? '';
    label.textContent = txt;
    cur.classList.toggle('has-label', !!txt);
  });
  return (dt: number) => {
    x += (tx - x) * Math.min(1, dt * 18);
    y += (ty - y) * Math.min(1, dt * 18);
    cur.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    // circular oscilloscope
    const W = scope.width, H = scope.height, cx = W / 2, cy = H / 2;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = accentCss();
    g.lineWidth = 2.5;
    g.beginPath();
    const wv = engine.wave;
    const N = 64;
    for (let i = 0; i <= N; i++) {
      const a = (i / N) * Math.PI * 2;
      const s = wv ? (wv[Math.floor((i % N) / N * wv.length)] - 128) / 128 : 0;
      const r = 22 + s * 16 + engine.levels.kick * 6;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      i ? g.lineTo(px, py) : g.moveTo(px, py);
    }
    g.stroke();
    g.fillStyle = '#edeae4';
    g.beginPath(); g.arc(cx, cy, 3, 0, Math.PI * 2); g.fill();
  };
}

export function initChapters(sections: HTMLElement[]) {
  const nav = $('#chapters');
  const list = sections.filter((s) => s.id && s.dataset.chapter);
  list.forEach((s, i) => {
    const a = document.createElement('a');
    a.href = `#${s.id}`;
    a.innerHTML = `<em>${s.dataset.chapter}</em><span>${String(i).padStart(2, '0')}</span><i></i>`;
    nav.appendChild(a);
  });
  const links = $$('a', nav);
  // The rail stays out of the way: it appears while scrolling or when the pointer nears the
  // right edge, then fades out again so it never sits on top of content.
  let hideT = 0;
  const show = (ms = 700) => {
    nav.classList.add('show');
    clearTimeout(hideT);
    hideT = window.setTimeout(() => { if (!nav.matches(':hover')) nav.classList.toggle('show', false); }, ms);
  };
  addEventListener('wheel', () => show(), { passive: true });
  addEventListener('touchmove', () => show(), { passive: true });
  addEventListener('keydown', (e) => { if (['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', ' '].includes(e.key)) show(); });
  addEventListener('pointermove', (e) => { if (e.clientX > innerWidth - 110) show(1100); }, { passive: true });
  nav.addEventListener('pointerleave', () => show(250));
  return (active: HTMLElement) => {
    const i = list.indexOf(active);
    links.forEach((l, j) => l.classList.toggle('active', j === i));
  };
}

/** Anchor links scroll through Lenis so the motion stays smooth. */
export function initAnchors() {
  document.addEventListener('click', (e) => {
    const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
    if (!a) return;
    const target = document.querySelector(a.getAttribute('href')!);
    if (!target) return;
    e.preventDefault();
    engine.click(0.8);
    if (app.lenis) app.lenis.scrollTo(target as HTMLElement, { duration: 1.6 });
    else target.scrollIntoView({ behavior: 'smooth' });
  });
}

export function initMagnetic() {
  if (app.touch) return;
  $$('.mag, .hud-cta, .btn-pill').forEach((el) => {
    const inner = el.querySelector<HTMLElement>('.mag-inner');
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
      gsap.to(el, { x: dx * 0.25, y: dy * 0.35, duration: 0.5, ease: 'power3.out' });
      if (inner) gsap.to(inner, { x: dx * 0.12, y: dy * 0.15, duration: 0.5, ease: 'power3.out' });
    });
    el.addEventListener('pointerleave', () => {
      gsap.to(el, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
      if (inner) gsap.to(inner, { x: 0, y: 0, duration: 0.8, ease: 'elastic.out(1, 0.4)' });
    });
    el.addEventListener('pointerenter', () => engine.click(1.3));
  });
}
