/*
 * Progress: the light wallet, things to unlock, daily quests with a streak, and badges.
 * Pure functions on plain data (the store keeps it on the phone), so it is easy to test.
 */
import type { MapId } from './game/map';
import type { Difficulty, Side } from './game/types';

/** What one finished round looked like for this player. */
export type RoundStats = {
  /** The side the draw gave the player. */
  role: 'kacak' | 'golge';
  /** The side the player ended on: in infection mode a caught runner ends on the Shadow's side. */
  team: Side;
  /** The player's final side won. */
  won: boolean;
  /** The player ended the round caught (a little shadow). */
  caught: boolean;
  /** Lights the player picked up. */
  orbs: number;
  /** Runners the player caught as the Shadow. */
  catches: number;
  /** Infection mode: runners the player caught after being turned. */
  infCatches?: number;
  /** Lights the round pays into the wallet. */
  points: number;
  /** Seconds the Shadow stood in this player's lantern light. */
  lightTime: number;
  map: MapId;
  online: boolean;
  /** Seconds left on the clock when the round ended. */
  timeLeft: number;
  /** The Shadow caught every runner. */
  allCaught: boolean;
  /** The Shadow used Blackout this round. */
  blackout: boolean;
  /** Offline rounds: how well the bots played. Hard pays a bonus. */
  difficulty?: Difficulty;
};

/** Extra share of the round's lights for beating hard bots. */
export const HARD_BONUS = 0.25;

/** Prices in lights (a round pays roughly 300–1000). Anything not listed (and not here) is free from the start. */
export const PRICES: Record<string, number> = {
  baykus: 2000,
  mantar: 3500,
  kivilcim: 6000,
  perde: 3000,
  dolap: 5000,
  buz: 1500,
  zumrut: 2500,
  gul: 3500,
  mor: 4500,
};
export const FREE = ['fener', 'mumkedi', 'bocu', 'kurbaga', 'murekkep', 'sicak'];
const CHARACTERS_FOR_SALE = ['baykus', 'mantar', 'kivilcim', 'perde', 'dolap'];

export type QuestId =
  | 'play'
  | 'lights'
  | 'winRunner'
  | 'survive'
  | 'lightTime'
  | 'catch'
  | 'online'
  | 'sera'
  | 'kutuphane'
  | 'infect';

type QuestDef = {
  id: QuestId;
  target: number;
  reward: number;
  /** Needs the Shadow role, which the draw decides: at most one such quest a day. */
  shadow?: boolean;
  /** Needs a particular map or mode: at most one such quest a day. */
  map?: boolean;
  count: (r: RoundStats) => number;
};

export const QUESTS: QuestDef[] = [
  { id: 'play', target: 2, reward: 300, count: () => 1 },
  { id: 'lights', target: 15, reward: 400, count: (r) => r.orbs },
  { id: 'winRunner', target: 1, reward: 400, count: (r) => (r.team === 'kacak' && r.won ? 1 : 0) },
  { id: 'survive', target: 1, reward: 300, count: (r) => (r.role === 'kacak' && !r.caught ? 1 : 0) },
  { id: 'lightTime', target: 10, reward: 400, count: (r) => r.lightTime },
  { id: 'catch', target: 3, reward: 500, shadow: true, count: (r) => r.catches },
  { id: 'online', target: 1, reward: 400, count: (r) => (r.online ? 1 : 0) },
  { id: 'sera', target: 1, reward: 250, map: true, count: (r) => (r.map === 'sera' ? 1 : 0) },
  { id: 'kutuphane', target: 1, reward: 250, map: true, count: (r) => (r.map === 'kutuphane' ? 1 : 0) },
  { id: 'infect', target: 1, reward: 400, map: true, count: (r) => r.infCatches ?? 0 },
];
export const questById = (id: QuestId) => QUESTS.find((q) => q.id === id)!;
export const DAILY_BONUS = 600;

export type BadgeId =
  | 'first'
  | 'lights100'
  | 'lights1000'
  | 'untouched'
  | 'lastSecond'
  | 'hunter'
  | 'allCaught'
  | 'lantern20'
  | 'blackout'
  | 'explorer'
  | 'social'
  | 'streak7'
  | 'collector'
  | 'bulasici';

type BadgeDef = { id: BadgeId; reward: number; check: (p: Progress, r?: RoundStats) => boolean };

export const BADGES: BadgeDef[] = [
  { id: 'first', reward: 200, check: (p) => p.career.rounds >= 1 },
  { id: 'lights100', reward: 500, check: (p) => p.career.lights >= 100 },
  { id: 'lights1000', reward: 2000, check: (p) => p.career.lights >= 1000 },
  { id: 'untouched', reward: 500, check: (_, r) => !!r && r.team === 'kacak' && r.won && !r.caught },
  { id: 'lastSecond', reward: 750, check: (_, r) => !!r && r.team === 'kacak' && r.won && r.timeLeft <= 10 },
  { id: 'hunter', reward: 750, check: (_, r) => !!r && r.role === 'golge' && r.catches >= 3 },
  { id: 'allCaught', reward: 1000, check: (_, r) => !!r && r.role === 'golge' && r.allCaught },
  { id: 'lantern20', reward: 750, check: (_, r) => !!r && r.lightTime >= 20 },
  { id: 'blackout', reward: 750, check: (_, r) => !!r && r.team === 'kacak' && r.won && r.blackout && !r.caught },
  { id: 'explorer', reward: 1000, check: (p) => ['kosk', 'sera', 'kutuphane'].every((m) => p.career.mapsWon.includes(m as MapId)) },
  { id: 'social', reward: 750, check: (p) => p.career.online >= 5 },
  { id: 'bulasici', reward: 750, check: (_, r) => !!r && (r.infCatches ?? 0) >= 2 },
  { id: 'streak7', reward: 1500, check: (p) => p.streak >= 7 },
  { id: 'collector', reward: 2000, check: (p) => CHARACTERS_FOR_SALE.every((c) => p.unlocked.includes(c)) },
];

export type Progress = {
  /** Lights to spend. */
  wallet: number;
  unlocked: string[];
  /** Today's quests (local date, YYYY-MM-DD). */
  day: string;
  quests: QuestId[];
  /** Progress towards each of today's quests. */
  qp: number[];
  qdone: boolean[];
  bonus: boolean;
  /** Days in a row with at least one finished quest, and the last such day. */
  streak: number;
  streakDay: string;
  badges: BadgeId[];
  career: { rounds: number; online: number; lights: number; mapsWon: MapId[] };
};

export type Rewards = {
  points: number;
  /** Extra lights for a round against hard bots. */
  hard?: number;
  quests: { id: QuestId; reward: number }[];
  bonus: number;
  badges: { id: BadgeId; reward: number }[];
  streak: number;
};

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const prevDay = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
};

/** Three quests for the day, the same for everyone that day, never two that hang on the draw or the map. */
export const dailyQuests = (day: string): QuestId[] => {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const rand = () => {
    h = (Math.imul(h, 1664525) + 1013904223) >>> 0;
    return h / 4294967296;
  };
  const pool = [...QUESTS].sort((a, b) => a.id.localeCompare(b.id));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const out: QuestDef[] = [];
  for (const q of pool) {
    if (q.shadow && out.some((o) => o.shadow)) continue;
    if (q.map && out.some((o) => o.map)) continue;
    out.push(q);
    if (out.length === 3) break;
  }
  return out.map((q) => q.id);
};

/** The streak still counts if a quest was finished today or yesterday. */
export const liveStreak = (p: Progress, today: string) => (p.streakDay === today || p.streakDay === prevDay(today) ? p.streak : 0);

/** Quest rewards grow 10% per streak day, up to +50%. */
export const streakBoost = (streak: number) => 1 + Math.min(streak, 5) * 0.1;

export const freshProgress = (wallet: number, owned: string[], today = dayKey()): Progress => ({
  wallet,
  unlocked: [...new Set([...FREE, ...owned])],
  day: today,
  quests: dailyQuests(today),
  qp: [0, 0, 0],
  qdone: [false, false, false],
  bonus: false,
  streak: 0,
  streakDay: '',
  badges: [],
  career: { rounds: 0, online: 0, lights: 0, mapsWon: [] },
});

/** New quests when the day has changed. */
export const rollDay = (p: Progress, today = dayKey()): Progress =>
  p.day === today ? p : { ...p, day: today, quests: dailyQuests(today), qp: [0, 0, 0], qdone: [false, false, false], bonus: false };

const awardBadges = (p: Progress, r: RoundStats | undefined, got: Rewards['badges']) => {
  for (const b of BADGES) {
    if (p.badges.includes(b.id) || !b.check(p, r)) continue;
    p.badges = [...p.badges, b.id];
    p.wallet += b.reward;
    got.push({ id: b.id, reward: b.reward });
  }
};

/** Pays out a finished round: its lights, quest progress, the daily bonus and any new badges. */
export const applyRound = (prev: Progress, r: RoundStats, today = dayKey()): { progress: Progress; rewards: Rewards } => {
  const p: Progress = { ...rollDay(prev, today), career: { ...prev.career } };
  p.qp = [...p.qp];
  p.qdone = [...p.qdone];
  const hard = r.difficulty === 'zor' ? Math.round(r.points * HARD_BONUS) : 0;
  const rewards: Rewards = { points: r.points, ...(hard ? { hard } : null), quests: [], bonus: 0, badges: [], streak: liveStreak(p, today) };
  p.wallet += r.points + hard;
  p.career.rounds += 1;
  p.career.lights += r.orbs;
  if (r.online) p.career.online += 1;
  if (r.won && !p.career.mapsWon.includes(r.map)) p.career.mapsWon = [...p.career.mapsWon, r.map];

  p.quests.forEach((id, i) => {
    if (p.qdone[i]) return;
    const q = questById(id);
    p.qp[i] = Math.min(q.target, p.qp[i] + q.count(r));
    if (p.qp[i] < q.target) return;
    p.qdone[i] = true;
    if (p.streakDay !== today) {
      p.streak = p.streakDay === prevDay(today) ? p.streak + 1 : 1;
      p.streakDay = today;
    }
    const reward = Math.round(q.reward * streakBoost(p.streak));
    p.wallet += reward;
    rewards.quests.push({ id, reward });
  });
  if (!p.bonus && p.qdone.every(Boolean)) {
    p.bonus = true;
    p.wallet += DAILY_BONUS;
    rewards.bonus = DAILY_BONUS;
  }
  rewards.streak = liveStreak(p, today);
  awardBadges(p, r, rewards.badges);
  return { progress: p, rewards };
};

/** Spends lights on a character or a lantern colour. Returns null when it can't be bought. */
export const unlock = (prev: Progress, id: string): { progress: Progress; badges: Rewards['badges'] } | null => {
  const price = PRICES[id];
  if (price === undefined || prev.unlocked.includes(id) || prev.wallet < price) return null;
  const p: Progress = { ...prev, wallet: prev.wallet - price, unlocked: [...prev.unlocked, id] };
  const badges: Rewards['badges'] = [];
  awardBadges(p, undefined, badges);
  return { progress: p, badges };
};

/** Reads saved progress, keeping only what makes sense; null if there is none yet. */
export const parseProgress = (x: unknown): Progress | null => {
  if (!x || typeof x !== 'object') return null;
  const o = x as Record<string, unknown>;
  if (typeof o.wallet !== 'number' || !Array.isArray(o.unlocked)) return null;
  const strs = (v: unknown) => (Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : []);
  const career = (o.career ?? {}) as Record<string, unknown>;
  const quests = strs(o.quests).filter((id): id is QuestId => QUESTS.some((q) => q.id === id));
  const nums = (v: unknown) => (Array.isArray(v) ? v.map((n) => (typeof n === 'number' ? n : 0)) : []);
  return {
    wallet: Math.max(0, Math.floor(o.wallet)),
    unlocked: [...new Set([...FREE, ...strs(o.unlocked)])],
    day: typeof o.day === 'string' ? o.day : '',
    quests: quests.length === 3 ? quests : [],
    qp: nums(o.qp).slice(0, 3),
    qdone: Array.isArray(o.qdone) ? o.qdone.map(Boolean).slice(0, 3) : [],
    bonus: o.bonus === true,
    streak: typeof o.streak === 'number' ? o.streak : 0,
    streakDay: typeof o.streakDay === 'string' ? o.streakDay : '',
    badges: strs(o.badges).filter((b): b is BadgeId => BADGES.some((d) => d.id === b)),
    career: {
      rounds: typeof career.rounds === 'number' ? career.rounds : 0,
      online: typeof career.online === 'number' ? career.online : 0,
      lights: typeof career.lights === 'number' ? career.lights : 0,
      mapsWon: strs(career.mapsWon) as MapId[],
    },
  };
};

/** A saved progress whose quest list is broken starts the day over. */
export const repairDay = (p: Progress, today = dayKey()): Progress =>
  rollDay(p.quests.length === 3 && p.qp.length === 3 && p.qdone.length === 3 ? p : { ...p, day: '' }, today);
