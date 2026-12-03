// Target formations for the particle swarm. Every chapter of the site has one.
export type ShapeName = 'singularity' | 'text' | 'orb' | 'ring' | 'wave' | 'scatter' | 'helix' | 'galaxy' | 'tunnel' | 'dot' | 'floor';

const rnd = (a = -1, b = 1) => a + Math.random() * (b - a);
const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 1.5;

/** Sample the DILLIBOY wordmark into points. width = world units the text should span. */
export function textShape(n: number, width: number, twoLines: boolean): Float32Array {
  const c = document.createElement('canvas');
  const W = 1600, H = twoLines ? 1100 : 420;
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const font = (px: number) => `900 ${px}px "Archivo Variable", "Archivo", "Arial Black", sans-serif`;
  const fit = (s: string, target: number) => {
    let px = 400; g.font = font(px);
    px *= target / g.measureText(s).width; g.font = font(px);
    return px;
  };
  if (twoLines) {
    const px = fit('DILLI', W * 0.94);
    g.fillText('DILLI', W / 2, H / 2 - px * 0.42);
    g.fillText('BOY', W / 2, H / 2 + px * 0.45);
  } else {
    fit('DILLIBOY', W * 0.96);
    g.fillText('DILLIBOY', W / 2, H / 2);
  }
  const data = g.getImageData(0, 0, W, H).data;
  const pts: number[] = [];
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (data[(y * W + x) * 4 + 3] > 128) pts.push(x, y);
  const out = new Float32Array(n * 3);
  const s = width / W;
  for (let i = 0; i < n; i++) {
    const k = (Math.random() * (pts.length / 2)) | 0;
    out[i * 3] = (pts[k * 2] - W / 2 + rnd(-1, 1)) * s;
    out[i * 3 + 1] = -(pts[k * 2 + 1] - H / 2 + rnd(-1, 1)) * s;
    out[i * 3 + 2] = rnd(-0.12, 0.12);
  }
  return out;
}

export function shape(name: ShapeName, n: number, aspect: number): Float32Array {
  const out = new Float32Array(n * 3);
  const narrow = aspect < 0.8;
  for (let i = 0; i < n; i++) {
    let x = 0, y = 0, z = 0;
    const u = i / n;
    switch (name) {
      case 'singularity': { x = gauss() * 0.02; y = gauss() * 0.02; z = gauss() * 0.02; break; }
      case 'orb': {
        const th = rnd(0, Math.PI * 2), ph = Math.acos(rnd()), r = 2.6 + gauss() * 0.15;
        x = r * Math.sin(ph) * Math.cos(th); y = r * Math.cos(ph); z = r * Math.sin(ph) * Math.sin(th) - 1;
        break;
      }
      case 'ring': {
        const a = rnd(0, Math.PI * 2), R = narrow ? 3.2 : 5.2, r = 0.25 + Math.abs(gauss()) * 0.5;
        const b = rnd(0, Math.PI * 2);
        const px = (R + r * Math.cos(b)) * Math.cos(a), py = r * Math.sin(b), pz = (R + r * Math.cos(b)) * Math.sin(a);
        // tilt
        x = px; y = py * Math.cos(1.15) - pz * Math.sin(1.15); z = py * Math.sin(1.15) + pz * Math.cos(1.15) - 2;
        break;
      }
      case 'wave': {
        const gx = rnd(-14, 14), gz = rnd(-14, 4);
        x = gx; z = gz; y = -2.6 + Math.sin(gx * 0.5) * 0.4 + Math.cos(gz * 0.6) * 0.3;
        break;
      }
      case 'scatter': { x = rnd(-16, 16); y = rnd(-10, 10); z = rnd(-20, 4); break; }
      case 'helix': {
        const t = u * Math.PI * 16, strand = i % 2 ? Math.PI : 0, r = 2.2 + gauss() * 0.2;
        x = Math.cos(t + strand) * r + (narrow ? 0 : 4); y = (u - 0.5) * 16; z = Math.sin(t + strand) * r - 2;
        break;
      }
      case 'galaxy': {
        const arm = (i % 3) * ((Math.PI * 2) / 3), r = Math.pow(Math.random(), 0.6) * 9, a = arm + r * 0.55 + gauss() * 0.35;
        x = Math.cos(a) * r; z = Math.sin(a) * r - 4; y = gauss() * 0.35 * (1 - r / 10) - 1;
        break;
      }
      case 'tunnel': {
        const a = rnd(0, Math.PI * 2), r = 4.2 + gauss() * 0.4;
        x = Math.cos(a) * r; y = Math.sin(a) * r; z = rnd(-40, 6);
        break;
      }
      case 'floor': {
        const gx = rnd(-18, 18), gz = rnd(-22, 2);
        x = gx; z = gz; y = -5.2 + Math.sin(gx * 0.35) * 0.25;
        break;
      }
      case 'dot': {
        const th = rnd(0, Math.PI * 2), ph = Math.acos(rnd()), r = 0.18 * Math.cbrt(Math.random());
        x = r * Math.sin(ph) * Math.cos(th); y = r * Math.cos(ph) - 0.6; z = r * Math.sin(ph) * Math.sin(th);
        break;
      }
      default: break;
    }
    out[i * 3] = x; out[i * 3 + 1] = y; out[i * 3 + 2] = z;
  }
  return out;
}

/**
 * Turn a photo into a particle portrait: brighter pixels attract more particles
 * (or darker ones, for photos shot on white). Returns positions plus the world-space size.
 */
export function imageShape(img: HTMLImageElement, n: number, maxW: number, maxH: number, fast = false) {
  const ar = img.naturalWidth / img.naturalHeight;
  const H = 220, W = Math.round(H * ar);
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(img, 0, 0, W, H);
  const d = g.getImageData(0, 0, W, H).data;
  const lum = new Float32Array(W * H);
  let mean = 0;
  for (let i = 0; i < W * H; i++) { lum[i] = (d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114) / 255; mean += lum[i]; }
  mean /= W * H;
  const invert = mean > 0.52;
  let w = maxH * ar, h = maxH;
  if (w > maxW) { w = maxW; h = maxW / ar; }
  const out = new Float32Array(n * 3);
  if (fast) {
    // phones: pick pixels straight from the cumulative weight table (binary search) instead of trial and
    // error; each pixel is still chosen in proportion to its weight, so the portrait looks the same
    const cdf = new Float32Array(W * H);
    let acc = 0;
    for (let i = 0; i < W * H; i++) { const l = invert ? 1 - lum[i] : lum[i]; acc += Math.pow(Math.max(0, l - 0.08), 1.6); cdf[i] = acc; }
    for (let k = 0; k < n; k++) {
      if (acc <= 0) { out[k * 3] = rnd(-w / 2, w / 2); out[k * 3 + 1] = rnd(-h / 2, h / 2); out[k * 3 + 2] = -3; continue; }
      const r = Math.random() * acc;
      let lo = 0, hi = cdf.length - 1;
      while (lo < hi) { const m = (lo + hi) >> 1; if (cdf[m] < r) lo = m + 1; else hi = m; }
      const px = lo % W, py = (lo / W) | 0;
      const l = invert ? 1 - lum[lo] : lum[lo];
      out[k * 3] = ((px + Math.random()) / W - 0.5) * w;
      out[k * 3 + 1] = -((py + Math.random()) / H - 0.5) * h;
      out[k * 3 + 2] = (l - 0.5) * 1.6 + rnd(-0.08, 0.08);
    }
    return { arr: out, w, h };
  }
  let k = 0, guard = 0;
  while (k < n && guard < n * 60) {
    guard++;
    const px = (Math.random() * W) | 0, py = (Math.random() * H) | 0;
    let l = lum[py * W + px];
    if (invert) l = 1 - l;
    const wgt = Math.pow(Math.max(0, l - 0.08), 1.6);
    if (Math.random() > wgt) continue;
    out[k * 3] = ((px + Math.random()) / W - 0.5) * w;
    out[k * 3 + 1] = -((py + Math.random()) / H - 0.5) * h;
    out[k * 3 + 2] = (l - 0.5) * 1.6 + rnd(-0.08, 0.08);
    k++;
  }
  for (; k < n; k++) { out[k * 3] = rnd(-w / 2, w / 2); out[k * 3 + 1] = rnd(-h / 2, h / 2); out[k * 3 + 2] = -3; }
  return { arr: out, w, h };
}
