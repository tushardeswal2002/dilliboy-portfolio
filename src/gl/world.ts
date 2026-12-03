import * as THREE from 'three';
import gsap from 'gsap';
import { engine } from '../audio/engine';
import { imageShape, shape, textShape, type ShapeName } from './shapes';
import * as S from './shaders';
import type { Mood } from '../content';

/** glow = particle brightness for that formation; kickGlow = how much a kick brightens it. */
type ShapeCfg = { spin: number; wave: number; flow: number; mouse: number; noise: number; glow: number; kickGlow: number };
const C = (spin: number, wave: number, flow: number, mouse: number, glow: number, noise = 1, kickGlow = 0.35): ShapeCfg => ({ spin, wave, flow, mouse, noise, glow, kickGlow });
const CFG: Record<string, ShapeCfg> = {
  singularity: C(0, 0, 0, 0, 1),
  text: C(0, 0, 0, 1, 1, 0.3, 0.8),
  orb: C(0.12, 0, 0, 0.5, 0.5),
  ring: C(0.1, 0, 0, 0.4, 0.6),
  wave: C(0, 1, 0, 0.5, 0.55),
  scatter: C(0, 0, 0.55, 0.4, 0.6),
  helix: C(0.25, 0, 0, 0.4, 0.5),
  galaxy: C(0.06, 0, 0, 0.5, 0.5),
  tunnel: C(0, 0, 1, 0.3, 0.6),
  floor: C(0, 1, 0, 0.3, 0.55),
  dot: C(0, 0, 0, 0, 1),
  reel: C(0, 0, 0, 0.6, 0.85, 0.12, 0.6),
};
const cfgFor = (name: string) => CFG[name.startsWith('reel-') ? 'reel' : name] ?? CFG.galaxy;

export type PlaneKind = 'halftone' | 'stage' | 'liquid';

class DomPlane {
  mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  hover = 0;
  hoverTarget = 0;
  mouse = new THREE.Vector2(0.5, 0.5);
  constructor(public el: HTMLElement, kind: PlaneKind, tex: THREE.Texture, aspect: number, shared: Record<string, THREE.IUniform>) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: S.planeVert,
      fragmentShader: kind === 'halftone' ? S.halftoneFrag : kind === 'liquid' ? S.liquidFrag : S.stageFrag,
      transparent: true,
      uniforms: {
        tMap: { value: tex },
        uSize: { value: new THREE.Vector2(1, 1) },
        uImgAspect: { value: aspect },
        uMouse: { value: this.mouse },
        uHover: { value: 0 },
        uReveal: { value: 0 },
        uZoom: { value: 1 },
        uStrobe: { value: 0 },
        ...shared,
      },
    });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    el.addEventListener('pointerenter', () => (this.hoverTarget = 1));
    el.addEventListener('pointerleave', () => (this.hoverTarget = 0));
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      this.mouse.set((e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height);
    });
  }
  get u() { return this.mesh.material.uniforms; }
  sync(vw: number, vh: number, dt: number) {
    const r = this.el.getBoundingClientRect();
    const vis = r.bottom > -50 && r.top < vh + 50 && r.width > 0;
    this.mesh.visible = vis;
    if (!vis) return;
    this.mesh.position.set(r.left + r.width / 2 - vw / 2, vh / 2 - r.top - r.height / 2, 0);
    this.mesh.scale.set(r.width, r.height, 1);
    (this.u.uSize.value as THREE.Vector2).set(r.width, r.height);
    this.hover += (this.hoverTarget - this.hover) * Math.min(1, dt * 6);
    this.u.uHover.value = this.hover;
  }
}

/**
 * Phones: the same shader drawn on a small canvas that lives inside the element itself, so it scrolls with
 * the page natively. (A copy drawn in the full-screen layer trails the text on iOS, which scrolls the page
 * on its own thread before JavaScript can redraw.)
 */
class InlinePlane {
  u: Record<string, THREE.IUniform>;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private visible = false;
  private w = 0;
  private h = 0;
  constructor(private el: HTMLElement, frag: string, tex: THREE.Texture, aspect: number, shared: Record<string, THREE.IUniform>) {
    const canvas = document.createElement('canvas');
    canvas.className = 'gl-inline';
    canvas.setAttribute('aria-hidden', 'true');
    el.appendChild(canvas);
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, powerPreference: 'low-power' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.u = {
      tMap: { value: tex }, uSize: { value: new THREE.Vector2(1, 1) }, uImgAspect: { value: aspect }, uMouse: { value: new THREE.Vector2(0.5, 0.5) },
      uHover: { value: 0 }, uReveal: { value: 0 }, uZoom: { value: 1 }, uStrobe: { value: 0 }, ...shared,
    };
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ vertexShader: S.planeVert, fragmentShader: frag, transparent: true, uniforms: this.u })));
    new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; }, { rootMargin: '120px 0px' }).observe(el);
  }
  render() {
    if (!this.visible) return;
    const w = this.el.clientWidth, h = this.el.clientHeight;
    if (w !== this.w || h !== this.h) { this.w = w; this.h = h; this.renderer.setSize(w, h, false); (this.u.uSize.value as THREE.Vector2).set(w, h); }
    this.renderer.render(this.scene, this.cam);
  }
}

export class World {
  renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private overlay = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);
  private rt: THREE.WebGLRenderTarget;
  private bgScene = new THREE.Scene();
  private postScene = new THREE.Scene();
  private fsCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private posA: THREE.BufferAttribute;
  private seeds: Float32Array;
  private cache = new Map<string, THREE.BufferAttribute>();
  private planes: DomPlane[] = [];
  private inline: InlinePlane[] = [];
  private bgMat: THREE.ShaderMaterial;
  private postMat: THREE.ShaderMaterial;
  private n: number;
  private shapeName: string = 'singularity';
  private cfg = { ...CFG.singularity };
  private anchor: HTMLElement | null = null;
  private anchorFit = 1;
  private fixedFit: number | undefined;
  private reelMesh!: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private reelTex: THREE.Texture[] = [];
  private reelSize: { w: number; h: number }[] = [];
  private reelImgs: HTMLImageElement[] = [];
  private reelBox = { w: 0, h: 0 };
  /** phones: heavy one-off jobs, run one per ~frame so none of them stalls the screen */
  private jobs: (() => void)[] = [];
  /** phones: the swarm has reached its anchor and now tracks it exactly (eases in whenever the anchor changes) */
  private settled = false;
  /** visible screen height, cached on resize (reading innerHeight every frame can force a layout) */
  private vh = innerHeight;
  private mouseNdc = new THREE.Vector2();
  private mouseIn = 0;
  private mouseWorld = new THREE.Vector3(99, 99, 0);
  // scratch vectors reused every frame, so the render loop allocates nothing
  private _ray = new THREE.Vector3();
  private _target = new THREE.Vector3();
  private _mouseLocal = new THREE.Vector3();
  private accent = new THREE.Color();
  private hue = 340;
  private time = 0;
  private W = 1;
  private H = 1;
  private canvas: HTMLCanvasElement;
  private touch = matchMedia('(pointer: coarse)').matches;
  dpr: number;
  scrollVel = 0;
  mood: Mood = { hue: 340, speed: 1, chaos: 0.3, scan: 0, warm: 0, shake: 0 };
  flash = 0;
  /** how far the hero DILLIBOY has dissolved with scroll (0–1); applies only while the text is formed */
  dissolve = 0;
  private dis = 0;
  /** the swarm is travelling away from the dissolved text: keep it hidden until it has nearly arrived */
  private leavingText = false;
  private hide = 0;
  private _centre = new THREE.Vector3();
  fade = 1;
  /** shared uniforms that every DomPlane reads */
  shared: Record<string, THREE.IUniform> = {
    uTime: { value: 0 }, uBass: { value: 0 }, uKick: { value: 0 }, uVel: { value: 0 }, uAccent: { value: new THREE.Color() },
  };

  constructor(canvas: HTMLCanvasElement, tier: 'high' | 'mid' | 'low') {
    this.canvas = canvas;
    this.n = tier === 'high' ? 60000 : tier === 'mid' ? 34000 : 18000;
    this.dpr = Math.min(window.devicePixelRatio, tier === 'high' ? 1.75 : tier === 'mid' ? 1.4 : 1.1);
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.autoClear = false;
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 100);
    this.camera.position.set(0, 0, 14);
    this.rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });

    // particles
    const geo = new THREE.BufferGeometry();
    this.seeds = new Float32Array(this.n).map(() => Math.random());
    this.posA = new THREE.BufferAttribute(shape('singularity', this.n, 1), 3);
    this.posA.setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.n * 3), 3));
    geo.setAttribute('posA', this.posA);
    geo.setAttribute('posB', this.posA.clone());
    geo.setAttribute('seed', new THREE.BufferAttribute(this.seeds, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 100);
    const pm = new THREE.ShaderMaterial({
      vertexShader: S.particlesVert,
      fragmentShader: S.particlesFrag,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uMorph: { value: 1 }, uBass: { value: 0 }, uHigh: { value: 0 }, uKick: { value: 0 },
        uChaos: { value: 0.3 }, uSpeed: { value: 1 }, uSize: { value: tier === 'low' ? 17 : 14 }, uPixel: { value: this.dpr },
        uWave: { value: 0 }, uFlow: { value: 0 }, uNoise: { value: 1 }, uMouseK: { value: 0 }, uMouse: { value: new THREE.Vector3(99, 99, 0) },
        uAccent: { value: new THREE.Color() }, uBone: { value: new THREE.Color('#EDEAE4') }, uFade: { value: 1 }, uKickGlow: { value: 0.35 }, uAmp: { value: 1 }, uDissolve: { value: 0 }, uHide: { value: 0 },
      },
    });
    this.points = new THREE.Points(geo, pm);
    this.points.renderOrder = 2;
    this.scene.add(this.points);

    // boot reel: a photo plane that sits exactly where its particle portrait forms
    this.reelMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
      vertexShader: S.planeVert, fragmentShader: S.reelFrag, transparent: true, depthWrite: false, depthTest: false,
      uniforms: { tMap: { value: null }, uAmt: { value: 0 }, uSplit: { value: 0 }, uBlur: { value: 0 }, uDir: { value: new THREE.Vector2(1, 0) }, uAccent: { value: new THREE.Color() } },
    }));
    this.reelMesh.renderOrder = 1;
    this.reelMesh.position.z = -0.6;
    this.reelMesh.visible = false;
    this.scene.add(this.reelMesh);

    // background + post
    const quad = new THREE.PlaneGeometry(2, 2);
    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: S.fullscreenVert, fragmentShader: S.bgFrag, depthWrite: false, depthTest: false,
      uniforms: { uTime: { value: 0 }, uBass: { value: 0 }, uWarm: { value: 0 }, uSpeed: { value: 1 }, uAccent: { value: new THREE.Color() }, uRes: { value: new THREE.Vector2() } },
    });
    this.bgScene.add(new THREE.Mesh(quad, this.bgMat));
    this.postMat = new THREE.ShaderMaterial({
      vertexShader: S.fullscreenVert, fragmentShader: S.postFrag, depthWrite: false, depthTest: false,
      uniforms: {
        tDiffuse: { value: this.rt.texture }, uTime: { value: 0 }, uAberr: { value: 0 }, uFlash: { value: 0 }, uScan: { value: 0 },
        uWarm: { value: 0 }, uShake: { value: 0 }, uGrain: { value: 0.075 }, uRes: { value: new THREE.Vector2() },
      },
    });
    this.postScene.add(new THREE.Mesh(quad, this.postMat));

    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return; // a finger scrolling the page must not swing the camera
      this.mouseNdc.set((e.clientX / this.W) * 2 - 1, -(e.clientY / this.H) * 2 + 1);
      if (e.pointerType === 'mouse') this.mouseIn = 1;
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => (this.mouseIn = 0));
    addEventListener('resize', () => this.resize());
    this.resize();
  }

  private aspect() { return this.W / this.H; }

  private visH() { return 2 * Math.tan((this.camera.fov * Math.PI) / 360) * this.camera.position.z; }

  private build(name: string): THREE.BufferAttribute {
    const a = this.aspect();
    const key = name === 'text' ? `text-${Math.round(a * 10)}` : name;
    let attr = this.cache.get(key);
    if (!attr) {
      let arr: Float32Array;
      if (name === 'text') {
        const visW = this.visH() * a;
        // always one line: on a phone it is simply smaller
        arr = textShape(this.n, visW * (a < 0.85 ? 0.86 : 0.8), false);
      } else arr = shape(name as ShapeName, this.n, a);
      attr = new THREE.BufferAttribute(arr, 3);
      this.cache.set(key, attr);
    }
    return attr;
  }

  /** Prepare the boot reel: one texture + one particle portrait per photo. */
  loadReel(images: HTMLImageElement[]) {
    const visW = this.visH() * this.aspect();
    const visH = this.visH() * (this.touch ? Math.min(1, this.vh / this.H) : 1);
    this.reelImgs = images;
    this.reelBox = { w: visW * 0.92, h: visH * 0.86 };
    if (!this.touch) { images.forEach((_, i) => this.prepReel(i)); return; }
    // start once the gate's entrance animation has played; portrait and texture upload are separate jobs
    setTimeout(() => {
      images.forEach((_, i) => {
        this.later(() => this.prepReel(i));
        this.later(() => { if (this.reelTex[i]) this.renderer.initTexture(this.reelTex[i]); });
      });
      this.later(() => this.build('text'));
    }, 1600);
  }
  /** Build photo i's particle portrait and texture (once). */
  private prepReel(i: number) {
    if (this.reelTex[i]) return;
    const im = this.reelImgs[i];
    if (!im) return;
    const { arr, w, h } = imageShape(im, this.n, this.reelBox.w, this.reelBox.h, this.touch);
    this.cache.set(`reel-${i}`, new THREE.BufferAttribute(arr, 3));
    const tex = new THREE.Texture(im);
    tex.colorSpace = THREE.NoColorSpace; // raw sRGB in, raw sRGB out: images keep their real contrast
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    this.reelTex[i] = tex;
    this.reelSize[i] = { w, h };
  }
  /** Phones: queue a heavy job; jobs run one at a time with a frame of breathing room between them. */
  private later(job: () => void) {
    this.jobs.push(job);
    if (this.jobs.length > 1) return;
    const run = () => {
      const j = this.jobs.shift();
      if (!j) return;
      j();
      if (this.jobs.length) setTimeout(run, 34);
    };
    setTimeout(run, 34);
  }
  /** Phones: build the formations later chapters use while nothing else is happening. */
  warmShapes(names: string[]) {
    if (!this.touch) return;
    for (const n of names) this.later(() => { this.build(n); });
  }

  /** Cut to reel photo i: flash, zoom-punch and motion streak, while particles rebuild it. */
  showReel(i: number, beat: number) {
    this.prepReel(i); // already done on phones unless the gate was very quick
    const m = this.reelMesh, u = m.material.uniforms, s = this.reelSize[i];
    if (!s) return;
    u.tMap.value = this.reelTex[i];
    m.visible = true;
    const a = Math.random() * Math.PI * 2;
    (u.uDir.value as THREE.Vector2).set(Math.cos(a), Math.sin(a));
    gsap.killTweensOf([u.uAmt, u.uBlur, u.uSplit, m.scale, m.rotation]);
    gsap.fromTo(u.uAmt, { value: 1 }, { value: 0.3, duration: beat * 0.95, ease: 'power2.out' });
    gsap.fromTo(u.uBlur, { value: 0.09 }, { value: 0, duration: beat * 0.6, ease: 'power3.out' });
    gsap.fromTo(u.uSplit, { value: 0.025 }, { value: 0, duration: beat * 0.5, ease: 'power3.out' });
    gsap.fromTo(m.scale, { x: s.w * 1.16, y: s.h * 1.16 }, { x: s.w, y: s.h, duration: beat, ease: 'expo.out' });
    gsap.fromTo(m.rotation, { z: (Math.random() - 0.5) * 0.12 }, { z: 0, duration: beat, ease: 'expo.out' });
    this.setShape(`reel-${i}`, beat * 0.7);
  }
  hideReel(duration = 0.25) {
    const u = this.reelMesh.material.uniforms;
    gsap.to(u.uAmt, { value: 0, duration, onComplete: () => { this.reelMesh.visible = false; } });
  }

  /** Morph the swarm into a new formation, optionally pinned around a DOM element. */
  setShape(name: string, duration = 1.8, anchor: HTMLElement | null = null, fit?: number) {
    if (anchor !== this.anchor) this.settled = false;
    this.anchor = anchor;
    this.fixedFit = fit;
    if (anchor && fit) this.anchorFit = fit;
    else if (anchor) {
      const r = anchor.getBoundingClientRect();
      const worldPerPx = this.visH() / this.H;
      this.anchorFit = Math.max(0.6, (Math.max(r.width, r.height * 0.75) * worldPerPx) / (2 * 2.6)) * 0.62;
    }
    if (name === this.shapeName) return;
    this.leavingText = this.shapeName === 'text';
    const geo = this.points.geometry;
    const u = this.points.material.uniforms;
    // bake the current blended position into posA so the next morph starts where we are
    const A = this.posA.array as Float32Array;
    const B = (geo.getAttribute('posB') as THREE.BufferAttribute).array as Float32Array;
    const m = u.uMorph.value as number;
    for (let i = 0; i < this.n; i++) {
      let t = Math.min(1, Math.max(0, (m - this.seeds[i] * 0.35) / 0.65));
      t = t * t * (3 - 2 * t);
      const j = i * 3;
      A[j] += (B[j] - A[j]) * t; A[j + 1] += (B[j + 1] - A[j + 1]) * t; A[j + 2] += (B[j + 2] - A[j + 2]) * t;
    }
    this.posA.needsUpdate = true;
    geo.setAttribute('posB', this.build(name));
    this.shapeName = name;
    gsap.killTweensOf(u.uMorph);
    u.uMorph.value = 0;
    gsap.to(u.uMorph, { value: 1, duration, ease: 'power2.inOut' });
    gsap.to(this.cfg, { ...cfgFor(name), duration: duration * 0.8, ease: 'power2.inOut' });
  }

  addPlane(el: HTMLElement, kind: PlaneKind, src: string, aspect: number) {
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const p = new DomPlane(el, kind, tex, aspect, this.shared);
    this.planes.push(p);
    this.overlay.add(p.mesh);
    el.classList.add('gl-plane');
    return p;
  }

  /** Phones: a shader-drawn image that scrolls natively with its element (see InlinePlane). */
  addInlinePlane(el: HTMLElement, kind: PlaneKind, src: string, aspect: number) {
    const tex = new THREE.TextureLoader().load(src);
    tex.colorSpace = THREE.NoColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const p = new InlinePlane(el, kind === 'halftone' ? S.halftoneFrag : kind === 'liquid' ? S.liquidFrag : S.stageFrag, tex, aspect, this.shared);
    this.inline.push(p);
    el.classList.add('gl-plane');
    return p;
  }

  resize() {
    this.vh = innerHeight;
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight;
    // phone toolbars sliding in and out fire resize without changing the canvas: nothing to redo
    if (w === this.W && h === this.H) return;
    this.W = w; this.H = h;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    Object.assign(this.ortho, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2 });
    this.ortho.updateProjectionMatrix();
    this.rt.setSize(w * this.dpr, h * this.dpr);
    (this.bgMat.uniforms.uRes.value as THREE.Vector2).set(w, h);
    (this.postMat.uniforms.uRes.value as THREE.Vector2).set(w * this.dpr, h * this.dpr);
    if (this.shapeName === 'text') {
      this.shapeName = 'singularity';
      this.setShape('text', 0.9, this.anchor, this.fixedFit);
    }
  }

  /** World y of the visible screen's centre (0 on desktop, where canvas and screen are the same height). */
  private visibleCentreY(toWorld: (nx: number, ny: number, out: THREE.Vector3) => THREE.Vector3) {
    if (!this.touch || this.H <= this.vh + 1) return 0;
    return toWorld(0, 1 - this.vh / this.H, this._centre).y;
  }

  setHue(h: number, duration = 1.2) { gsap.to(this, { hue: h, duration, ease: 'power2.out' }); }

  render(dt: number) {
    this.time += dt * this.mood.speed;
    const L = engine.levels;
    const u = this.points.material.uniforms;
    const vel = this.scrollVel;

    this.accent.setHSL(((this.hue % 360) + 360) % 360 / 360, 1, 0.55);
    (this.shared.uAccent.value as THREE.Color).copy(this.accent);
    (u.uAccent.value as THREE.Color).copy(this.accent);
    (this.bgMat.uniforms.uAccent.value as THREE.Color).copy(this.accent);

    this.shared.uTime.value = this.time;
    this.shared.uBass.value = L.bass;
    this.shared.uKick.value = L.kick;
    this.shared.uVel.value = vel;

    u.uTime.value = this.time;
    u.uBass.value = L.bass;
    u.uHigh.value = L.high;
    u.uKick.value = L.kick;
    u.uChaos.value = this.mood.chaos;
    u.uSpeed.value = this.mood.speed;
    u.uWave.value = this.cfg.wave;
    u.uFlow.value = this.cfg.flow;
    u.uMouseK.value = this.cfg.mouse * this.mouseIn;
    u.uNoise.value = this.cfg.noise;
    u.uFade.value = this.fade * this.cfg.glow;
    u.uKickGlow.value = this.cfg.kickGlow;
    const amp = this.shapeName === 'text' ? Math.min(1, Math.max(0.22, this.aspect() / 1.5)) : 1;
    u.uAmp.value += (amp - u.uAmp.value) * Math.min(1, dt * 3);
    if (this.leavingText && (u.uMorph.value as number) >= 0.8) this.leavingText = false;
    // the rise follows the scroll only while the text is formed; leaving it, the swarm stays hidden (uHide)
    // while the rise relaxes out of sight, then fades in already in place for the next formation
    const want = this.shapeName === 'text' ? this.dissolve : 0;
    this.dis += (want - this.dis) * Math.min(1, dt * (want > this.dis ? 9 : 6));
    if (this.leavingText) this.hide = Math.max(this.hide, this.dissolve);
    else this.hide += (0 - this.hide) * Math.min(1, dt * 4);
    u.uDissolve.value = this.dis;
    u.uHide.value = this.hide;
    (this.reelMesh.material.uniforms.uAccent.value as THREE.Color).copy(this.accent);

    const toWorld = (nx: number, ny: number, out: THREE.Vector3) => {
      const v = this._ray.set(nx, ny, 0.5).unproject(this.camera).sub(this.camera.position).normalize();
      return out.copy(this.camera.position).addScaledVector(v, -this.camera.position.z / v.z);
    };

    // follow a DOM anchor (e.g. the About photo) so the swarm wraps it instead of sitting on text
    const P = this.points;
    const k = Math.min(1, dt * 5);
    // glide to a new anchor, then follow it exactly (phones: every formation; desktop: the DILLIBOY word)
    const kp = this.settled && (this.touch || this.shapeName === 'text') ? 1 : k;
    if (this.anchor) {
      const r = this.anchor.getBoundingClientRect();
      const target = toWorld(((r.left + r.width / 2) / this.W) * 2 - 1, -((r.top + r.height / 2) / this.H) * 2 + 1, this._target);
      P.position.x += (target.x - P.position.x) * kp;
      P.position.y += (target.y - P.position.y) * kp;
      if (!this.settled && Math.hypot(target.x - P.position.x, target.y - P.position.y) < 0.04) this.settled = true;
      const sc = P.scale.x + (this.anchorFit - P.scale.x) * k;
      P.scale.setScalar(sc);
    } else {
      P.position.x += -P.position.x * k;
      P.position.y += (this.visibleCentreY(toWorld) - P.position.y) * k;
      P.scale.setScalar(P.scale.x + (1 - P.scale.x) * k);
    }

    // the photo plane sits 0.6 behind the particles: scale for perspective so both land on the same pixels
    if (this.reelMesh.visible) this.reelMesh.position.y = this.visibleCentreY(toWorld) * (this.camera.position.z - this.reelMesh.position.z) / this.camera.position.z;

    // mouse → world on z=0 plane → particle space
    toWorld(this.mouseNdc.x, this.mouseNdc.y, this.mouseWorld);
    P.updateMatrixWorld();
    (u.uMouse.value as THREE.Vector3).copy(P.worldToLocal(this._mouseLocal.copy(this.mouseWorld)));

    // rotation: spin formations, ease back to rest for text
    if (this.cfg.spin > 0.001) P.rotation.y += dt * this.cfg.spin * (0.6 + L.energy);
    else P.rotation.y += (Math.round(P.rotation.y / (Math.PI * 2)) * Math.PI * 2 - P.rotation.y) * Math.min(1, dt * 1.5);
    P.rotation.x += (this.mouseNdc.y * 0.08 - P.rotation.x) * dt * 2;

    this.camera.position.x += (this.mouseNdc.x * 0.6 - this.camera.position.x) * dt * 2;
    this.camera.position.y += (this.mouseNdc.y * 0.4 - this.camera.position.y) * dt * 2;
    this.camera.lookAt(0, 0, 0);

    this.bgMat.uniforms.uTime.value = this.time;
    this.bgMat.uniforms.uBass.value = L.bass;
    this.bgMat.uniforms.uWarm.value = this.mood.warm;
    this.bgMat.uniforms.uSpeed.value = this.mood.speed;

    const pu = this.postMat.uniforms;
    pu.uTime.value = this.time;
    pu.uAberr.value = Math.min(1.5, Math.abs(vel) * 0.04) + L.kick * 0.35;
    pu.uFlash.value = this.flash;
    pu.uScan.value = this.mood.scan;
    pu.uWarm.value = this.mood.warm;
    pu.uShake.value = this.mood.shake * L.bass;

    const vw = this.W, vh = this.H;
    for (const p of this.planes) p.sync(vw, vh, dt);

    const r = this.renderer;
    r.setRenderTarget(this.rt);
    r.clear();
    r.render(this.bgScene, this.fsCam);
    r.render(this.scene, this.camera);
    r.clearDepth();
    r.render(this.overlay, this.ortho);
    r.setRenderTarget(null);
    r.render(this.postScene, this.fsCam);
    for (const p of this.inline) p.render();
  }
}

export function webglOK() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export function detectTier(): 'high' | 'mid' | 'low' {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency || 4;
  if (coarse) return cores >= 8 ? 'mid' : 'low';
  return cores >= 6 ? 'high' : 'mid';
}
