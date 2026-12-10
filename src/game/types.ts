import type { GameMap } from './map';

export type Side = 'kacak' | 'golge';
/** `kucuk` is a caught runner that now helps the shadow. */
export type ActorRole = Side | 'kucuk';

/** klasik: a caught runner becomes a little shadow. bulasma: a caught runner becomes a Shadow too. */
export type GameMode = 'klasik' | 'bulasma';
export const GAME_MODES: readonly GameMode[] = ['klasik', 'bulasma'];
export const isGameMode = (x: unknown): x is GameMode => x === 'klasik' || x === 'bulasma';

/** How well the bots on the other side play. */
export type Difficulty = 'kolay' | 'normal' | 'zor';
export const DIFFICULTIES: readonly Difficulty[] = ['kolay', 'normal', 'zor'];
export const isDifficulty = (x: unknown): x is Difficulty => x === 'kolay' || x === 'normal' || x === 'zor';

export type Rect = { x: number; y: number; w: number; h: number };

export type BotMemory = {
  tx: number;
  ty: number;
  /** Seconds left before the bot picks a new wander point. */
  retarget: number;
  stuck: number;
  lastX: number;
  lastY: number;
  /** The light this runner is heading for, so runners spread over different lights. */
  orbId?: number;
  /** Seconds until the runner reconsiders which light to go for. */
  orbCheck?: number;
};

export type Actor = {
  id: string;
  name: string;
  role: ActorRole;
  charId: string;
  /** The local viewer of this device. */
  isPlayer: boolean;
  /** Moved by a person (this device or, online, someone else) rather than a bot. */
  controlled: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  /** Facing angle in radians; the lantern points this way. */
  dir: number;
  lanternOn: boolean;
  /** Lantern colour id (glow.ts). */
  glow?: string;
  battery: number;
  stillTime: number;
  slowUntil: number;
  /** Shadow only: lit by a lantern this frame. */
  revealed: boolean;
  dashUntil: number;
  dashReadyAt: number;
  touchReadyAt: number;
  stepAcc: number;
  stepSide: 1 | -1;
  orbs: number;
  caught: number;
  survived: boolean;
  /** 1 = normal speed. The tutorial slows or freezes its shadow with this; easy and hard bots too. */
  speedScale: number;
  /** Bots only: how well this bot plays. */
  skill?: Difficulty;
  /** Infection mode: a runner who was caught and now hunts. charId then shows the Shadow; baseChar is who they were. */
  infected?: boolean;
  baseChar?: string;
  /** Caught at least once this round (a freed runner keeps this). */
  wasCaught?: boolean;
  /** Infection mode: runners caught while this actor was a turned Shadow. */
  infCatches?: number;
  /** Infection mode: when this actor last turned back into a Runner. */
  freedAt?: number;
  bot: BotMemory;
};

export type Orb = { id: number; x: number; y: number; born: number };

export type Footprint = { x: number; y: number; angle: number; born: number };

export type GameEvent =
  | { type: 'orb'; actorId: string }
  | { type: 'caught'; actorId: string; byId: string }
  /** Infection mode: a turned Shadow caught someone and is a Runner again. */
  | { type: 'freed'; actorId: string }
  | { type: 'blackout' }
  | { type: 'dash'; actorId: string }
  | { type: 'end' };

export type Phase = 'play' | 'end';

export type GameState = {
  t: number;
  duration: number;
  goal: number;
  collected: number;
  /** How many light orbs stay on the map at once; 0 = placed by hand (tutorial). */
  activeOrbs: number;
  /** Tutorial: the shadow cannot catch anyone. */
  noCatch: boolean;
  mode: GameMode;
  actors: Actor[];
  orbs: Orb[];
  nextOrbId: number;
  footprints: Footprint[];
  blackoutUntil: number;
  blackoutUsed: boolean;
  phase: Phase;
  winner: Side | null;
  events: GameEvent[];
  map: GameMap;
  rand: () => number;
};

export type Input = {
  /** Joystick vector, length 0..1. */
  mx: number;
  my: number;
  toggleLantern: boolean;
  dash: boolean;
  blackout: boolean;
  /** Bots only: point the lantern this way instead of the walking direction. */
  aim?: number;
};

export const EMPTY_INPUT: Input = { mx: 0, my: 0, toggleLantern: false, dash: false, blackout: false };
