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

const W = 1000;
const H = 1600;
const T = 30;

const walls: Rect[] = [
  { x: 0, y: 0, w: W, h: T },
  { x: 0, y: H - T, w: W, h: T },
  { x: 0, y: 0, w: T, h: H },
  { x: W - T, y: 0, w: T, h: H },
  // middle corridor wall with two doors
  { x: T, y: 780, w: 300, h: 24 },
  { x: 450, y: 780, w: 170, h: 24 },
  { x: 740, y: 780, w: W - T - 740, h: 24 },
  // upper rooms divider with one door
  { x: 488, y: T, w: 24, h: 270 },
  { x: 488, y: 420, w: 24, h: 360 },
  // lower divider
  { x: 488, y: 1100, w: 24, h: H - T - 1100 },
];

const props: Prop[] = [
  prop('kitaplik', 150, 150, 170, 100, 40),
  prop('koltuk', 330, 430, 120, 90, 50),
  prop('lamba', 430, 320, 140, 26, 20),
  prop('masa', 720, 320, 100, 70, 40),
  prop('bitki', 900, 130, 100, 50, 30),
  prop('kutu', 800, 660, 110, 80, 50),
  prop('kitaplik', 850, 930, 170, 100, 40),
  prop('kutu', 380, 920, 110, 80, 50),
  prop('masa', 250, 1080, 100, 70, 40),
  prop('koltuk', 680, 1260, 120, 90, 50),
  prop('kutu', 150, 1460, 110, 80, 50),
  prop('bitki', 420, 1530, 100, 50, 30),
  prop('lamba', 880, 1490, 140, 26, 20),
];

export const ESKI_KOSK: GameMap = {
  name: 'Eski köşk',
  w: W,
  h: H,
  walls,
  props,
  rugs: [
    { x: 250, y: 600, w: 260 },
    { x: 760, y: 1080, w: 240 },
  ],
  colliders: [...walls, ...props.map((p) => p.collider)],
  kacakSpawns: [
    { x: 160, y: 1300 },
    { x: 280, y: 1360 },
    { x: 220, y: 1220 },
    { x: 330, y: 1250 },
  ],
  golgeSpawn: { x: 780, y: 200 },
};
