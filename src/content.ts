// Single source of truth for every word, link and number on the site.
import manifest from './manifest.json';

export type Peaks = { peaks: number[]; duration: number; drop: number; kicks: number[] };
const audio = manifest.audio as Record<string, Peaks>;
const images = manifest.images as Record<string, { w: number; h: number; ratio: number }>;

export const links = {
  email: 'dilliboybeats@gmail.com',
  instagram: 'https://instagram.com/dilliboymusic',
  spotify: 'https://open.spotify.com/artist/37KYCGXSG8pWVFC0fQbWoh?si=o5ngFjbgQ0aUutaapku-aGA',
  enquiry: 'https://forms.gle/w33XdLvRaWB5yERF9',
};

export const about = {
  heading: 'Music. Sound. Visual storytelling.',
  role: 'Music Producer, DJ, Sound Designer Creating Music & Audio For Artists, Film, Games, Advertising, & Branding Content.',
  bio: 'Based in Delhi, India with a global audience. I move between artistic, cinematic, commercial and experimental briefs, turning creative direction into finished sound.',
  genres: ['Hip-Hop', 'R&B', 'Soul', 'Trap', 'Electronic', 'Experimental'],
  collaborators: ['Sez On The Beat', 'Tricksingh', 'Yungsta', 'Raga', 'Encore', 'Rebel 7'],
  labels: ['Mass Appeal India', 'Big Bang Records', 'Azadi Records', 'Netflix India'],
};

export type Beat = { id: string; title: string; bpm: number; key: string; src: string; peaks: number[]; duration: number; drop: number; kicks: number[]; hue: number };
const beatDefs: [string, string, number, string, number][] = [
  ['drift-king', 'DRIFT KING', 96, 'Gm', 340],
  ['last-of-us', 'LAST OF US', 113, 'G#m', 0],
  ['pestom-sagar', 'PESTOM SAGAR', 65, 'A#m', 300],
  ['simar', 'SIMAR', 94, 'Em', 320],
  ['money', 'MONEY', 110, 'D', 350],
  ['octane', 'OCTANE', 130, 'Bm', 355],
  ['streets', 'STREETS', 80, 'Fm', 330],
  ['whisper', 'WHISPER', 140, 'Bb', 290],
  ['the-first-light', 'THE FIRST LIGHT', 70, 'Emin', 15],
];
export const beats: Beat[] = beatDefs.map(([id, title, bpm, key, hue]) => ({
  id, title, bpm, key, hue,
  src: `/media/audio/beats/${id}.mp3`,
  ...audio[`beat-${id}`],
}));

export const work = [
  { title: 'Hona Hi Tha', artist: 'Yungsta × Sez On The Beat, Dilliboy ft. Raga & Encore', credit: 'Produced alongside Sez On The Beat · Mass Appeal India', plays: 2130000, playsLabel: '2.13M+', art: 'hona-hi-tha', url: 'https://open.spotify.com/track/3ezm3DukK26vagWIIPvmgS?si=67fc16c55340490a' },
  { title: 'Husna Di Rani', artist: 'Tricksingh & Dilliboy', credit: 'Produced by Dilliboy', plays: 619000, playsLabel: '619K+', art: 'husna-di-rani', url: 'https://open.spotify.com/track/2dlX7O1I6eLTUDTJffbJhq?si=1a9f57f058db468b' },
  { title: 'Phonecall Freestyle', artist: 'Tricksingh', credit: 'Produced by Eyepatch & Dilliboy · Big Bang Records', plays: 350000, playsLabel: '350K+', art: 'phonecall-freestyle', url: 'https://open.spotify.com/track/2KjfvP9zuQ6XWrZWGw6U8Z?si=f84beebe227f42af' },
  { title: 'Not Eazy', artist: 'Rebel 7', credit: 'Produced by Dilliboy · Azadi Records', plays: 30000, playsLabel: '30K+', art: 'not-eazy', url: 'https://open.spotify.com/track/7eKSMr30663RxP3e9oLRa9?si=9248a98ec662482a' },
];

export const industry = {
  netflix: {
    company: 'Netflix India', project: 'Phir Aayi Haseen Dilruba', role: 'Music Producer · Foley · Sound Designer',
    text: 'Created original music, foley and sound design for promotional content, building audio around the visual narrative and creative direction.',
    url: 'https://www.instagram.com/reels/C-uEUSjSbZO/',
  },
  suno: {
    company: 'Suno AI', period: 'Sep 2025 – Nov 2025', role: 'Music Producer & Content Creator',
    text: 'Produced music and content within an AI music environment, applying production knowledge, genre fluency and critical listening to shape musical outputs.',
  },
};

export const live = [
  { name: 'Wreckfest', year: '2024', place: 'Mumbai, India', text: 'Performed alongside Karan Kanchan, Ritviz, Chaar Diwari, Amin Jazz & more at Wreckfest 2024.', img: 'wreckfest', youtube: '_QSBF4qawEs' },
  { name: 'The Yaksha Show', year: '2026', place: 'Delhi, India', text: 'Performed alongside Purab Paschim and IMO Clan at the Prelude to The Yaksha Show in May 2026.', img: 'yaksha', youtube: '2IWZtWcsmGQ' },
];

export const releases = [
  { title: 'No Tempo', credit: 'Viksit, 7 Khoon Maaf · Dilliboy & Purab Paschim', art: 'no-tempo', url: 'https://open.spotify.com/album/3u6lyoXYUfej9cHXVTRksj?si=Mi2WiXelTNIk4hbbBVZrg' },
  { title: 'Timelapse', credit: 'Dilliboy & Split Music', art: 'timelapse', url: 'https://open.spotify.com/album/7EyPjhqLFGcIZ6AGw0qucQ?si=IB72kgEZTneMkKYiuFy-SA' },
  { title: 'Samarpan', credit: 'Dilliboy & Sikka', art: 'samarpan', url: 'https://open.spotify.com/album/3WpNTfypyNUeRZdtGuXUGA?si=OEDsIPnxSZuLzmKguJCZgg' },
  { title: 'Pratighaat', credit: 'Dilliboy & Purab Paschim', art: 'pratighaat', url: 'https://open.spotify.com/album/5mPT66W691CFVWnkUWeftR?si=ILmMuyVERAG9BIxKEQaPYQ' },
];

// mood drives how the whole WebGL world re-skins when a genre loop plays
export type Mood = { hue: number; speed: number; chaos: number; scan: number; warm: number; shake: number };
const M = (hue: number, speed: number, chaos: number, scan = 0, warm = 0, shake = 0): Mood => ({ hue, speed, chaos, scan, warm, shake });
const genreMoods: Record<string, Mood> = {
  'Afrobeat': M(28, 1.0, 0.5, 0, 0.6), 'Boom Bap': M(40, 0.7, 0.3, 0, 0.7), 'Bounce': M(330, 1.3, 0.7),
  'Dancehall': M(95, 1.1, 0.6, 0, 0.4), 'Detroit': M(200, 1.2, 0.4, 0.3), 'Disco': M(300, 1.2, 0.5, 0, 0.3),
  'Drum & Bass': M(180, 1.9, 0.9, 0, 0, 0.4), 'Dubstep': M(130, 0.9, 1.0, 0, 0, 1.0), 'Experimental': M(265, 0.6, 1.0, 0.2),
  'Funk': M(35, 1.0, 0.5, 0, 0.6), 'Future Beats': M(190, 1.1, 0.6, 0.2), 'Game': M(120, 1.3, 0.5, 0.8),
  'House': M(310, 1.2, 0.4), 'Indian Bounce': M(20, 1.4, 0.7, 0, 0.5), 'Indie': M(45, 0.8, 0.3, 0, 0.5),
  'Lofi': M(25, 0.4, 0.15, 0.1, 1.0), 'Opium': M(0, 1.0, 0.9, 0, 0, 0.5), 'Orchestral': M(40, 0.5, 0.2, 0, 0.8),
  'Pop': M(320, 1.1, 0.4), 'RnB': M(285, 0.6, 0.3, 0, 0.3), 'Soul': M(30, 0.6, 0.25, 0, 0.9),
  'Synthwave': M(285, 1.0, 0.4, 1.0), 'Trap': M(345, 1.0, 0.7, 0, 0, 0.3), 'UK Bass': M(160, 1.3, 0.7, 0.2),
};
export const genres = Object.entries(genreMoods).map(([name, mood]) => {
  const id = name.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-');
  return { name, id, mood, src: `/media/audio/genres/${id}.mp3`, ...audio[`genre-${id}`] };
});

export const services = [
  { title: 'Music Production', text: 'Original beat creation and production for artists across genres.' },
  { title: 'Sound Design', text: 'Custom audio, foley and sound design for visual storytelling.' },
  { title: 'Film, Games & Advertising', text: 'Complete music and audio solutions for visual media and branded content.' },
  { title: 'DJ Sets', text: 'Versatile DJ with curated sets for every vibe and mood.' },
] as const;

export const gallery = Array.from({ length: 11 }, (_, i) => ({ n: i + 1, ratio: images[`gallery-${i + 1}`].ratio }));

export const img = (base: string, w: number) => `/media/img/${base}-${w}.webp`;

/** Photos for the boot reel, one per beat after the first kick; the beat after the last one resolves into the logo. */
export const reel = ['gallery/g3', 'gallery/g6', 'gallery/g7', 'gallery/g11', 'misc/about', 'gallery/g2', 'gallery/g8'];

/** MONEY: near-silent until the engine rev at ~7.0s; the first kick lands at ~8.76s (from the precomputed kicks). */
export const GATE = { beat: 'money', revStart: 7.0 };
