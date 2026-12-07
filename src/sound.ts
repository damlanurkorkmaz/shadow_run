import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

/* Sounds are synthesised by tools/make_sounds.py. */
const SOURCES = {
  kalp: require('../assets/ses/kalp.wav'),
  isik: require('../assets/ses/isik.wav'),
  fener_ac: require('../assets/ses/fener_ac.wav'),
  fener_kapa: require('../assets/ses/fener_kapa.wav'),
  yakalandi: require('../assets/ses/yakalandi.wav'),
  karartma: require('../assets/ses/karartma.wav'),
  atil: require('../assets/ses/atil.wav'),
  adim: require('../assets/ses/adim.wav'),
  tik: require('../assets/ses/tik.wav'),
  kazandi: require('../assets/ses/kazandi.wav'),
  kaybetti: require('../assets/ses/kaybetti.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

/** Sounds that can overlap get a few players each. */
const POOL: Partial<Record<SoundName, number>> = { adim: 3, isik: 2, tik: 2, kalp: 2 };

const pools = new Map<SoundName, { players: AudioPlayer[]; next: number }>();
let enabled = true;
let modeSet = false;
let ambience: AudioPlayer | null = null;

const ensureMode = () => {
  if (modeSet) return;
  modeSet = true;
  // respect the ring/silent switch and let the player's own music keep going
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
};

const poolFor = (name: SoundName) => {
  let pool = pools.get(name);
  if (!pool) {
    const n = POOL[name] ?? 1;
    pool = { players: Array.from({ length: n }, () => createAudioPlayer(SOURCES[name])), next: 0 };
    pools.set(name, pool);
  }
  return pool;
};

/** Creates every player up front so the first sound of a round is not late. */
export const preloadSounds = () => {
  ensureMode();
  try {
    (Object.keys(SOURCES) as SoundName[]).forEach(poolFor);
  } catch {
    // no audio on this device: the game stays silent
  }
};

export const play = (name: SoundName, volume = 1) => {
  if (!enabled) return;
  try {
    ensureMode();
    const pool = poolFor(name);
    const p = pool.players[pool.next];
    pool.next = (pool.next + 1) % pool.players.length;
    p.volume = Math.max(0, Math.min(1, volume));
    p.seekTo(0).catch(() => {});
    p.play();
  } catch {
    // a failed sound never stops the game
  }
};

export const startAmbience = () => {
  if (!enabled) return;
  try {
    ensureMode();
    if (!ambience) {
      ambience = createAudioPlayer(require('../assets/ses/ambiyans.wav'));
      ambience.loop = true;
      ambience.volume = 0.55;
    }
    ambience.play();
  } catch {
    ambience = null;
  }
};

export const stopAmbience = () => {
  try {
    ambience?.pause();
  } catch {
    // ignore
  }
};

export const setSoundEnabled = (on: boolean) => {
  enabled = on;
  if (!on) stopAmbience();
};
