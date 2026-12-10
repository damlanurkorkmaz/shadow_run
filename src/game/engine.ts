import { botInput } from './ai';
import { collide, dist, inCone, isBreathing, randFree } from './geom';
import { ESKI_KOSK, type GameMap, inLightPool } from './map';
import { TUNING } from './tuning';
import { type Actor, type Difficulty, EMPTY_INPUT, type GameMode, type GameState, type Input, type Side } from './types';

export type Seat = {
  id: string;
  name: string;
  side: Side;
  charId: string;
  isPlayer: boolean;
  /** A person plays this seat. Defaults to isPlayer; online every human seat sets it. */
  human?: boolean;
  /** Lantern colour (see glow.ts); the warm default when missing. */
  glow?: string;
};

const makeActor = (seat: Seat, x: number, y: number): Actor => ({
  id: seat.id,
  name: seat.name,
  role: seat.side,
  charId: seat.charId,
  isPlayer: seat.isPlayer,
  controlled: seat.human ?? seat.isPlayer,
  ...(seat.glow ? { glow: seat.glow } : null),
  x,
  y,
  vx: 0,
  vy: 0,
  r: seat.side === 'golge' ? TUNING.golgeRadius : TUNING.kacakRadius,
  dir: seat.side === 'golge' ? Math.PI / 2 : -Math.PI / 2,
  lanternOn: false,
  battery: 100,
  stillTime: 0,
  slowUntil: 0,
  revealed: false,
  dashUntil: 0,
  dashReadyAt: 0,
  touchReadyAt: 0,
  stepAcc: 0,
  stepSide: 1,
  orbs: 0,
  caught: 0,
  survived: false,
  speedScale: 1,
  bot: { tx: x, ty: y, retarget: 0, stuck: 0, lastX: x, lastY: y },
});

export type GameOptions = {
  map?: GameMap;
  rand?: () => number;
  duration?: number;
  goal?: number;
  activeOrbs?: number;
  noCatch?: boolean;
  mode?: GameMode;
  /** How well the bots on the other side from the player play (offline only). */
  difficulty?: Difficulty;
};

/** Bot speed by skill; the rest of the skill lives in ai.ts. */
const SKILL_SPEED: Record<Difficulty, number> = { kolay: 0.9, normal: 1, zor: 1.05 };

/** How many lights a runner team of this size has to collect (see TUNING.goalByRunners). */
export const goalFor = (runners: number, mode: GameMode = 'klasik') => {
  const table = mode === 'bulasma' ? TUNING.goalByRunnersInfection : TUNING.goalByRunners;
  return table[Math.max(0, Math.min(table.length - 1, runners))] ?? TUNING.goal;
};

export const createGame = (seats: Seat[], opts: GameOptions = {}): GameState => {
  const map = opts.map ?? ESKI_KOSK;
  const rand = opts.rand ?? Math.random;
  let k = 0;
  const playerSide = seats.find((x) => x.isPlayer)?.side;
  const actors = seats.map((seat) => {
    const p = seat.side === 'golge' ? map.golgeSpawn : map.kacakSpawns[k++ % map.kacakSpawns.length];
    const a = makeActor(seat, p.x, p.y);
    // difficulty only touches the bots the player plays against; teammates stay normal
    if (opts.difficulty && opts.difficulty !== 'normal' && !a.controlled && seat.side !== playerSide) {
      a.skill = opts.difficulty;
      a.speedScale = SKILL_SPEED[opts.difficulty];
    }
    return a;
  });
  const mode = opts.mode ?? 'klasik';
  const s: GameState = {
    t: 0,
    duration: opts.duration ?? TUNING.duration,
    goal: opts.goal ?? goalFor(seats.filter((x) => x.side === 'kacak').length, mode),
    collected: 0,
    activeOrbs: opts.activeOrbs ?? TUNING.activeOrbs,
    noCatch: opts.noCatch ?? false,
    mode,
    actors,
    orbs: [],
    nextOrbId: 1,
    footprints: [],
    blackoutUntil: 0,
    blackoutUsed: false,
    phase: 'play',
    winner: null,
    events: [],
    map,
    rand,
  };
  fillOrbs(s);
  return s;
};

const fillOrbs = (s: GameState) => {
  const runners = s.actors.filter((a) => a.role === 'kacak');
  while (s.orbs.length < s.activeOrbs) {
    const p = randFree(s.map, s.rand, 22, [...runners, ...s.orbs], 160);
    s.orbs.push({ id: s.nextOrbId++, x: p.x, y: p.y, born: s.t });
  }
};

export const isBlackout = (s: GameState) => s.t < s.blackoutUntil;
export const timeLeft = (s: GameState) => Math.max(0, s.duration - s.t);

/** Current top speed of an actor; the online view uses it to predict the local player. */
export const speedOf = (s: GameState, a: Actor) => baseSpeed(s, a) * a.speedScale;

const baseSpeed = (s: GameState, a: Actor) => {
  if (a.role === 'kucuk') return TUNING.kucukSpeed;
  if (a.role === 'golge') {
    const k = a.infected ? TUNING.infectedSpeed : 1;
    if (s.t < a.dashUntil) return TUNING.dashSpeed * k;
    return TUNING.golgeSpeed * k * (a.revealed ? TUNING.revealedSlow : 1);
  }
  return TUNING.kacakSpeed * (s.t < a.slowUntil ? TUNING.slowFactor : 1);
};

const applyActions = (s: GameState, a: Actor, input: Input) => {
  if (a.role === 'kacak' && input.toggleLantern) {
    if (a.lanternOn) a.lanternOn = false;
    else if (!isBlackout(s) && a.battery > TUNING.batteryMinToLight) a.lanternOn = true;
  }
  if (a.role === 'golge') {
    if (input.dash && s.t >= a.dashReadyAt) {
      a.dashUntil = s.t + TUNING.dashTime;
      a.dashReadyAt = s.t + TUNING.dashCooldown;
      s.events.push({ type: 'dash', actorId: a.id });
    }
    // Blackout belongs to the Shadow the draw picked, not to runners it turned
    if (input.blackout && !s.blackoutUsed && !a.infected) {
      s.blackoutUsed = true;
      s.blackoutUntil = s.t + TUNING.blackoutTime;
      for (const o of s.actors) o.lanternOn = false;
      s.events.push({ type: 'blackout' });
    }
  }
};

const move = (s: GameState, a: Actor, input: Input, dt: number) => {
  const len = Math.hypot(input.mx, input.my);
  const mx = len > 1 ? input.mx / len : input.mx;
  const my = len > 1 ? input.my / len : input.my;
  const sp = speedOf(s, a);
  // a dash keeps going the way the shadow faces even if the stick is released
  const dashing = a.role === 'golge' && s.t < a.dashUntil;
  const tx = dashing ? Math.cos(a.dir) * sp : mx * sp;
  const ty = dashing ? Math.sin(a.dir) * sp : my * sp;
  const k = Math.min(1, dt * 12);
  a.vx += (tx - a.vx) * k;
  a.vy += (ty - a.vy) * k;
  a.x += a.vx * dt;
  a.y += a.vy * dt;
  collide(a, s.map.colliders);

  if (input.aim !== undefined) a.dir = input.aim;
  else if (len > 0.15) a.dir = Math.atan2(my, mx);

  const moving = Math.hypot(a.vx, a.vy) > 15;
  a.stillTime = moving ? 0 : a.stillTime + dt;

  if (a.role === 'golge' && moving) {
    a.stepAcc += dt;
    if (a.stepAcc >= TUNING.stepEvery) {
      a.stepAcc = 0;
      a.stepSide = a.stepSide === 1 ? -1 : 1;
      const side = a.dir + (Math.PI / 2) * a.stepSide;
      s.footprints.push({
        x: a.x + Math.cos(side) * 7,
        y: a.y + Math.sin(side) * 7 + a.r * 0.6,
        angle: a.dir,
        born: s.t,
      });
    }
  }
};

const updateLanterns = (s: GameState, dt: number) => {
  const blackout = isBlackout(s);
  for (const a of s.actors) {
    if (a.role !== 'kacak') {
      a.lanternOn = false;
      continue;
    }
    if (blackout) a.lanternOn = false;
    if (a.lanternOn) {
      a.battery = Math.max(0, a.battery - TUNING.batteryDrain * dt);
      if (a.battery <= 0) a.lanternOn = false;
    } else {
      a.battery = Math.min(100, a.battery + TUNING.batteryRecharge * dt);
    }
  }
  for (const g of s.actors) {
    if (g.role !== 'golge') continue;
    // a runner's lantern or a candlelight pool on the floor shows the shadow (and slows it)
    g.revealed = inLightPool(s.map, g.x, g.y) || s.actors.some((k) => k.role === 'kacak' && inCone(k, g.x, g.y));
  }
};

const resolveContacts = (s: GameState) => {
  for (const g of s.actors) {
    for (const k of s.actors) {
      if (k.role !== 'kacak') continue;
      const d = dist(g.x, g.y, k.x, k.y);
      const justFreed = k.freedAt !== undefined && s.t - k.freedAt < TUNING.infectedGrace;
      if (g.role === 'golge' && !s.noCatch && !justFreed && s.t >= g.touchReadyAt && d < g.r + k.r - 4) {
        if (s.mode === 'bulasma') infect(s, k);
        else {
          k.role = 'kucuk';
          k.touchReadyAt = s.t + TUNING.kucukTouchCooldown;
        }
        k.lanternOn = false;
        k.survived = false;
        k.wasCaught = true;
        g.caught += 1;
        s.events.push({ type: 'caught', actorId: k.id, byId: g.id });
        // a turned Shadow that catches someone is freed: it hands the curse on and runs again
        if (g.infected) {
          g.infCatches = (g.infCatches ?? 0) + 1;
          cure(s, g);
          s.events.push({ type: 'freed', actorId: g.id });
        }
      } else if (g.role === 'kucuk' && d < g.r + k.r && s.t >= g.touchReadyAt) {
        k.slowUntil = s.t + TUNING.slowTime;
        g.touchReadyAt = s.t + TUNING.kucukTouchCooldown;
      }
    }
  }
};

/** The Shadow everyone copies when they are infected: the one the draw picked. */
const firstGolgeChar = (s: GameState) => s.actors.find((a) => a.role === 'golge' && !a.infected)?.charId;

/** Infection mode: the caught runner turns into a Shadow and hunts the rest. */
export const infect = (s: GameState, k: Actor) => {
  k.baseChar = k.baseChar ?? k.charId;
  k.charId = firstGolgeChar(s) ?? k.charId;
  k.role = 'golge';
  k.infected = true;
  k.r = TUNING.golgeRadius;
  // a moment to get going, so it can't tag the runner it was standing next to
  k.dashReadyAt = s.t + TUNING.dashCooldown;
  k.touchReadyAt = s.t + TUNING.infectedGrace;
  k.bot.retarget = 0;
};

/** Infection mode: a turned Shadow becomes a Runner again, looking like itself. */
export const cure = (s: GameState, a: Actor) => {
  a.role = 'kacak';
  a.charId = a.baseChar ?? a.charId;
  a.infected = false;
  a.r = TUNING.kacakRadius;
  a.lanternOn = false;
  a.dashUntil = 0;
  a.freedAt = s.t;
  a.bot.retarget = 0;
  a.bot.orbId = undefined;
};

const collectOrbs = (s: GameState) => {
  for (const a of s.actors) {
    if (a.role !== 'kacak') continue;
    for (let i = s.orbs.length - 1; i >= 0; i--) {
      const o = s.orbs[i];
      if (dist(a.x, a.y, o.x, o.y) < TUNING.orbRadius + a.r) {
        s.orbs.splice(i, 1);
        a.orbs += 1;
        s.collected += 1;
        s.events.push({ type: 'orb', actorId: a.id });
      }
    }
  }
  if (s.collected < s.goal) fillOrbs(s);
};

const checkEnd = (s: GameState) => {
  const runners = s.actors.filter((a) => a.role === 'kacak');
  let winner: Side | null = null;
  if (s.collected >= s.goal) winner = 'kacak';
  else if (runners.length === 0 || s.t >= s.duration) winner = 'golge';
  if (!winner) return;
  s.phase = 'end';
  s.winner = winner;
  // a runner who was caught and freed got away in the end, but didn't make it through untouched
  for (const r of runners) r.survived = !r.wasCaught;
  s.events.push({ type: 'end' });
};

const isSingleInput = (x: Input | Record<string, Input>): x is Input => typeof (x as Input).mx === 'number';

/**
 * Advances the round by dt seconds. Events of this step are left in `s.events`.
 * Pass one Input for the local player, or (online) a map of inputs by actor id.
 */
export const step = (s: GameState, inputs: Input | Record<string, Input>, dt: number) => {
  s.events = [];
  if (s.phase !== 'play') return;
  s.t += dt;
  const single = isSingleInput(inputs);
  for (const a of s.actors) {
    let input: Input;
    if (!a.controlled) input = botInput(s, a, dt);
    else if (single) input = a.isPlayer ? inputs : EMPTY_INPUT;
    else input = inputs[a.id] ?? EMPTY_INPUT;
    applyActions(s, a, input);
    move(s, a, input, dt);
  }
  updateLanterns(s, dt);
  resolveContacts(s);
  collectOrbs(s);
  s.footprints = s.footprints.filter((f) => s.t - f.born < TUNING.footprintLife);
  checkEnd(s);
};

export const playerOf = (s: GameState) => s.actors.find((a) => a.isPlayer) ?? s.actors[0];
export const golgeOf = (s: GameState) => s.actors.find((a) => a.role === 'golge');

/** The Shadow closest to this actor (infection mode can have several). */
export const nearestGolge = (s: GameState, from: { x: number; y: number }) => {
  let best: Actor | undefined;
  let bd = Infinity;
  for (const a of s.actors) {
    if (a.role !== 'golge') continue;
    const d = dist(from.x, from.y, a.x, a.y);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
};

/** Can this viewer see the shadow right now? */
export const golgeVisibleTo = (s: GameState, viewer: Actor, g: Actor) => {
  if (viewer.role !== 'kacak') return true;
  return g.revealed || dist(viewer.x, viewer.y, g.x, g.y) < TUNING.nearSense;
};

export { isBreathing };

export type ResultRow = {
  id: string;
  name: string;
  charId: string;
  isPlayer: boolean;
  /** Turkish summary kept for older apps; newer ones build their own text from kind and count. */
  role: string;
  kind?: 'golge' | 'kucuk' | 'kacak' | 'donustu';
  /** Catches for the shadow, lights for everyone else. */
  count?: number;
  points: number;
  /** Infection mode: the turned Shadow who passed the curse on most. */
  title?: 'salgin';
};

/** Bonus for the Salgın title. */
export const OUTBREAK_BONUS = 300;

export const results = (s: GameState): ResultRow[] => {
  // Salgın: whoever caught the most runners while turned (ties: none)
  const top = Math.max(0, ...s.actors.map((a) => a.infCatches ?? 0));
  const leaders = s.actors.filter((a) => top > 0 && (a.infCatches ?? 0) === top);
  const outbreak = leaders.length === 1 ? leaders[0].id : null;
  return s.actors
    .map((a) => {
      const won = (a.role === 'golge' && s.winner === 'golge') || (a.role !== 'golge' && s.winner === 'kacak');
      let points = 0;
      let role = '';
      if (a.infected) {
        points = a.orbs * 100 + a.caught * 250 + (won ? 150 : 0);
        role = `Gölgeye döndü · ${a.caught} av`;
      } else if (a.role === 'golge') {
        points = a.caught * 250 + (won ? 300 : 0);
        role = `Gölge · ${a.caught} av`;
      } else if (a.role === 'kucuk') {
        points = a.orbs * 100 + 50 + (won ? 100 : 0);
        role = `Avlandı · ${a.orbs} ışık`;
      } else {
        // a freed runner keeps what it caught while it was a Shadow
        points = a.orbs * 100 + a.caught * 250 + (a.survived ? 200 : 0) + (won ? 200 : 0);
        role = `Kaçak · ${a.orbs} ışık`;
      }
      const salgin = a.id === outbreak;
      if (salgin) points += OUTBREAK_BONUS;
      const kind: ResultRow['kind'] = a.infected ? 'donustu' : a.role === 'golge' ? 'golge' : a.role === 'kucuk' ? 'kucuk' : 'kacak';
      const count = a.role === 'golge' ? a.caught : a.orbs;
      const charId = a.baseChar ?? a.charId;
      return { id: a.id, name: a.name, charId, isPlayer: a.isPlayer, role, kind, count, points, ...(salgin ? { title: 'salgin' as const } : null) };
    })
    .sort((x, y) => y.points - x.points);
};
