import type { GameMap } from './map';
import type { Actor, Rect } from './types';
import { TUNING } from './tuning';

export const dist = (ax: number, ay: number, bx: number, by: number) => Math.hypot(bx - ax, by - ay);

export const angleDiff = (a: number, b: number) => {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
};

/** Pushes a circle out of every rect it overlaps. */
export const collide = (o: { x: number; y: number; r: number }, rects: Rect[]) => {
  for (const s of rects) {
    const px = Math.max(s.x, Math.min(o.x, s.x + s.w));
    const py = Math.max(s.y, Math.min(o.y, s.y + s.h));
    const dx = o.x - px;
    const dy = o.y - py;
    const d = Math.hypot(dx, dy);
    if (d >= o.r) continue;
    if (d === 0) {
      // centre inside the rect: leave by the nearest edge
      const left = o.x - s.x;
      const right = s.x + s.w - o.x;
      const top = o.y - s.y;
      const bottom = s.y + s.h - o.y;
      const m = Math.min(left, right, top, bottom);
      if (m === left) o.x = s.x - o.r;
      else if (m === right) o.x = s.x + s.w + o.r;
      else if (m === top) o.y = s.y - o.r;
      else o.y = s.y + s.h + o.r;
    } else {
      o.x = px + (dx / d) * o.r;
      o.y = py + (dy / d) * o.r;
    }
  }
};

export const overlaps = (x: number, y: number, r: number, rects: Rect[]) =>
  rects.some((s) => x > s.x - r && x < s.x + s.w + r && y > s.y - r && y < s.y + s.h + r);

export const randFree = (
  map: GameMap,
  rand: () => number,
  r: number,
  keepAway: { x: number; y: number }[] = [],
  minDist = 0,
) => {
  for (let i = 0; i < 300; i++) {
    const x = r + 40 + rand() * (map.w - 2 * r - 80);
    const y = r + 40 + rand() * (map.h - 2 * r - 80);
    if (overlaps(x, y, r + 6, map.colliders)) continue;
    if (keepAway.some((p) => dist(p.x, p.y, x, y) < minDist)) continue;
    return { x, y };
  }
  return { x: map.w / 2, y: map.h / 2 };
};

export const randNear = (map: GameMap, rand: () => number, x: number, y: number, radius: number) => {
  for (let i = 0; i < 60; i++) {
    const a = rand() * Math.PI * 2;
    const d = radius * (0.4 + rand() * 0.6);
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d;
    if (px < 50 || py < 50 || px > map.w - 50 || py > map.h - 50) continue;
    if (!overlaps(px, py, 24, map.colliders)) return { x: px, y: py };
  }
  return randFree(map, rand, 24);
};

/** Is the point inside this runner's lit lantern cone? */
export const inCone = (src: Actor, px: number, py: number) => {
  if (!src.lanternOn) return false;
  const d = dist(src.x, src.y, px, py);
  if (d > TUNING.lanternRange) return false;
  if (d < src.r) return true;
  return angleDiff(Math.atan2(py - src.y, px - src.x), src.dir) <= TUNING.lanternHalfAngle;
};

export const isBreathing = (a: Actor) =>
  a.role === 'kacak' && !a.lanternOn && a.stillTime > TUNING.breathAfter;
