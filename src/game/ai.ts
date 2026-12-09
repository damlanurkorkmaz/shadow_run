import { dist, isBreathing, randFree, randNear } from './geom';
import { TUNING } from './tuning';
import type { Actor, GameState, Input } from './types';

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

const kacakBot = (s: GameState, a: Actor, dt: number): Input => {
  const input = idle();
  const g = s.actors.find((o) => o.role === 'golge');
  const d = g ? dist(a.x, a.y, g.x, g.y) : Infinity;
  const recentPrint = s.footprints.some(
    (f) => s.t - f.born < 0.8 && dist(a.x, a.y, f.x, f.y) < 130,
  );
  const threatened = !!g && d < 240 && (g.revealed || d < 150 || recentPrint);

  if (g && threatened) {
    const away = Math.atan2(a.y - g.y, a.x - g.x);
    const fx = a.x + Math.cos(away) * 220;
    const fy = a.y + Math.sin(away) * 220;
    Object.assign(input, seek(s, a, fx, fy, dt));
    const wantLight = d < 210 && a.battery > 25;
    if (wantLight !== a.lanternOn) input.toggleLantern = true;
    input.aim = Math.atan2(g.y - a.y, g.x - a.x);
    return input;
  }

  if (a.lanternOn && a.battery < 70) input.toggleLantern = true;
  const orb = nearest(a, s.orbs);
  if (orb) Object.assign(input, seek(s, a, orb.item.x, orb.item.y, dt));
  return input;
};

const golgeBot = (s: GameState, a: Actor, dt: number): Input => {
  const input = idle();
  const sensed = s.actors.filter(
    (k) =>
      k.role === 'kacak' &&
      (k.lanternOn ||
        dist(a.x, a.y, k.x, k.y) < TUNING.visionGolge * s.map.vision.golge ||
        (isBreathing(k) && dist(a.x, a.y, k.x, k.y) < 480)),
  );
  const target = nearest(a, sensed);

  if (target) {
    Object.assign(input, seek(s, a, target.item.x, target.item.y, dt));
    if (target.d < 140 && s.t >= a.dashReadyAt) input.dash = true;
    if (!s.blackoutUsed && a.revealed && target.d < 230) input.blackout = true;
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
