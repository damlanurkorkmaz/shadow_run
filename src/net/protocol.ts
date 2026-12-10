/**
 * Messages between the app and the game server. Shared by both sides, so it must not import
 * anything from React Native.
 */
import type { MapId } from '../game/map';
import type { ResultRow, Seat } from '../game/engine';
import type { ActorRole, GameEvent, GameMode, GameState, Side } from '../game/types';

/** Bump when the map or the messages change: older apps are asked to update. */
export const PROTOCOL_VERSION = 5;

export const KACAK_IDS = ['fener', 'mumkedi', 'bocu', 'kurbaga', 'baykus', 'mantar', 'kivilcim'] as const;
export const GOLGE_IDS = ['murekkep', 'perde', 'dolap'] as const;

export type Profile = {
  id: string;
  name: string;
  kacakChar: string;
  golgeChar: string;
  lights: number;
  rounds: number;
  wins: number;
};

export type LobbyPlayer = {
  id: string;
  name: string;
  kacakChar: string;
  golgeChar: string;
  host: boolean;
  connected: boolean;
  /** Pressed Rematch on the results screen. */
  again?: boolean;
};

/** Quick messages a player can send to their team during a round. */
export const SAY_IDS = ['buraya', 'kac', 'golge', 'isik', 'yardim', 'tamam'] as const;
export type SayId = (typeof SAY_IDS)[number];
export const isSayId = (x: unknown): x is SayId => typeof x === 'string' && (SAY_IDS as readonly string[]).includes(x);

export type FriendInfo = {
  id: string;
  name: string;
  kacakChar: string;
  /** Has the app open and connected. */
  online: boolean;
  /** In a round right now. */
  busy: boolean;
};

/** Why a player is reported. */
export const REPORT_REASONS = ['name', 'voice', 'behavior', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];
export const isReportReason = (x: unknown): x is ReportReason =>
  typeof x === 'string' && (REPORT_REASONS as readonly string[]).includes(x);

/** Someone this player blocked. */
export type BlockedInfo = { id: string; name: string; kacakChar: string };

/** Friends one can keep; the server refuses more. */
export const MAX_FRIENDS = 100;

export type RoomPhase = 'lobby' | 'draw' | 'play';

export type RoomInfo = {
  code: string;
  players: LobbyPlayer[];
  phase: RoomPhase;
  fillBots: boolean;
  /** Map the host picked for the next round. */
  map: MapId;
  /** Game mode the host picked; missing from older servers means klasik. */
  mode?: GameMode;
  round: number;
};

export type ClientMsg =
  | { t: 'hello'; token: string; v: number }
  | { t: 'create' }
  | { t: 'join'; code: string }
  | { t: 'leave' }
  | { t: 'bots'; on: boolean }
  | { t: 'map'; id: MapId }
  | { t: 'mode'; id: GameMode }
  | { t: 'start' }
  /** Asks for a token to join this room's team radio. */
  | { t: 'voice' }
  /** Stick vector plus one-shot buttons: l = lantern toggle, d = dash, b = blackout. */
  /** a: the lantern's fixed direction while the lantern button is held (walk backwards with the light on the Shadow) */
  | { t: 'in'; mx: number; my: number; l?: 1; d?: 1; b?: 1; a?: number }
  | { t: 'ping'; n: number }
  /** Cosmetic choices: the lantern colour others see in this player's rounds. Old servers ignore it. */
  | { t: 'look'; glow: string }
  /** Results screen: play again with the same room. The round starts when every connected player asked. */
  | { t: 'again' }
  /** A quick message to the team, shown where the sender stands. */
  | { t: 'say'; id: SayId }
  | { t: 'friends' }
  | { t: 'friend'; id: string; on: boolean }
  /** Calls a friend into the room this player is in. */
  | { t: 'invite'; to: string }
  /** Blocked players can't invite you, join your room, or reach you by voice or quick message. */
  | { t: 'block'; id: string; on: boolean }
  | { t: 'report'; id: string; reason: ReportReason };

export type DrawInfo = { seats: Seat[]; golgeId: string; startsIn: number; map: MapId; mode?: GameMode };

export type EndInfo = {
  winner: Side;
  rows: ResultRow[];
  collected: number;
  goal: number;
  seconds: number;
};

export type ActorSnap = {
  id: string;
  r: ActorRole;
  x: number;
  y: number;
  vx: number;
  vy: number;
  d: number;
  l: 0 | 1;
  rv: 0 | 1;
  st: number;
  du: number;
  dr: number;
  b: number;
  o: number;
  c: number;
  /** The shadow is out of this viewer's sight: position is only a rough hint (or absent). */
  h?: 1;
};

export type Snapshot = {
  tm: number;
  du: number;
  c: number;
  g: number;
  bo: number;
  bu: 0 | 1;
  ph: 'play' | 'end';
  a: ActorSnap[];
  o: [number, number, number][];
  f: [number, number, number, number][];
  e: GameEvent[];
};

export type ServerMsg =
  | { t: 'hi'; profile: Profile }
  /** Team radio: where to connect and a short-lived token for it. */
  | { t: 'voice'; url: string; token: string }
  | { t: 'room'; room: RoomInfo }
  | { t: 'left' }
  | ({ t: 'draw' } & DrawInfo)
  | ({ t: 's' } & Snapshot)
  | ({ t: 'end' } & EndInfo)
  | { t: 'err'; code: string; msg: string }
  | { t: 'pong'; n: number }
  | { t: 'said'; from: string; id: SayId; x: number; y: number }
  | { t: 'friends'; list: FriendInfo[] }
  | { t: 'invited'; from: { id: string; name: string; kacakChar: string }; code: string }
  | { t: 'blocks'; list: BlockedInfo[] }
  | { t: 'reported'; id: string };

const r1 = (v: number) => Math.round(v * 10) / 10;
const r2 = (v: number) => Math.round(v * 100) / 100;

/** How far away a runner still feels the unseen shadow (heartbeat, eyes in the dark). */
export const HINT_RANGE = 260;

/**
 * The round as one player is allowed to see it. Runners do not get the shadow's position
 * while it is unlit, except as a hint when it is close enough to hear.
 */
export const snapshotFor = (s: GameState, viewerId: string, events: GameEvent[], nearSense: number): Snapshot => {
  const viewer = s.actors.find((a) => a.id === viewerId);
  const actors: ActorSnap[] = [];
  for (const a of s.actors) {
    const snap: ActorSnap = {
      id: a.id,
      r: a.role,
      x: r1(a.x),
      y: r1(a.y),
      vx: r1(a.vx),
      vy: r1(a.vy),
      d: r2(a.dir),
      l: a.lanternOn ? 1 : 0,
      rv: a.revealed ? 1 : 0,
      st: r1(a.stillTime),
      du: r2(a.dashUntil),
      dr: r2(a.dashReadyAt),
      b: Math.round(a.battery),
      o: a.orbs,
      c: a.caught,
    };
    if (a.role === 'golge' && viewer && viewer.role === 'kacak' && !a.revealed) {
      const d = Math.hypot(a.x - viewer.x, a.y - viewer.y);
      if (d >= nearSense) {
        snap.h = 1;
        if (d > HINT_RANGE) {
          // far and dark: nothing useful leaks, not even the direction
          snap.x = -9999;
          snap.y = -9999;
          snap.vx = 0;
          snap.vy = 0;
        }
      }
    }
    actors.push(snap);
  }
  return {
    tm: r2(s.t),
    du: s.duration,
    c: s.collected,
    g: s.goal,
    bo: r2(s.blackoutUntil),
    bu: s.blackoutUsed ? 1 : 0,
    ph: s.phase,
    a: actors,
    o: s.orbs.map((o) => [o.id, r1(o.x), r1(o.y)]),
    f: s.footprints.map((f) => [r1(f.x), r1(f.y), r2(f.angle), r2(f.born)]),
    e: events,
  };
};

const CODE_CHARS = 'ABCDEFGHJKLMNPRSTUVWXYZ23456789';
export const isRoomCode = (v: string) => /^[A-Z2-9]{4}$/.test(v) && [...v].every((c) => CODE_CHARS.includes(c));
export const makeRoomCode = (rand: () => number) =>
  Array.from({ length: 4 }, () => CODE_CHARS[Math.floor(rand() * CODE_CHARS.length)]).join('');

export const cleanName = (raw: unknown) => {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\s+/g, ' ').trim();
  if (name.length < 2 || name.length > 16) return null;
  if (!/^[\p{L}\p{N} _.-]+$/u.test(name)) return null;
  return name;
};
