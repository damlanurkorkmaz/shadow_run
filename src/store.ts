import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { charsOf } from './characters';
import type { ResultRow, Seat } from './game/engine';
import { type MapId, mapById } from './game/map';
import type { Profile } from './net/protocol';
import { setSoundEnabled } from './sound';
import { type GlowId, isGlowId } from './game/glow';
import { type Difficulty, type GameMode, isDifficulty, isGameMode, type Side } from './game/types';
import {
  applyRound,
  dayKey,
  freshProgress,
  parseProgress,
  type Progress,
  repairDay,
  type Rewards,
  type RoundStats,
  rollDay,
  unlock as buy,
} from './progress';
import { t } from './i18n';

export type Match = { seats: Seat[]; playerSide: Side; golgeName: string; mapId: MapId; mode?: GameMode };

/** Someone this player shared an online round with (for the friends screen). */
export type RecentPlayer = { id: string; name: string; charId: string; at: number };
const MAX_RECENT = 20;

export type LastResult = {
  winner: Side;
  playerSide: Side;
  playerCaught: boolean;
  rows: ResultRow[];
  collected: number;
  goal: number;
  seconds: number;
  /** What the round paid out: lights, quests, badges. */
  rewards?: Rewards;
};

type State = {
  kacakChar: string;
  golgeChar: string;
  lights: number;
  rounds: number;
  sound: boolean;
  tutorialDone: boolean;
  /** Map for single-player rounds, picked on the map screen. */
  mapId: MapId;
  /** Offline rounds: game mode and how well the opposing bots play. */
  mode: GameMode;
  difficulty: Difficulty;
  /** Online account, when there is one. The token itself is kept in the keychain (account.ts). */
  profile: Profile | null;
  /** The current round is an online one. */
  online: boolean;
  match: Match | null;
  last: LastResult | null;
  /** Wallet, unlocks, daily quests and badges. */
  progress: Progress;
  /** Lantern colour of the player's runners. */
  glow: GlowId;
  /** People from recent online rounds, newest first. */
  recent: RecentPlayer[];
};

const KEY = 'golge-kovalamaca/profil-v1';

let state: State = {
  kacakChar: 'fener',
  golgeChar: 'murekkep',
  lights: 0,
  rounds: 0,
  sound: true,
  tutorialDone: false,
  mapId: 'kosk',
  mode: 'klasik',
  // a brand-new player starts against easy bots; they can change it on the map screen
  difficulty: 'kolay',
  profile: null,
  online: false,
  match: null,
  last: null,
  progress: freshProgress(0, []),
  glow: 'sicak',
  recent: [],
};
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const persist = () => {
  const { kacakChar, golgeChar, lights, rounds, sound, tutorialDone, mapId, mode, difficulty, profile, progress, glow, recent } = state;
  AsyncStorage.setItem(
    KEY,
    JSON.stringify({ kacakChar, golgeChar, lights, rounds, sound, tutorialDone, mapId, mode, difficulty, profile, progress, glow, recent }),
  ).catch(() => {});
};

export const setStore = (patch: Partial<State>) => {
  state = { ...state, ...patch };
  if (patch.sound !== undefined) setSoundEnabled(patch.sound);
  emit();
  persist();
};

export const getStore = () => state;

export const useStore = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );

export const loadProfile = async () => {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return;
    const saved = JSON.parse(raw) as Partial<State>;
    state = {
      ...state,
      kacakChar: typeof saved.kacakChar === 'string' ? saved.kacakChar : state.kacakChar,
      golgeChar: typeof saved.golgeChar === 'string' ? saved.golgeChar : state.golgeChar,
      lights: typeof saved.lights === 'number' ? saved.lights : 0,
      rounds: typeof saved.rounds === 'number' ? saved.rounds : 0,
      sound: typeof saved.sound === 'boolean' ? saved.sound : true,
      tutorialDone: typeof saved.tutorialDone === 'boolean' ? saved.tutorialDone : false,
      mapId: mapById(saved.mapId).id,
      mode: isGameMode(saved.mode) ? saved.mode : 'klasik',
      // players from before difficulty levels already know the game: they keep normal bots
      difficulty: isDifficulty(saved.difficulty) ? saved.difficulty : 'normal',
      profile: saved.profile && typeof saved.profile === 'object' ? (saved.profile as Profile) : null,
      glow: isGlowId(saved.glow) ? saved.glow : 'sicak',
      recent: Array.isArray(saved.recent)
        ? (saved.recent as unknown[])
            .filter(
              (r): r is RecentPlayer =>
                !!r && typeof r === 'object' && typeof (r as RecentPlayer).id === 'string' && typeof (r as RecentPlayer).name === 'string',
            )
            .slice(0, MAX_RECENT)
        : [],
    };
    // Profiles from before the wallet: lights earned so far become spendable, and the
    // characters already in use stay theirs.
    const kept = parseProgress(saved.progress);
    state.progress = kept ? repairDay(kept) : freshProgress(state.lights, [state.kacakChar, state.golgeChar]);
    setSoundEnabled(state.sound);
    emit();
  } catch {
    // a broken profile only loses the character choice
  }
};

/** Today's quests, refreshed when the day has changed since the app opened. */
export const refreshDay = () => {
  const today = dayKey();
  if (state.progress.day !== today) setStore({ progress: rollDay(state.progress, today) });
};

/** Pays a finished round into the wallet, quests and badges; the results screen shows the rewards. */
export const finishRound = (stats: RoundStats): Rewards => {
  const { progress, rewards } = applyRound(state.progress, stats);
  setStore({ progress, last: state.last ? { ...state.last, rewards } : state.last });
  return rewards;
};

/** Buys a character or lantern colour; false when there aren't enough lights. */
export const unlockItem = (id: string) => {
  const got = buy(state.progress, id);
  if (!got) return false;
  setStore({ progress: got.progress });
  return true;
};

/** Remembers the people from an online round (bots and this player left out). */
export const rememberPlayers = (rows: { id: string; name: string; charId: string }[]) => {
  const me = state.profile?.id;
  const now = Date.now();
  const fresh = rows.filter((r) => r.id !== me && !/^bot\d+$/.test(r.id)).map((r) => ({ id: r.id, name: r.name, charId: r.charId, at: now }));
  if (!fresh.length) return;
  const ids = new Set(fresh.map((r) => r.id));
  setStore({ recent: [...fresh, ...state.recent.filter((r) => !ids.has(r.id))].slice(0, MAX_RECENT) });
};

export const isUnlocked = (id: string) => state.progress.unlocked.includes(id);

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Draws roles for a new round: one shadow among four, the rest runners. */
export const drawMatch = (): Match => {
  const playerSide: Side = Math.random() < 0.25 ? 'golge' : 'kacak';
  const names = [...t.botNames].sort(() => Math.random() - 0.5).slice(0, 3);
  const kacakPool = charsOf('kacak').map((c) => c.id);
  const golgePool = charsOf('golge').map((c) => c.id);
  const seats: Seat[] = [
    {
      id: 'sen',
      name: t.you,
      side: playerSide,
      charId: playerSide === 'golge' ? state.golgeChar : state.kacakChar,
      isPlayer: true,
      glow: state.glow,
    },
  ];
  const golgeSeat = playerSide === 'golge' ? -1 : Math.floor(Math.random() * 3);
  names.forEach((name, i) => {
    const side: Side = i === golgeSeat ? 'golge' : 'kacak';
    const others = (side === 'golge' ? golgePool : kacakPool).filter((id) => id !== seats[0].charId);
    seats.push({ id: `bot${i}`, name, side, charId: pick(others.length ? others : kacakPool), isPlayer: false });
  });
  const golge = seats.find((s) => s.side === 'golge')!;
  return { seats, playerSide, golgeName: golge.name, mapId: state.mapId, mode: state.mode };
};
