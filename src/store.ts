import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import { charsOf } from './characters';
import type { ResultRow, Seat } from './game/engine';
import { type MapId, mapById } from './game/map';
import type { Side } from './game/types';
import type { Profile } from './net/protocol';
import { setSoundEnabled } from './sound';
import { t } from './i18n';

export type Match = { seats: Seat[]; playerSide: Side; golgeName: string; mapId: MapId };

export type LastResult = {
  winner: Side;
  playerSide: Side;
  playerCaught: boolean;
  rows: ResultRow[];
  collected: number;
  goal: number;
  seconds: number;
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
  /** Online account, when there is one. The token itself is kept in the keychain (account.ts). */
  profile: Profile | null;
  /** The current round is an online one. */
  online: boolean;
  match: Match | null;
  last: LastResult | null;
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
  profile: null,
  online: false,
  match: null,
  last: null,
};
const listeners = new Set<() => void>();

const emit = () => listeners.forEach((l) => l());

const persist = () => {
  const { kacakChar, golgeChar, lights, rounds, sound, tutorialDone, mapId, profile } = state;
  AsyncStorage.setItem(
    KEY,
    JSON.stringify({ kacakChar, golgeChar, lights, rounds, sound, tutorialDone, mapId, profile }),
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
      profile: saved.profile && typeof saved.profile === 'object' ? (saved.profile as Profile) : null,
    };
    setSoundEnabled(state.sound);
    emit();
  } catch {
    // a broken profile only loses the character choice
  }
};

// names that read naturally in both Turkish and English
const BOT_NAMES = ['Ada', 'Can', 'Ela', 'Mia', 'Leo', 'Kai'];

const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];

/** Draws roles for a new round: one shadow among four, the rest runners. */
export const drawMatch = (): Match => {
  const playerSide: Side = Math.random() < 0.25 ? 'golge' : 'kacak';
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5).slice(0, 3);
  const kacakPool = charsOf('kacak').map((c) => c.id);
  const golgePool = charsOf('golge').map((c) => c.id);
  const seats: Seat[] = [
    {
      id: 'sen',
      name: t.you,
      side: playerSide,
      charId: playerSide === 'golge' ? state.golgeChar : state.kacakChar,
      isPlayer: true,
    },
  ];
  const golgeSeat = playerSide === 'golge' ? -1 : Math.floor(Math.random() * 3);
  names.forEach((name, i) => {
    const side: Side = i === golgeSeat ? 'golge' : 'kacak';
    const others = (side === 'golge' ? golgePool : kacakPool).filter((id) => id !== seats[0].charId);
    seats.push({ id: `bot${i}`, name, side, charId: pick(others.length ? others : kacakPool), isPlayer: false });
  });
  const golge = seats.find((s) => s.side === 'golge')!;
  return { seats, playerSide, golgeName: golge.name, mapId: state.mapId };
};
