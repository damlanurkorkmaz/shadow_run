import type { Rect } from './types';

export type PropKind = 'koltuk' | 'kitaplik' | 'masa' | 'kutu' | 'lamba' | 'bitki';

export type Prop = {
  kind: PropKind;
  /** Bottom-centre of the sprite, in world units. */
  x: number;
  y: number;
  /** Drawn sprite height in world units. */
  h: number;
  collider: Rect;
};

export type Rug = { x: number; y: number; w: number };

export type GameMap = {
  name: string;
  w: number;
  h: number;
  walls: Rect[];
  props: Prop[];
  rugs: Rug[];
  colliders: Rect[];
  kacakSpawns: { x: number; y: number }[];
  golgeSpawn: { x: number; y: number };
};

const prop = (kind: PropKind, x: number, y: number, h: number, cw: number, ch: number): Prop => ({
  kind,
  x,
  y,
  h,
  collider: { x: x - cw / 2, y: y - ch, w: cw, h: ch },
});

const W = 1600;
const H = 1000;
const T = 30;

/* Three rooms side by side, joined by doors, laid out for a landscape screen. */
const walls: Rect[] = [
  { x: 0, y: 0, w: W, h: T },
  { x: 0, y: H - T, w: W, h: T },
  { x: 0, y: 0, w: T, h: H },
  { x: W - T, y: 0, w: T, h: H },
  // left room | middle room: two doors
  { x: 540, y: T, w: 24, h: 270 },
  { x: 540, y: 420, w: 24, h: 280 },
  { x: 540, y: 820, w: 24, h: H - T - 820 },
  // middle room | right room: two doors
  { x: 1060, y: T, w: 24, h: 220 },
  { x: 1060, y: 370, w: 24, h: 250 },
  { x: 1060, y: 740, w: 24, h: H - T - 740 },
  // half wall across the middle room
  { x: 564, y: 500, w: 200, h: 24 },
  { x: 880, y: 500, w: 180, h: 24 },
];

const props: Prop[] = [
  // left room
  prop('kitaplik', 150, 150, 170, 100, 40),
  prop('koltuk', 380, 330, 120, 90, 50),
  prop('masa', 200, 640, 100, 70, 40),
  prop('kutu', 420, 860, 110, 80, 50),
  prop('bitki', 80, 930, 100, 50, 30),
  // middle room
  prop('lamba', 600, 200, 140, 26, 20),
  prop('kutu', 950, 250, 110, 80, 50),
  prop('koltuk', 720, 800, 120, 90, 50),
  prop('bitki', 1000, 940, 100, 50, 30),
  // right room
  prop('kitaplik', 1300, 150, 170, 100, 40),
  prop('masa', 1450, 500, 100, 70, 40),
  prop('kutu', 1200, 700, 110, 80, 50),
  prop('koltuk', 1320, 880, 120, 90, 50),
  prop('lamba', 1520, 930, 140, 26, 20),
];

export const ESKI_KOSK: GameMap = {
  name: 'Eski köşk',
  w: W,
  h: H,
  walls,
  props,
  rugs: [
    { x: 300, y: 480, w: 260 },
    { x: 820, y: 700, w: 240 },
    { x: 1330, y: 360, w: 240 },
  ],
  colliders: [...walls, ...props.map((p) => p.collider)],
  kacakSpawns: [
    { x: 120, y: 800 },
    { x: 250, y: 800 },
    { x: 300, y: 920 },
    { x: 200, y: 420 },
    { x: 330, y: 600 },
    { x: 120, y: 520 },
  ],
  golgeSpawn: { x: 1450, y: 260 },
};
