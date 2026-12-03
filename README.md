# DILLIBOY — Living Signal

The dilliboy.com website: a sound-reactive, single-page experience (Vite + TypeScript + three.js, GSAP, Lenis, matter-js, Web Audio).

## Commands

- `npm install` — install dependencies
- `npm run dev` — local dev server (http://localhost:5173)
- `npm run build` — type-check and build to `dist/`
- `npm run assets` — regenerate `public/media` (optimised images, audio, waveform data) from the originals in `Assets/`

## Layout

- `index.html` — page structure and copy
- `src/content.ts` — copy, links, track data
- `src/audio/` — audio engine (media elements on desktop, decoded buffers on phones)
- `src/gl/` — WebGL world: particles, shaders, image planes
- `src/sections/` — per-chapter behaviour
- `src/ui/` — player, cursor, chapters, magnetic buttons
- `src/styles/main.css` — all styles (desktop first; phone rules in the `max-width: 900px` block)

Deployed on Vercel (project `dilliboy-portfolio`); `vercel.json` sets the Vite build.
