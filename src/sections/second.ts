// Chapters 05–10: Live, Releases, Sound Palette, Services, Gallery, Contact
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Matter from 'matter-js';
import { engine } from '../audio/engine';
import { gallery, genres, img, live, links, releases, services } from '../content';
import { app, $, $$, setMood } from '../state';
import { scramble } from './first';

// ---------------- LIVE ----------------
export function initLive() {
  const list = $('#liveList');
  list.innerHTML = live.map((s, i) => `
    <article class="live-item" data-i="${i}">
      <figure data-cursor="Feel it"><img src="${img(`misc/${s.img}`, 1920)}" alt="Dilliboy performing at ${s.name}" loading="lazy" /></figure>
      <div class="live-copy">
        <p class="mono"><span>${s.year}</span><span>${s.place}</span></p>
        <h3>${s.name}</h3>
        <p>${s.text}</p>
        <button class="btn-pill" data-yt="${s.youtube}" data-cursor="Watch"><i class="ico-play"></i><span>WATCH THE SET</span></button>
      </div>
    </article>`).join('');

  const ratios: Record<string, number> = { wreckfest: 3193 / 2129, yaksha: 4000 / 6000 };
  $$('.live-item', list).forEach((item, i) => {
    const fig = item.querySelector('figure')!;
    if (app.world && !app.touch) {
      const p = app.world.addPlane(fig, 'stage', img(`misc/${live[i].img}`, 1920), ratios[live[i].img]);
      gsap.to(p.u.uReveal, { value: 1, duration: 1.4, ease: 'power4.inOut', scrollTrigger: { trigger: item, start: 'top 75%' } });
      gsap.fromTo(p.u.uZoom, { value: 1.25 }, { value: 1, ease: 'none', scrollTrigger: { trigger: item, start: 'top bottom', end: 'bottom top', scrub: true } });
      // one soft stage-light flash the first time each show arrives, nothing full-screen
      ScrollTrigger.create({
        trigger: item, start: 'top 60%', once: true,
        onEnter: () => {
          gsap.timeline().to(p.u.uStrobe, { value: 0.35, duration: 0.08 }).to(p.u.uStrobe, { value: 0, duration: 0.9, ease: 'power2.out' });
        },
      });
    }
    else if (!app.isStatic) {
      const im = fig.querySelector('img')!;
      gsap.fromTo(fig, { clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0% 0)', duration: 1.3, ease: 'power4.inOut', scrollTrigger: { trigger: fig, start: 'top 85%' } });
      gsap.fromTo(im, { scale: 1.18 }, { scale: 1, ease: 'none', scrollTrigger: { trigger: fig, start: 'top bottom', end: 'bottom top', scrub: true } });
    }
    const h3 = item.querySelector('h3');
    const phone = innerWidth <= 900;
    if (!app.isStatic) gsap.from(h3, { yPercent: 60, opacity: 0, duration: 1.2, ease: 'power4.out', scrollTrigger: phone ? { trigger: h3, start: 'top 92%' } : { trigger: item, start: 'top 55%' } });
  });

  const modal = $('#videoModal'), frame = $('#videoFrame');
  let resume = false;
  const close = () => {
    modal.hidden = true; frame.innerHTML = '';
    app.lenis?.start();
    if (resume) engine.toggle();
  };
  list.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-yt]');
    if (!b) return;
    resume = engine.playing;
    if (resume) engine.pause();
    frame.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${b.dataset.yt}?autoplay=1&rel=0" title="Live performance video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe>`;
    modal.hidden = false;
    app.lenis?.stop();
    $('#videoClose').focus();
  });
  $('#videoClose').addEventListener('click', close);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) close(); });
}

// ---------------- RELEASES ----------------
export function initReleases() {
  const stack = $('#relStack');
  stack.innerHTML = releases.map((r, i) => `
    <div class="rel-card" data-i="${i}"><a href="${r.url}" target="_blank" rel="noopener" data-cursor="Spotify ↗" aria-label="${r.title} on Spotify">
      <img src="${img(`art/${r.art}`, 640)}" alt="${r.title} cover art" width="640" height="640" loading="lazy" /></a></div>`).join('');
  const cards = $$('.rel-card', stack);
  const idx = $('#relIdx'), title = $('#relTitle'), credit = $('#relCredit'), link = $<HTMLAnchorElement>('#relLink');
  let cur = -1;
  const show = (i: number) => {
    if (i === cur) return;
    cur = i;
    const r = releases[i];
    idx.textContent = `${String(i + 1).padStart(2, '0')} / ${String(releases.length).padStart(2, '0')}`;
    scramble(title, r.title.toUpperCase(), 0.5);
    credit.textContent = r.credit;
    link.href = r.url;
    engine.click(0.7 + i * 0.1);
  };
  show(0);
  title.textContent = releases[0].title.toUpperCase();
  const layout = (p: number) => {
    cards.forEach((c, i) => {
      const d = i - p;
      let tf: string, op = 1;
      if (d < 0) {
        const t = Math.min(1, -d);
        // phones stack the copy above the covers, so outgoing covers leave downward there
        tf = innerWidth <= 900
          ? `translate3d(${t * -115}%, ${t * 6}%, 0) rotateZ(${t * -10}deg)`
          : `translate3d(${t * -30}%, ${t * -90}%, ${t * 260}px) rotateX(${t * 38}deg) rotateZ(${t * -14}deg)`;
        op = 1 - t;
      } else if (innerWidth <= 900) {
        tf = `translate3d(0, ${Math.min(d, 2) * -7}%, ${d * -90}px)`;
        op = d < 2.5 ? Math.max(0, 1 - d * 0.32) : 0;
      } else {
        tf = `translate3d(${d * 7}%, ${d * -7}%, ${d * -150}px) rotateZ(${d * 4}deg)`;
        op = Math.max(0, 1 - d * 0.28);
      }
      c.style.transform = tf;
      c.style.opacity = String(op);
      c.style.zIndex = String(100 - Math.round(d * 10));
      c.style.pointerEvents = Math.abs(d) < 0.5 ? 'auto' : 'none';
    });
    show(Math.min(releases.length - 1, Math.max(0, Math.round(p))));
  };
  layout(0);
  if (app.isStatic) return;
  ScrollTrigger.create({
    trigger: '#releases', pin: true, start: 'top top', end: () => `+=${innerHeight * 2.4}`, scrub: 0.6,
    onUpdate: (s) => layout(s.progress * (releases.length - 1)),
  });
}

// ---------------- SOUND PALETTE ----------------
export function initPalette() {
  const field = $('#palField');
  const now = $('#palNow');
  const { Engine, Bodies, Body, Composite } = Matter;
  const eng = Engine.create({ gravity: { x: 0, y: 0 } });
  let W = field.clientWidth, H = field.clientHeight;
  const small = W < 700;
  const orbs = genres.map((gnr, i) => {
    const el = document.createElement('button');
    el.className = 'orb';
    el.textContent = gnr.name;
    el.setAttribute('aria-label', `Play ${gnr.name} loop`);
    el.setAttribute('aria-pressed', 'false');
    const r = (small ? 30 : 46) + gnr.name.length * (small ? 1.3 : 2.2) + (i % 3) * (small ? 3 : 6);
    el.style.width = el.style.height = `${r * 2}px`;
    if (small) el.style.fontSize = '10.5px';
    field.appendChild(el);
    const body = Bodies.circle(r + Math.random() * (W - 2 * r), r + Math.random() * (H - 2 * r), r, { restitution: 0.92, frictionAir: 0.018, friction: 0, density: 0.002 });
    Composite.add(eng.world, body);
    return { el, body, r, gnr };
  });
  let walls: Matter.Body[] = [];
  const buildWalls = () => {
    Composite.remove(eng.world, walls);
    W = field.clientWidth; H = field.clientHeight;
    const T = 200;
    walls = [
      Bodies.rectangle(W / 2, -T / 2, W * 2, T, { isStatic: true }), Bodies.rectangle(W / 2, H + T / 2, W * 2, T, { isStatic: true }),
      Bodies.rectangle(-T / 2, H / 2, T, H * 2, { isStatic: true }), Bodies.rectangle(W + T / 2, H / 2, T, H * 2, { isStatic: true }),
    ];
    Composite.add(eng.world, walls);
  };
  buildWalls();
  addEventListener('resize', () => { buildWalls(); orbs.forEach((o) => Body.setPosition(o.body, { x: Math.min(W - o.r, o.body.position.x), y: Math.min(H - o.r, o.body.position.y) })); });

  let active: (typeof orbs)[number] | null = null;
  const setActive = (o: typeof active) => {
    orbs.forEach((x) => { x.el.classList.toggle('on', x === o); x.el.setAttribute('aria-pressed', String(x === o)); });
    active = o;
  };
  const toggleOrb = (o: (typeof orbs)[number]) => {
    if (active === o && engine.current?.id === `g-${o.gnr.id}`) {
      engine.toggle();
      return;
    }
    setActive(o);
    engine.play({ kind: 'genre', id: `g-${o.gnr.id}`, title: o.gnr.name, hue: o.gnr.mood.hue, peaks: o.gnr.peaks, kicks: o.gnr.kicks, duration: o.gnr.duration }, o.gnr.src, { loop: true });
    setMood(o.gnr.mood);
    now.textContent = `NOW PLAYING · ${o.gnr.name.toUpperCase()} · THE WORLD IS LISTENING`;
    const c = { x: o.body.position.x, y: o.body.position.y };
    orbs.forEach((x) => {
      if (x === o) return;
      const dx = x.body.position.x - c.x, dy = x.body.position.y - c.y, d = Math.hypot(dx, dy) || 1;
      Body.setVelocity(x.body, { x: (dx / d) * 14 * (200 / (d + 100)), y: (dy / d) * 14 * (200 / (d + 100)) });
    });
  };
  engine.on(() => {
    if (active && engine.current?.id !== `g-${active.gnr.id}`) { setActive(null); now.textContent = '24 GENRES · NOTHING PLAYING'; }
    if (active) active.el.classList.toggle('on', engine.playing);
  });

  // drag & throw with our own pointer handling so page scroll keeps working on touch
  let drag: { o: (typeof orbs)[number]; px: number; py: number; moved: number; id: number; vx: number; vy: number } | null = null;
  orbs.forEach((o) => {
    o.el.addEventListener('pointerdown', (e) => {
      o.el.setPointerCapture(e.pointerId);
      drag = { o, px: e.clientX, py: e.clientY, moved: 0, id: e.pointerId, vx: 0, vy: 0 };
      Body.setStatic(o.body, false);
    });
    o.el.addEventListener('pointermove', (e) => {
      if (!drag || drag.o !== o) return;
      const dx = e.clientX - drag.px, dy = e.clientY - drag.py;
      drag.px = e.clientX; drag.py = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      drag.vx = dx; drag.vy = dy;
      Body.setPosition(o.body, { x: o.body.position.x + dx, y: o.body.position.y + dy });
      Body.setVelocity(o.body, { x: 0, y: 0 });
    });
    const end = () => {
      if (!drag || drag.o !== o) return;
      if (drag.moved < 6) toggleOrb(o);
      else { Body.setVelocity(o.body, { x: drag.vx * 0.9, y: drag.vy * 0.9 }); engine.click(0.5); }
      drag = null;
    };
    o.el.addEventListener('pointerup', end);
    o.el.addEventListener('pointercancel', end);
    o.el.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleOrb(o); } });
  });

  let t = 0;
  let lastKick = 0;
  return (dt: number, visible: boolean) => {
    if (!visible) return;
    t += dt;
    const L = engine.levels;
    for (const o of orbs) {
      // gentle float + soft pull to centre
      const b = o.body;
      const fx = (Math.sin(t * 0.7 + b.id) * 0.00008 + (W / 2 - b.position.x) * 0.0000003) * b.mass;
      const fy = (Math.cos(t * 0.6 + b.id * 1.7) * 0.00008 + (H / 2 - b.position.y) * 0.0000003) * b.mass;
      Body.applyForce(b, b.position, { x: fx, y: fy });
    }
    if (active && L.kick > 0.95 && t - lastKick > 0.2) {
      lastKick = t;
      const c = active.body.position;
      for (const o of orbs) {
        if (o === active) continue;
        const dx = o.body.position.x - c.x, dy = o.body.position.y - c.y, d = Math.hypot(dx, dy) || 1;
        if (d < 340) Body.applyForce(o.body, o.body.position, { x: (dx / d) * 0.012 * o.body.mass, y: (dy / d) * 0.012 * o.body.mass });
      }
    }
    Engine.update(eng, Math.min(dt, 1 / 30) * 1000);
    for (const o of orbs) {
      const s = o === active ? 1 + L.bass * 0.18 : 1;
      o.el.style.transform = `translate3d(${o.body.position.x - o.r}px, ${o.body.position.y - o.r}px, 0) rotate(${o.body.angle}rad) scale(${s})`;
    }
  };
}

// ---------------- SERVICES ----------------
export function initServices() {
  const list = $('#svcList');
  list.innerHTML = services.map((s, i) => `
    <li class="svc" tabindex="0">
      <span class="svc-idx mono">${String(i + 1).padStart(2, '0')}</span>
      <div class="svc-title"><h3>${s.title}</h3><span class="svc-fill" aria-hidden="true">${s.title}</span></div>
      <p class="svc-text">${s.text}</p>
      <span class="svc-go" aria-hidden="true">↗</span>
    </li>`).join('');

  if (!app.isStatic) gsap.from('.svc-title > *, .svc-idx, .svc-text', { yPercent: 105, opacity: 0, stagger: 0.04, duration: 1, ease: 'power4.out', scrollTrigger: { trigger: list, start: 'top 80%', once: true } });
}

// ---------------- GALLERY ----------------
export function initGallery() {
  const cam = $('#galCam');
  const N = gallery.length, GAP = 900;
  cam.innerHTML = gallery.map((g) => `
    <button class="gal-item" data-n="${String(g.n).padStart(2, '0')}" data-i="${g.n - 1}" aria-label="Open gallery image ${g.n}" data-cursor="Open">
      <img src="${img(`gallery/g${g.n}`, 960)}" alt="Dilliboy gallery image ${g.n}" loading="lazy" />
    </button>`).join('');
  const items = $$('.gal-item', cam);
  const place = () => {
    const vw = innerWidth, vh = innerHeight;
    const base = Math.min(vw * (vw < 700 ? 0.62 : 0.26), 460);
    items.forEach((el, i) => {
      const r = gallery[i].ratio;
      const w = r > 1 ? base * 0.82 : base * 1.25;
      el.style.width = `${w}px`;
      el.style.height = `${w * r}px`;
      el.style.left = `${-w / 2}px`;
      el.style.top = `${(-w * r) / 2}px`;
      const a = i * 2.4;
      el.dataset.x = String(Math.cos(a) * vw * (vw < 700 ? 0.14 : 0.24));
      el.dataset.y = String(Math.sin(a) * vh * 0.2);
    });
  };
  if (!app.isStatic) { place(); addEventListener('resize', place); }
  let progress = 0;
  const update = () => {
    const camZ = progress * (N * GAP + 400);
    items.forEach((el, i) => {
      const z = -i * GAP - 600 + camZ;
      const op = z > 500 ? 0 : z > 250 ? 1 - (z - 250) / 250 : z < -6500 ? 0 : z < -4500 ? (z + 6500) / 2000 : 1;
      el.style.transform = `translate3d(${el.dataset.x}px, ${el.dataset.y}px, ${Math.min(z, 600)}px)`;
      el.style.opacity = String(op);
      el.style.visibility = op <= 0.01 ? 'hidden' : 'visible';
    });
  };

  // lightbox
  const lb = $('#lightbox'), lbImg = $<HTMLImageElement>('#lbImg'), count = $('#lbCount');
  let cur = 0;
  const open = (i: number) => {
    cur = (i + N) % N;
    lbImg.classList.remove('clear');
    lbImg.src = img(`gallery/g${cur + 1}`, 1920);
    lbImg.alt = `Dilliboy gallery image ${cur + 1}`;
    count.textContent = `${String(cur + 1).padStart(2, '0')} / ${N}`;
    lb.hidden = false;
    app.lenis?.stop();
    engine.click(0.9);
    setTimeout(() => lbImg.classList.add('clear'), 350);
  };
  const close = () => { lb.hidden = true; app.lenis?.start(); };
  cam.addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('.gal-item'); if (b) open(Number(b.dataset.i)); });
  $('#lbClose').addEventListener('click', close);
  $('#lbPrev').addEventListener('click', () => open(cur - 1));
  $('#lbNext').addEventListener('click', () => open(cur + 1));
  addEventListener('keydown', (e) => {
    if (lb.hidden) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft') open(cur - 1);
    if (e.key === 'ArrowRight') open(cur + 1);
  });

  if (app.isStatic) return;
  update();
  ScrollTrigger.create({ trigger: '#gallery', start: 'top 300%', once: true, onEnter: () => $$<HTMLImageElement>('img', cam).forEach((im) => (im.loading = 'eager')) });
  ScrollTrigger.create({
    trigger: '#gallery', pin: true, start: 'top top', end: () => `+=${innerHeight * 3.2}`, scrub: 0.8,
    onUpdate: (s) => { progress = s.progress; update(); },
  });
}

// ---------------- CONTACT ----------------
export function initContact() {
  const btn = $('#copyEmail'), note = $('#copyNote');
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(links.email); note.textContent = 'copied ✓ — talk soon'; }
    catch { location.href = `mailto:${links.email}`; }
    engine.blip(1.6); setTimeout(() => engine.blip(2.2), 70);
    setTimeout(() => (note.textContent = 'click to copy'), 2600);
  });
  const clock = $('#clock');
  const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const tick = () => (clock.textContent = `${fmt.format(new Date())} IST · NEW DELHI`);
  tick(); setInterval(tick, 1000);

  // two crossing tapes of type running at a steady speed
  const phrase = (t: string) => Array(6).fill(`<span>${t}</span>`).join('');
  const tA = $('#tapeA'), tB = $('#tapeB');
  tA.innerHTML = phrase("LET'S CREATE TOGETHER");
  tB.innerHTML = phrase('MUSIC · SOUND · CULTURE · DELHI');
  const badge = $('.badge-ring');
  const off = [0, 0];
  const widths = [tA, tB].map((t) => t.scrollWidth / 6);
  const ro = new ResizeObserver(() => [tA, tB].forEach((t, i) => (widths[i] = t.scrollWidth / 6)));
  [tA, tB].forEach((t) => ro.observe(t));
  let rot = 0;
  if (!app.isStatic) gsap.from('.tape', { xPercent: (i: number) => (i ? 40 : -40), opacity: 0, duration: 1.4, ease: 'power4.out', stagger: 0.1, scrollTrigger: { trigger: '.tapes', start: 'top 85%', once: true } });
  return (dt: number, visible: boolean) => {
    if (!visible) return;
    const L = engine.levels;
    // the tapes just run at a steady speed
    [tA, tB].forEach((t, i) => {
      const w = widths[i];
      off[i] = (off[i] + (i ? -1 : 1) * 70 * dt + w * 10) % w;
      t.style.transform = `translate3d(${-off[i]}px, 0, 0)`;
    });
    rot = (rot + dt * (24 + L.bass * 120)) % 360;
    badge.style.transform = `rotate(${rot}deg) scale(${1 + L.kick * 0.06})`;
  };
}

