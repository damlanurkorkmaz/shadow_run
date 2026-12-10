import { dist, isBreathing, randFree, randNear } from './geom';
import { TUNING } from './tuning';
import type { Actor, Difficulty, GameState, Input } from './types';

/**
 * How a bot's skill changes its play (speed is set in createGame).
 * sense: how far a Shadow notices runners; react: how early a runner notices danger;
 * dash: how close a Shadow has to be before it lunges; blackout: how close before it uses Blackout.
 */
const SKILL: Record<Difficulty, { sense: number; react: number; dash: number; blackout: number }> = {
  kolay: { sense: 0.75, react: 0.75, dash: 100, blackout: 160 },
  normal: { sense: 1, react: 1, dash: 140, blackout: 230 },
  zor: { sense: 1.2, react: 1.45, dash: 170, blackout: 290 },
};
const skillOf = (a: Actor) => SKILL[a.skill ?? 'normal'];

/** The closest Shadow; infection mode can have more than one. */
const nearestShadow = (s: GameState, a: Actor) => {
  let best: Actor | undefined;
  let bd = Infinity;
  for (const o of s.actors) {
    if (o.role !== 'golge') continue;
    const d = dist(a.x, a.y, o.x, o.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
};

const idle = (): Input => ({ mx: 0, my: 0, toggleLantern: false, dash: false, blackout: false });

/** Walks towards a point, stepping aside to a nearby free spot when stuck on furniture. */
const seek = (s: GameState, a: Actor, tx: number, ty: number, dt: number, speedScale = 1) => {
  const m = a.bot;
  const moved = dist(a.x, a.y, m.lastX, m.lastY);
  m.lastX = a.x;
  m.lastY = a.y;
  m.stuck = moved < 25 * dt ? m.stuck + dt : Math.max(0, m.stuck - dt);
  if (m.stuck > 0.5) {
    const p = randNear(s.map, s.rand, a.x, a.y, 200);
    m.tx = p.x;
    m.ty = p.y;
    m.retarget = 1.1;
    m.stuck = 0;
  }
  if (m.retarget > 0) {
    m.retarget -= dt;
    tx = m.tx;
    ty = m.ty;
  }
  const dx = tx - a.x;
  const dy = ty - a.y;
  const d = Math.hypot(dx, dy);
  if (d < 6) return { mx: 0, my: 0 };
  return { mx: (dx / d) * speedScale, my: (dy / d) * speedScale };
};

const nearest = <T extends { x: number; y: number }>(a: Actor, list: T[]) => {
  let best: T | null = null;
  let bd = Infinity;
  for (const o of list) {
    const d = dist(a.x, a.y, o.x, o.y);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best ? { item: best, d: bd } : null;
};

/** Runners keep a little distance from each other instead of moving as one pack. */
const SPREAD = 130;

const spreadOut = (s: GameState, a: Actor, mx: number, my: number) => {
  let px = 0;
  let py = 0;
  for (const o of s.actors) {
    if (o === a || o.role !== 'kacak') continue;
    const d = dist(a.x, a.y, o.x, o.y);
    if (d >= SPREAD || d < 0.01) continue;
    const push = (SPREAD - d) / SPREAD;
    px += ((a.x - o.x) / d) * push;
    py += ((a.y - o.y) / d) * push;
  }
  const x = mx + px * 0.9;
  const y = my + py * 0.9;
  const len = Math.hypot(x, y);
  return len > 1 ? { mx: x / len, my: y / len } : { mx: x, my: y };
};

/**
 * Picks a light for this runner: near is good, but a light another runner is already heading for,
 * or one someone else is closer to, costs extra, so the team fans out over the map.
 */
const pickOrb = (s: GameState, a: Actor) => {
  const m = a.bot;
  const others = s.actors.filter((o) => o !== a && o.role === 'kacak');
  let best: (typeof s.orbs)[number] | null = null;
  let bestCost = Infinity;
  for (const orb of s.orbs) {
    const d = dist(a.x, a.y, orb.x, orb.y);
    let cost = d;
    for (const o of others) {
      if (o.bot.orbId === orb.id) cost += 420;
      else if (dist(o.x, o.y, orb.x, orb.y) < d) cost += 180;
    }
    if (orb.id === m.orbId) cost -= 60; // stick with the plan unless another light is clearly better
    if (cost < bestCost) {
      bestCost = cost;
      best = orb;
    }
  }
  m.orbId = best?.id;
  m.orbCheck = 1.2 + s.rand() * 0.8;
  return best;
};

const kacakBot = (s: GameState, a: Actor, dt: number): Input => {
  const input = idle();
  const k = skillOf(a).react;
  const g = nearestShadow(s, a);
  const d = g ? dist(a.x, a.y, g.x, g.y) : Infinity;
  const recentPrint = s.footprints.some(
    (f) => s.t - f.born < 0.8 && dist(a.x, a.y, f.x, f.y) < 130 * k,
  );
  const threatened = !!g && d < 240 * k && (g.revealed || d < 150 * k || recentPrint);

  if (g && threatened) {
    const away = Math.atan2(a.y - g.y, a.x - g.x);
    const fx = a.x + Math.cos(away) * 220;
    const fy = a.y + Math.sin(away) * 220;
    const flee = seek(s, a, fx, fy, dt);
    Object.assign(input, spreadOut(s, a, flee.mx, flee.my));
    const wantLight = d < 210 * k && a.battery > 25;
    if (wantLight !== a.lanternOn) input.toggleLantern = true;
    input.aim = Math.atan2(g.y - a.y, g.x - a.x);
    return input;
  }

  if (a.lanternOn && a.battery < 70) input.toggleLantern = true;
  const m = a.bot;
  m.orbCheck = (m.orbCheck ?? 0) - dt;
  let orb = s.orbs.find((o) => o.id === m.orbId);
  if (!orb || m.orbCheck <= 0) orb = pickOrb(s, a) ?? undefined;
  if (orb) {
    const go = seek(s, a, orb.x, orb.y, dt);
    Object.assign(input, spreadOut(s, a, go.mx, go.my));
  }
  return input;
};

const golgeBot = (s: GameState, a: Actor, dt: number): Input => {
  const input = idle();
  const sk = skillOf(a);
  const sensed = s.actors.filter(
    (k) =>
      k.role === 'kacak' &&
      (k.lanternOn ||
        dist(a.x, a.y, k.x, k.y) < TUNING.visionGolge * s.map.vision.golge * sk.sense ||
        (isBreathing(k) && dist(a.x, a.y, k.x, k.y) < 480 * sk.sense)),
  );
  const target = nearest(a, sensed);

  if (target) {
    Object.assign(input, seek(s, a, target.item.x, target.item.y, dt));
    if (target.d < sk.dash && s.t >= a.dashReadyAt) input.dash = true;
    if (!s.blackoutUsed && !a.infected && a.revealed && target.d < sk.blackout) input.blackout = true;
    return input;
  }

  // patrol: drift between light orbs, where runners will turn up
  const m = a.bot;
  if (m.retarget <= 0 || dist(a.x, a.y, m.tx, m.ty) < 30) {
    const orb = s.orbs.length ? s.orbs[Math.floor(s.rand() * s.orbs.length)] : null;
    const p = orb ?? randFree(s.map, s.rand, 24);
    m.tx = p.x;
    m.ty = p.y;
    m.retarget = 3.5;
  }
  m.retarget -= dt;
  Object.assign(input, seek(s, a, m.tx, m.ty, dt, 0.75));
  return input;
};

const kucukBot = (s: GameState, a: Actor, dt: number): Input => {
  const input = idle();
  const runner = nearest(
    a,
    s.actors.filter((k) => k.role === 'kacak'),
  );
  if (runner) Object.assign(input, seek(s, a, runner.item.x, runner.item.y, dt));
  return input;
};

export const botInput = (s: GameState, a: Actor, dt: number): Input => {
  if (a.role === 'golge') return golgeBot(s, a, dt);
  if (a.role === 'kucuk') return kucukBot(s, a, dt);
  return kacakBot(s, a, dt);
};
