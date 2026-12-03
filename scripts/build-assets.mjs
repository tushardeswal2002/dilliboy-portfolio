// One-shot media pipeline: Assets/ (originals, untouched) -> public/media (web-ready)
import sharp from 'sharp';
import { spawn } from 'node:child_process';
import { mkdir, readdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC = path.join(ROOT, 'Assets');
const OUT = path.join(ROOT, 'public', 'media');
const slug = (s) => s.toLowerCase().replace(/\.[^.]+$/, '').replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function exists(p) { try { await stat(p); return true; } catch { return false; } }

async function img(src, outBase, widths, opts = {}) {
  const meta = await sharp(src).metadata();
  const out = [];
  for (const w of widths) {
    const file = `${outBase}-${w}.webp`;
    if (!(await exists(file))) {
      let p = sharp(src).rotate().resize({ width: Math.min(w, meta.width), withoutEnlargement: true });
      if (opts.gray) p = p.grayscale();
      await p.webp({ quality: opts.q ?? 76, effort: 5 }).toFile(file);
    }
    out.push(file);
  }
  const ratio = (meta.orientation >= 5 ? meta.width / meta.height : meta.height / meta.width);
  return { w: meta.width, h: meta.height, ratio };
}

function run(cmd, args) {
  return new Promise((res, rej) => {
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = []; let err = '';
    p.stdout.on('data', (d) => chunks.push(d));
    p.stderr.on('data', (d) => (err += d));
    p.on('close', (c) => (c === 0 ? res(Buffer.concat(chunks)) : rej(new Error(err.slice(-800)))));
  });
}

async function peaks(src, n = 240) {
  const pcm = await run('ffmpeg', ['-v', 'error', '-i', src, '-ac', '1', '-ar', '8000', '-f', 's16le', '-']);
  const samples = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const block = Math.floor(samples.length / n);
  const arr = [];
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let j = i * block; j < (i + 1) * block; j++) { const v = Math.abs(samples[j]); if (v > m) m = v; }
    arr.push(+(m / 32768).toFixed(3));
  }
  const max = Math.max(...arr) || 1;
  // precise drop: first 50ms window whose RMS crosses 60% of the loudest window
  const win = 400; const rms = [];
  for (let i = 0; i + win <= samples.length; i += win) { let s = 0; for (let j = i; j < i + win; j++) s += samples[j] * samples[j]; rms.push(Math.sqrt(s / win)); }
  const rmax = Math.max(...rms); const di = rms.findIndex((v) => v > rmax * 0.6);
  const drop = Math.max(0, di * 0.05 - 0.04);
  return { peaks: arr.map((v) => +(v / max).toFixed(3)), duration: +(samples.length / 8000).toFixed(2), drop: +drop.toFixed(2) };
}

/**
 * Kick onsets (seconds) from the low band of the file the browser will actually decode.
 * Envelope at 5ms hops; a kick is a sharp low-band rise to a local peak, at least 110ms after the last one.
 */
async function kicks(file) {
  const pcm = await run('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-af', 'lowpass=f=110,lowpass=f=110', '-ar', '8000', '-f', 's16le', '-']);
  const s = new Int16Array(pcm.buffer, pcm.byteOffset, Math.floor(pcm.length / 2));
  const hop = 40, win = 160, e = [];
  for (let i = 0; i + win <= s.length; i += hop) { let q = 0; for (let j = i; j < i + win; j++) q += s[j] * s[j]; e.push(Math.sqrt(q / win)); }
  let gmax = 0; for (const v of e) if (v > gmax) gmax = v;
  const out = [];
  let last = -1e9;
  for (let i = 8; i < e.length - 8; i++) {
    const v = e[i];
    if (v < gmax * 0.22) continue;
    let peak = true;
    for (let k = i - 8; k <= i + 8; k++) if (e[k] > v) { peak = false; break; }
    if (!peak) continue;
    let lo = v; for (let k = i - 16; k < i; k++) if (k >= 0 && e[k] < lo) lo = e[k];
    if (v - lo < v * 0.45) continue; // must be a real attack, not a sustained 808 tail
    let a = i; while (a > 0 && e[a - 1] > lo + (v - lo) * 0.3) a--; // attack start
    const t = (a * hop) / 8000;
    if (t - last < 0.11) continue;
    out.push(+t.toFixed(3));
    last = t;
  }
  return out;
}

async function audio(src, outFile, kbps) {
  if (!(await exists(outFile))) {
    await run('ffmpeg', ['-v', 'error', '-y', '-i', src, '-vn', '-map_metadata', '-1', '-ac', '2', '-ar', '44100', '-b:a', `${kbps}k`, outFile]);
  }
  return { ...(await peaks(src)), kicks: await kicks(outFile) };
}

const manifest = { images: {}, audio: {} };

async function main() {
  for (const d of ['img/gallery', 'img/art', 'img/misc', 'audio/beats', 'audio/genres']) await mkdir(path.join(OUT, d), { recursive: true });

  // Gallery
  for (const f of (await readdir(path.join(SRC, 'Gallery'))).sort((a, b) => parseInt(a.match(/\d+/)) - parseInt(b.match(/\d+/)))) {
    const n = f.match(/\d+/)[0];
    manifest.images[`gallery-${n}`] = await img(path.join(SRC, 'Gallery', f), path.join(OUT, 'img/gallery', `g${n}`), [960, 1920], { q: 74 });
    console.log('gallery', n);
  }
  // Artworks
  for (const f of await readdir(path.join(SRC, 'Spotify Artworks'))) {
    const s = slug(f.replace(/ - Large 640×640/, '').replace(/^(tricksingh|yungsta|rebel 7) - /i, ''));
    manifest.images[`art-${s}`] = await img(path.join(SRC, 'Spotify Artworks', f), path.join(OUT, 'img/art', s), [640], { q: 82 });
  }
  // Misc
  manifest.images['about'] = await img(path.join(SRC, 'About', 'About.jpeg'), path.join(OUT, 'img/misc', 'about'), [900, 1600], { q: 78, gray: true });
  manifest.images['wreckfest'] = await img(path.join(SRC, 'Media', 'Wreckfest.jpg'), path.join(OUT, 'img/misc', 'wreckfest'), [960, 1920]);
  manifest.images['yaksha'] = await img(path.join(SRC, 'Media', 'The Yaksha Show.jpg'), path.join(OUT, 'img/misc', 'yaksha'), [960, 1920]);
  manifest.images['suno'] = await img(path.join(SRC, 'Logos', 'Suno.png'), path.join(OUT, 'img/misc', 'suno'), [400], { q: 85 });
  manifest.images['netflix'] = await img(path.join(SRC, 'Logos', 'Netflix.webp'), path.join(OUT, 'img/misc', 'netflix'), [400], { q: 85 });

  // OG image
  const og = path.join(ROOT, 'public', 'og.jpg');
  if (!(await exists(og))) {
    const svg = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
      <rect width="1200" height="630" fill="#050505" fill-opacity="0.55"/>
      <text x="60" y="470" font-family="Arial Black, Arial" font-weight="900" font-size="150" fill="#EDEAE4" letter-spacing="-4">DILLIBOY</text>
      <text x="66" y="540" font-family="Consolas, monospace" font-size="28" fill="#FF1F6B" letter-spacing="6">MUSIC PRODUCER · DJ · SOUND DESIGNER · DELHI</text></svg>`);
    await sharp(path.join(SRC, 'Gallery', 'Dilliboy gallery image 1.png')).resize(1200, 630, { fit: 'cover', position: 'attention' })
      .composite([{ input: svg }]).jpeg({ quality: 82 }).toFile(og);
  }

  // Beats
  for (const f of await readdir(path.join(SRC, 'Display Beats'))) {
    const s = slug(f.split('_')[0]);
    manifest.audio[`beat-${s}`] = await audio(path.join(SRC, 'Display Beats', f), path.join(OUT, 'audio/beats', `${s}.mp3`), 160);
    console.log('beat', s);
  }
  // Genre loops
  for (const f of await readdir(path.join(SRC, 'Genre Showcase'))) {
    const s = slug(f);
    manifest.audio[`genre-${s}`] = await audio(path.join(SRC, 'Genre Showcase', f), path.join(OUT, 'audio/genres', `${s}.mp3`), 128);
  }
  await writeFile(path.join(ROOT, 'src', 'manifest.json'), JSON.stringify(manifest));
  console.log('done', Object.keys(manifest.images).length, 'images', Object.keys(manifest.audio).length, 'audio');
}
main().catch((e) => { console.error(e); process.exit(1); });
