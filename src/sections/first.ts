// Chapters 01–04: About, The Crate, Selected Work, Industry
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { engine } from '../audio/engine';
import { about, beats, img, industry, work } from '../content';
import { app, $, $$, playBeat } from '../state';
import { accentCss, drawPeaks } from '../ui/hud';

const wordsHTML = (s: string) => s.split(' ').map((w) => `<span class="w">${w}</span>`).join(' ');

const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ#%&@0123456789';
const scrambles = new WeakMap<HTMLElement, gsap.core.Tween>();
export function scramble(el: HTMLElement, to: string, dur = 0.7) {
  scrambles.get(el)?.kill();
  const o = { p: 0 };
  scrambles.set(el, gsap.to(o, {
    p: 1, duration: dur, ease: 'none',
    onUpdate: () => {
      const n = Math.floor(o.p * to.length);
      el.textContent = to.slice(0, n) + to.slice(n).replace(/[^\s]/g, () => GLYPHS[(Math.random() * GLYPHS.length) | 0]);
    },
    onComplete: () => { el.textContent = to; },
  }));
}

export const fmtPlays = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)}M+` : n >= 1e3 ? `${Math.round(n / 1e3)}K+` : `${Math.round(n)}`);

// ---------------- ABOUT ----------------
export function initAbout() {
  const [role, bio] = $$('#about [data-words]');
  role.innerHTML = wordsHTML(about.role);
  bio.innerHTML = wordsHTML(about.bio);
  $('#about .about-meta').innerHTML = [
    ['Genres', about.genres], ['Collaborators', about.collaborators], ['Labels & Platforms', about.labels],
  ].map(([k, v]) => `<div><dt class="mono">${k}</dt><dd>${(v as string[]).join(' · ')}</dd></div>`).join('');
  const rep = (arr: string[]) => Array(4).fill(arr).flat().map((s) => `<span>${s}</span>`).join('');
  $('#mqCollab').innerHTML = rep(about.collaborators);
  $('#mqLabels').innerHTML = rep(about.labels);

  const h = $('#about .about-h');
  h.innerHTML = h.textContent!.split(' ').map((w) => `<span class="hw-mask"><span class="hw">${w}</span></span>`).join(' ');

  if (!app.isStatic) {
    gsap.from('#about .hw', { yPercent: 110, duration: 1.1, stagger: 0.06, ease: 'power4.out', scrollTrigger: { trigger: h, start: 'top 80%' } });
    for (const p of [role, bio]) {
      gsap.to($$('.w', p), { opacity: 1, stagger: 0.05, ease: 'none', scrollTrigger: { trigger: p, start: 'top 85%', end: 'bottom 55%', scrub: true } });
    }
    gsap.from('#about .about-meta > div', { opacity: 0, y: 30, stagger: 0.1, duration: 0.9, ease: 'power3.out', scrollTrigger: { trigger: '#about .about-meta', start: 'top 85%' } });
  }

  const fig = $('#about .about-photo');
  if (app.world) {
    // desktop: drawn in the full-screen WebGL layer; phones: on its own canvas inside the figure, so the
    // living halftone scrolls exactly with the text
    const plane = app.touch
      ? app.world.addInlinePlane(fig, 'halftone', img('misc/about', 1600), 2480 / 3720)
      : app.world.addPlane(fig, 'halftone', img('misc/about', 1600), 2480 / 3720);
    gsap.to(plane.u.uReveal, { value: 1, duration: 1.6, ease: 'power3.inOut', scrollTrigger: { trigger: fig, start: 'top 80%' } });
  }

  const tracks = $$('#about .marquee-track');
  const off = [0, 0];
  const widths = tracks.map((t) => t.scrollWidth / 4);
  const ro = new ResizeObserver(() => tracks.forEach((t, i) => (widths[i] = t.scrollWidth / 4)));
  tracks.forEach((t) => ro.observe(t));
  return (dt: number, visible: boolean) => {
    if (!visible) return;
    const v = app.lenis?.velocity ?? 0;
    tracks.forEach((t, i) => {
      const dir = i ? -1 : 1;
      const w = widths[i];
      off[i] = (off[i] + dir * (dt * 60 + v * 0.6) + w) % w;
      t.style.transform = `translate3d(${-off[i]}px,0,0) skewX(${Math.max(-12, Math.min(12, -v * 0.25))}deg)`;
    });
  };
}

// ---------------- THE CRATE ----------------
const ARM_REST = 0, ARM_PLAY = 21, ARM_SWEEP = 11;

export function initCrate() {
  const ring = $('#ring'), wrap = $('#ringWrap');
  const N = beats.length, step = 360 / N;
  ring.innerHTML = beats.map((b, i) => `
    <li class="disc" data-i="${i}" style="--disc-hue:${b.hue}">
      <button aria-label="Load ${b.title}, ${b.bpm} BPM, key ${b.key}">
        <span class="lbl"><b>${b.title}</b><small><span>${b.bpm}</span><i></i><span>${b.key}</span></small></span>
      </button>
    </li>`).join('');
  const discs = $$('.disc', ring);
  let sel = 0, rot = 0, vel = 0, target: number | null = 0, dragging = false, moved = 0, lastX = 0;
  const radius = () => (discs[0].offsetWidth || 210) * 1.75;

  const roTitle = $('#roTitle'), roBpm = $('#roBpm'), roKey = $('#roKey'), roIdx = $('#roIdx'), roPlay = $('#roPlay');
  const roWave = $<HTMLCanvasElement>('#roWave');
  const tt = $('#tt'), rec = $('#ttRec'), arm = $('#ttArm'), lblT = $('#ttLblT'), lblS = $('#ttLblS');

  // turntable state
  const deck = { loaded: -1, arm: ARM_REST, spin: 0, speed: 0, busy: false };
  let queued: number | null = null;
  const setArm = (deg: number) => { deck.arm = deg; arm.style.transform = `rotate(${deg}deg)`; };
  const putRecord = (i: number) => {
    deck.loaded = i;
    lblT.textContent = beats[i].title;
    lblS.innerHTML = `<span>${beats[i].bpm}</span><i></i><span>${beats[i].key}</span>`;
    // the record wears its own colour the moment it lands (the site's colour follows when the beat starts)
    rec.style.setProperty('--disc-hue', String(beats[i].hue));
    discs.forEach((d, j) => d.classList.toggle('loaded', j === i));
    gsap.set(rec, { opacity: 1, x: 0, scale: 1 });
  };
  gsap.set(rec, { opacity: 0 });

  const select = (i: number) => {
    sel = (i + N) % N;
    const b = beats[sel];
    scramble(roTitle, b.title);
    roIdx.textContent = `${String(sel + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    const o = { v: Number(roBpm.textContent) || 0 };
    gsap.to(o, { v: b.bpm, duration: 0.6, ease: 'power2.out', onUpdate: () => (roBpm.textContent = String(Math.round(o.v))) });
    roKey.textContent = b.key;
    discs.forEach((d, j) => d.classList.toggle('active', j === sel));
    target = -sel * step;
    while (target - rot > 180) target -= 360;
    while (target - rot < -180) target += 360;
  };

  /**
   * Load sequence, timed to the "vinyl track loading" sample (1.6s, thud at 0.6s):
   * old record tape-stops, the arm lifts and it slides off → new record flies from the ring and lands
   * on the thud → arm swings in on the tail → the beat tape-starts only once the sample has finished.
   */
  const LAND = 0.6, SAMPLE = 1.6;
  const loadAndPlay = (i: number) => {
    i = (i + N) % N;
    if (deck.busy) { queued = i; return; }
    deck.busy = true;
    select(i);
    const b = beats[i];
    const done = () => {
      deck.busy = false;
      if (queued !== null && queued !== i) { const q = queued; queued = null; loadAndPlay(q); } else queued = null;
    };
    const onScreen = (() => { const r = tt.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; })();
    if (!onScreen || app.isStatic) {
      const go = () => { putRecord(i); setArm(ARM_PLAY); playBeat(b); done(); };
      if (engine.playing) engine.pause(go); else go();
      return;
    }
    const tl = gsap.timeline({ onComplete: done });
    let load = 0;
    if (deck.loaded >= 0) {
      const wasPlaying = engine.playing;
      if (wasPlaying) engine.pause();
      const a0 = deck.arm, lift = { p: 0 };
      tl.to(lift, { p: 1, duration: 0.4, ease: 'power2.inOut', onUpdate: () => setArm(a0 + (ARM_REST - a0) * lift.p) }, 0)
        .to(rec, { x: -70, opacity: 0, scale: 0.92, duration: 0.35, ease: 'power2.in' }, 0.25);
      load = wasPlaying ? 0.8 : 0.6;
    }
    tl.add(() => {
      engine.vinylLoad();
      const from = discs[i].querySelector('button')!.getBoundingClientRect();
      gsap.set(rec, { x: 0, scale: 1, opacity: 0 });
      const to = rec.getBoundingClientRect();
      const fly = document.createElement('div');
      fly.className = 'tt-rec tt-fly';
      fly.innerHTML = `<span class="lbl"><b>${b.title}</b><small><span>${b.bpm}</span><i></i><span>${b.key}</span></small></span>`;
      fly.style.setProperty('--disc-hue', String(b.hue));
      Object.assign(fly.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px` });
      const land = () => {
        putRecord(i);
        fly.remove();
        discs[i].classList.remove('lifted');
        gsap.fromTo(rec, { scale: 1.05 }, { scale: 1, duration: 0.35, ease: 'back.out(3)' });
      };
      if (app.touch) {
        // Phones scroll on their own (momentum, toolbars sliding), so the deck can move mid-flight: the record
        // follows the deck's live position every frame, and starts from where its sleeve sits on the page.
        // If the deck has been scrolled out of view, the record simply drops onto it.
        const deckSeen = to.bottom > 40 && to.top < innerHeight - 40;
        if (!deckSeen) { fly.remove(); land(); return; }
        const fromTop = from.top + scrollY;
        document.body.appendChild(fly);
        discs[i].classList.add('lifted');
        const ease = gsap.parseEase('power3.inOut');
        const prog = { p: 0 };
        gsap.to(prog, {
          p: 1, duration: LAND, ease: 'none',
          onUpdate: () => {
            const t = rec.getBoundingClientRect(), k = ease(prog.p), top = fromTop - scrollY;
            gsap.set(fly, {
              left: from.left + (t.left - from.left) * k, top: top + (t.top - top) * k,
              width: from.width + (t.width - from.width) * k, height: from.height + (t.height - from.height) * k,
              rotation: 300 * k, y: -44 * Math.sin(Math.PI * prog.p),
            });
          },
          onComplete: land,
        });
        return;
      }
      document.body.appendChild(fly);
      discs[i].classList.add('lifted');
      gsap.timeline()
        .to(fly, { left: to.left, top: to.top, width: to.width, height: to.height, rotation: 300, duration: LAND, ease: 'power3.inOut' })
        .to(fly, { y: -44, duration: LAND / 2, ease: 'power2.out' }, 0)
        .to(fly, { y: 0, duration: LAND / 2, ease: 'power2.in' }, LAND / 2)
        .add(land);
    }, load);
    const swing = { p: 0 };
    tl.to(swing, { p: 1, duration: 0.6, ease: 'power2.inOut', onUpdate: () => setArm(ARM_REST + (ARM_PLAY - ARM_REST) * swing.p) }, load + 0.8);
    tl.add(() => playBeat(b), load + SAMPLE);
  };

  const isMine = (i: number) => engine.current?.id === beats[i].id;
  const syncUI = () => {
    const on = isMine(sel) && engine.playing;
    roPlay.classList.toggle('is-playing', on);
    roPlay.querySelector('span')!.textContent = on ? 'PAUSE' : 'PLAY';
    discs.forEach((d, i) => d.classList.toggle('active', i === sel));
    tt.classList.toggle('on', engine.playing && engine.current?.kind === 'beat');
    // a beat started elsewhere (the gate, the player): mirror it on the deck without the fly-in
    const cur = engine.current;
    if (cur?.kind === 'beat' && !deck.busy) {
      const ci = beats.findIndex((b) => b.id === cur.id);
      if (ci >= 0 && ci !== deck.loaded) { putRecord(ci); setArm(ARM_PLAY); select(ci); }
    }
  };
  engine.on(syncUI);
  engine.onEnded((info) => {
    if (info.kind !== 'beat') return;
    const i = beats.findIndex((b) => b.id === info.id);
    loadAndPlay(i + 1);
  });

  roPlay.addEventListener('click', () => {
    if (isMine(sel)) engine.toggle();
    else loadAndPlay(sel);
  });
  roWave.addEventListener('click', (e) => {
    const r = roWave.getBoundingClientRect();
    if (isMine(sel)) engine.seek((e.clientX - r.left) / r.width);
    else loadAndPlay(sel);
  });

  discs.forEach((d, i) => {
    const btn = d.querySelector('button')!;
    btn.addEventListener('click', (e) => { if (moved > 6) { e.preventDefault(); return; } loadAndPlay(i); });
  });

  wrap.addEventListener('pointerdown', (e) => { dragging = true; moved = 0; lastX = e.clientX; vel = 0; target = null; });
  addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx);
    rot += dx * 0.22; vel = dx * 0.22;
  });
  addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    if (moved > 6) {
      const land = Math.round((rot + vel * 12) / step) * step;
      target = land;
      select(((Math.round(-land / step) % N) + N) % N);
    }
  });

  const browse = (dir: number) => { select(sel + dir); engine.click(1 + dir * 0.08); };
  $('#ringPrev').addEventListener('click', () => browse(-1));
  $('#ringNext').addEventListener('click', () => browse(1));
  $('.ring-nav').addEventListener('pointerdown', (e) => e.stopPropagation());
  let wheelT = 0;
  wrap.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
    e.preventDefault();
    target = null;
    rot -= e.deltaX * 0.12;
    clearTimeout(wheelT);
    wheelT = window.setTimeout(() => { const land = Math.round(rot / step) * step; target = land; select(((Math.round(-land / step) % N) + N) % N); }, 140);
  }, { passive: false });
  wrap.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); browse(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); browse(1); }
  });

  select(0);
  syncUI();
  return (dt: number, visible: boolean) => {
    if (!visible) return;
    if (target !== null) rot += (target - rot) * Math.min(1, dt * 5);
    // platter: 33⅓ rpm when this deck is playing, spin up / down otherwise
    const spinning = deck.loaded >= 0 && isMine(deck.loaded) && engine.playing;
    deck.speed += ((spinning ? 200 : 0) - deck.speed) * Math.min(1, dt * (spinning ? 3 : 1.6));
    deck.spin = (deck.spin + deck.speed * dt) % 360;
    rec.style.setProperty('--spin', `${deck.spin}deg`);
    if (spinning && !deck.busy) setArm(ARM_PLAY + engine.progress * ARM_SWEEP);

    const b = beats[sel];
    drawPeaks(roWave, b.peaks, isMine(sel) ? engine.progress : 0, accentCss(), isMine(sel) ? engine.levels.bass : 0);
    if (app.isStatic) return;
    ring.style.transform = `rotateX(-10deg) rotateY(${rot}deg)`;
    const R = radius();
    discs.forEach((d, i) => {
      const a = i * step;
      d.style.transform = `rotateY(${a}deg) translateZ(${R}px)`;
      const rel = (((a + rot) % 360) + 540) % 360 - 180;
      d.style.opacity = d.classList.contains('lifted') ? '0' : String(Math.max(0.08, 1 - Math.abs(rel) / 150));
    });
  };
}

// ---------------- SELECTED WORK ----------------
export function initWork() {
  const track = $('#workTrack');
  track.insertAdjacentHTML('beforeend', work.map((w, i) => `
    <article class="wcard">
      <a class="wcard-art" href="${w.url}" target="_blank" rel="noopener" data-cursor="Play on Spotify">
        <img src="${img(`art/${w.art}`, 640)}" alt="${w.title} cover art" width="640" height="640" loading="lazy" />
      </a>
      <div class="wcard-info">
        <span class="wcard-idx mono">${String(i + 1).padStart(2, '0')} / ${String(work.length).padStart(2, '0')}</span>
        <h3>${w.title}</h3>
        <p class="artist">${w.artist}</p>
        <p class="credit mono">${w.credit}</p>
        <div class="plays"><b data-plays="${w.plays}">${w.playsLabel}</b><span class="mono">Spotify plays</span></div>
        <a class="btn-ghost mono" href="${w.url}" target="_blank" rel="noopener" data-cursor="Listen">Spotify ↗</a>
      </div>
    </article>`).join(''));

  // liquid ripples that live around the cursor while it is over the artwork
  if (app.world && !app.touch) {
    $$('.wcard-art', track).forEach((a, i) => {
      const p = app.world!.addPlane(a, 'liquid', img(`art/${work[i].art}`, 640), 1);
      p.u.uReveal.value = 1;
    });
  }

  if (app.isStatic) return;

  // Each text column shrinks to its widest visible line, so the space from any text to the next artwork
  // is exactly the track gap: the same gap that follows FEATURED TRACKS. (CSS alone sizes a wrapped block
  // to its max-width, which left 150–200px of invisible slack after some cards.)
  $$<HTMLElement>('[data-plays]', track).forEach((b) => { b.style.minWidth = `calc(${b.textContent!.length} * (1ch - 0.05em))`; });
  const infos = $$<HTMLElement>('.wcard-info', track);
  const fit = () => {
    infos.forEach((info) => (info.style.width = ''));
    if (matchMedia('(max-width: 900px)').matches) return;
    infos.forEach((info) => {
      const left = info.getBoundingClientRect().left;
      let right = left;
      const walk = document.createTreeWalker(info, NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const n = walk.currentNode;
        if (!n.textContent!.trim()) continue;
        const range = document.createRange();
        range.selectNodeContents(n);
        for (const r of range.getClientRects()) right = Math.max(right, r.right);
      }
      $$<HTMLElement>('[data-plays], .btn-ghost', info).forEach((el) => (right = Math.max(right, el.getBoundingClientRect().right)));
      info.style.width = `${Math.ceil(right - left)}px`;
    });
  };
  fit();
  ScrollTrigger.addEventListener('refreshInit', fit);
  document.fonts.ready.then(() => ScrollTrigger.refresh());

  // Desktop: pinned horizontal track. Phones: a plain vertical list (no tall empty pin, nothing squeezed
  // into one screen). gsap.matchMedia swaps cleanly between the two if the window crosses 900px.
  const dist = () => track.scrollWidth - innerWidth;
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    const tween = gsap.to(track, {
      x: () => -dist(), ease: 'none',
      scrollTrigger: { trigger: '#work', pin: true, scrub: 0.8, start: 'top top', end: () => `+=${dist()}`, invalidateOnRefresh: true },
    });
    motion(tween);
  });
  mm.add('(max-width: 900px)', () => motion());

  function motion(tween?: gsap.core.Animation) {
  $$('[data-plays]', track).forEach((b) => {
    const to = Number(b.dataset.plays);
    const o = { v: 0 };
    const roll = () => {
      gsap.killTweensOf(o);
      o.v = 0;
      b.classList.remove('rolled');
      gsap.to(o, {
        v: to, duration: 2.2, ease: 'expo.out',
        onUpdate: () => (b.textContent = fmtPlays(o.v)),
        onComplete: () => { b.textContent = fmtPlays(to); b.classList.add('rolled'); },
      });
    };
    // rolls each time the number slides into view, in either direction
    ScrollTrigger.create(tween
      ? { trigger: b, containerAnimation: tween, start: 'left 92%', end: 'right 0%', onEnter: roll, onEnterBack: roll }
      : { trigger: b, start: 'top 92%', end: 'bottom 0%', onEnter: roll, onEnterBack: roll });
    b.textContent = '0';
  });
  $$('.wcard', track).forEach((c) => {
    const h = c.querySelector('h3');
    gsap.from(h, { yPercent: 40, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: tween ? { trigger: c, containerAnimation: tween, start: 'left 75%' } : { trigger: h, start: 'top 90%' } });
  });
  }
}

// ---------------- INDUSTRY ----------------
export function initIndustry() {
  const map: Record<string, string> = {
    'netflix-company': industry.netflix.company, 'netflix-project': industry.netflix.project, 'netflix-role': industry.netflix.role,
    'netflix-text': industry.netflix.text, 'suno-period': industry.suno.period, 'suno-company': industry.suno.company,
    'suno-role': industry.suno.role, 'suno-text': industry.suno.text,
  };
  $$('[data-k]').forEach((el) => {
    const k = el.dataset.k!;
    if (k === 'netflix-url') (el as HTMLAnchorElement).href = industry.netflix.url;
    else el.textContent = map[k];
  });
  if (!app.isStatic) {
    gsap.from('.ind > :not(canvas)', { y: 40, opacity: 0, stagger: 0.06, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: '.ind-grid', start: 'top 70%' } });
  }
  const c = $<HTMLCanvasElement>('#sunoWave');
  const g = c.getContext('2d')!;
  let t = 0;
  return (dt: number, visible: boolean) => {
    if (!visible) return;
    t += dt;
    const dpr = Math.min(devicePixelRatio, 1.5);
    const w = c.clientWidth, h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const L = engine.levels, wv = engine.wave;
    const acc = accentCss();
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      g.strokeStyle = k === 4 ? acc : `rgba(237,234,228,${0.05 + k * 0.012})`;
      g.lineWidth = k === 4 ? 2 : 1;
      for (let x = 0; x <= w; x += 6) {
        const u = x / w;
        const live = wv ? (wv[Math.floor(u * (wv.length - 1))] - 128) / 128 : 0;
        const env = Math.sin(u * Math.PI);
        const y = h * 0.36 + (k - 4) * 14 + env * (Math.sin(u * 9 + t * (1 + k * 0.15)) * (14 + L.bass * 60) + live * 90 * (k === 4 ? 1 : 0.3));
        x ? g.lineTo(x, y) : g.moveTo(x, y);
      }
      g.stroke();
    }
  };
}
