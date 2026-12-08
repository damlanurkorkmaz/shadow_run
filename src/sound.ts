import { type AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';

/* Sounds are synthesised by tools/make_sounds.py. */
const SOURCES = {
  kalp: require('../assets/ses/kalp.wav'),
  isik: require('../assets/ses/isik.wav'),
  fener_ac: require('../assets/ses/fener_ac.wav'),
  fener_kapa: require('../assets/ses/fener_kapa.wav'),
  karartma: require('../assets/ses/karartma.wav'),
  atil: require('../assets/ses/atil.wav'),
  adim: require('../assets/ses/adim.wav'),
  tik: require('../assets/ses/tik.wav'),
  kazandi: require('../assets/ses/kazandi.wav'),
  kaybetti: require('../assets/ses/kaybetti.wav'),
  dehset: require('../assets/ses/dehset.wav'),
} as const;

export type SoundName = keyof typeof SOURCES;

/** Sounds that can overlap get a few players each. */
const POOL: Partial<Record<SoundName, number>> = { adim: 3, isik: 2, tik: 2, kalp: 2 };

const pools = new Map<SoundName, { players: AudioPlayer[]; next: number }>();
let enabled = true;
let modeSet = false;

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

/* ---------- background music (tools/make_music.py) ---------- */

const MUSIC = {
  menu: { source: require('../assets/ses/muzik_menu.m4a'), volume: 0.5 },
  oyun: { source: require('../assets/ses/muzik_oyun.m4a'), volume: 0.4 },
} as const;

export type MusicName = keyof typeof MUSIC;

const musicPlayers = new Map<MusicName, AudioPlayer>();
const fades = new Map<MusicName, ReturnType<typeof setInterval>>();
let wanted: MusicName | null = null;
/** Reasons the music is held silent: the pause menu, the app being in the background. */
const holds = new Set<'mola' | 'arka'>();

const musicPlayer = (name: MusicName) => {
  let p = musicPlayers.get(name);
  if (!p) {
    p = createAudioPlayer(MUSIC[name].source);
    p.loop = true;
    p.volume = 0;
    musicPlayers.set(name, p);
  }
  return p;
};

/** Moves a track's volume to `to` over `ms`, pausing it when it reaches silence. */
const fadeTo = (name: MusicName, to: number, ms = 600) => {
  const p = musicPlayers.get(name);
  if (!p) return;
  const old = fades.get(name);
  if (old) clearInterval(old);
  if (to > 0 && !p.playing) p.play();
  const from = p.volume;
  const steps = Math.max(1, Math.round(ms / 40));
  let i = 0;
  const id = setInterval(() => {
    i += 1;
    try {
      p.volume = from + ((to - from) * i) / steps;
      if (i >= steps) {
        clearInterval(id);
        fades.delete(name);
        if (to === 0) p.pause();
      }
    } catch {
      clearInterval(id);
      fades.delete(name);
    }
  }, 40);
  fades.set(name, id);
};

const applyMusic = (fadeMs = 900) => {
  try {
    ensureMode();
    const on = enabled && holds.size === 0 ? wanted : null;
    if (on) musicPlayer(on);
    (Object.keys(MUSIC) as MusicName[]).forEach((name) => {
      if (name === on) fadeTo(name, MUSIC[name].volume, fadeMs);
      else if (musicPlayers.has(name)) fadeTo(name, 0, Math.min(500, fadeMs));
    });
  } catch {
    // no audio: stay quiet
  }
};

/** Chooses the background track (null for silence) and cross-fades to it. */
export const setMusic = (name: MusicName | null, fadeMs?: number) => {
  if (name === wanted) return;
  wanted = name;
  applyMusic(fadeMs);
};

/** Lowers the playing track while the shadow is close (0 = normal, 1 = quietest) so the heartbeat comes through. */
export const duckMusic = (amount: number) => {
  if (!wanted || holds.size > 0 || !enabled || fades.has(wanted)) return;
  const p = musicPlayers.get(wanted);
  if (!p) return;
  const v = MUSIC[wanted].volume * (1 - 0.55 * Math.max(0, Math.min(1, amount)));
  if (Math.abs(p.volume - v) > 0.01) {
    try {
      p.volume = v;
    } catch {
      // player gone
    }
  }
};

/** Silences the music for a reason until that same reason releases it. */
export const holdMusic = (reason: 'mola' | 'arka', hold: boolean) => {
  if (hold === holds.has(reason)) return;
  if (hold) holds.add(reason);
  else holds.delete(reason);
  applyMusic();
};

export const setSoundEnabled = (on: boolean) => {
  enabled = on;
  applyMusic();
};
