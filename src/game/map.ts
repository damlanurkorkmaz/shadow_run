import type { Rect } from './types';

export type PropKind =
  | 'koltuk'
  | 'kitaplik'
  | 'masa'
  | 'kutu'
  | 'lamba'
  | 'bitki'
  | 'cesme'
  | 'bank'
  | 'palmiye'
  | 'monstera'
  | 'raf'
  | 'fener_direk'
  | 'el_arabasi';

export type MapId = 'kosk' | 'sera';

/** How a map looks: floor texture, the patch drawn under props (rug / moss) and the wall colours. */
export type MapTheme = {
  floor: 'zemin' | 'zemin_sera';
  /** World units per texture pixel for the tiled floor. */
  floorScale: number;
  rug: 'hali' | 'yosun';
  wall: string;
  wallTop: string;
};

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
  id: MapId;
  name: string;
  /** One line for the map picker. */
  blurb: string;
  theme: MapTheme;
  /** Sight radius multipliers: an open, moonlit map helps the runners spot more than it helps the shadow. */
  vision: { kacak: number; golge: number };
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
  id: 'kosk',
  name: 'Eski Köşk',
  blurb: 'Üç oda, dar kapılar, karanlık köşeler.',
  theme: { floor: 'zemin', floorScale: 0.5, rug: 'hali', wall: '#1c130d', wallTop: '#3b2a1d' },
  vision: { kacak: 1, golge: 1 },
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

/* ---------- Kış Bahçesi: an open glass house around a fountain ---------- */

const SW = 1600;
const SH = 1000;
const GLASS = 24;

const seraWalls: Rect[] = [
  { x: 0, y: 0, w: SW, h: GLASS },
  { x: 0, y: SH - GLASS, w: SW, h: GLASS },
  { x: 0, y: 0, w: GLASS, h: SH },
  { x: SW - GLASS, y: 0, w: GLASS, h: SH },
  // planter beds on the left and right walls
  { x: GLASS, y: 400, w: 230, h: 24 },
  { x: GLASS, y: 620, w: 230, h: 24 },
  { x: SW - GLASS - 230, y: 400, w: 230, h: 24 },
  { x: SW - GLASS - 230, y: 620, w: 230, h: 24 },
  // short glass screens at the top and bottom middle
  { x: 680, y: GLASS, w: 24, h: 150 },
  { x: 896, y: GLASS, w: 24, h: 150 },
  { x: 680, y: SH - GLASS - 150, w: 24, h: 150 },
  { x: 896, y: SH - GLASS - 150, w: 24, h: 150 },
];

const seraProps: Prop[] = [
  // the fountain in the middle, ringed by lamps
  prop('cesme', 800, 590, 240, 210, 90),
  prop('fener_direk', 600, 420, 210, 24, 18),
  prop('fener_direk', 1000, 420, 210, 24, 18),
  prop('fener_direk', 600, 760, 210, 24, 18),
  prop('fener_direk', 1000, 760, 210, 24, 18),
  // palms in the corners
  prop('palmiye', 140, 200, 230, 70, 40),
  prop('palmiye', 1460, 200, 230, 70, 40),
  prop('palmiye', 140, 930, 230, 70, 40),
  prop('palmiye', 1460, 930, 230, 70, 40),
  // big leaves to duck behind
  prop('monstera', 470, 280, 150, 90, 40),
  prop('monstera', 1130, 280, 150, 90, 40),
  prop('monstera', 470, 860, 150, 90, 40),
  prop('monstera', 1130, 860, 150, 90, 40),
  // benches facing the fountain
  prop('bank', 800, 300, 105, 150, 40),
  prop('bank', 800, 930, 105, 150, 40),
  // shelves in the planter beds, wheelbarrows by the paths
  prop('raf', 130, 600, 165, 110, 40),
  prop('raf', 1470, 600, 165, 110, 40),
  prop('el_arabasi', 330, 470, 95, 110, 40),
  prop('el_arabasi', 1270, 700, 95, 110, 40),
];

export const KIS_BAHCESI: GameMap = {
  id: 'sera',
  name: 'Kış Bahçesi',
  blurb: 'Ay ışığında açık bir sera. Uzağı görürsün ama saklanmak zor.',
  theme: { floor: 'zemin_sera', floorScale: 0.35, rug: 'yosun', wall: 'rgba(150,205,215,0.35)', wallTop: '#d8f1f4' },
  vision: { kacak: 1.35, golge: 1.05 },
  w: SW,
  h: SH,
  walls: seraWalls,
  props: seraProps,
  rugs: [
    { x: 300, y: 260, w: 240 },
    { x: 1300, y: 830, w: 240 },
    { x: 1290, y: 300, w: 200 },
    { x: 330, y: 800, w: 200 },
  ],
  colliders: [...seraWalls, ...seraProps.map((p) => p.collider)],
  kacakSpawns: [
    { x: 260, y: 900 },
    { x: 380, y: 940 },
    { x: 300, y: 720 },
    { x: 420, y: 680 },
    { x: 160, y: 760 },
    { x: 540, y: 950 },
  ],
  golgeSpawn: { x: 1330, y: 160 },
};

export const MAPS: Record<MapId, GameMap> = { kosk: ESKI_KOSK, sera: KIS_BAHCESI };
export const MAP_LIST: GameMap[] = [ESKI_KOSK, KIS_BAHCESI];

export const isMapId = (id: unknown): id is MapId => typeof id === 'string' && Object.hasOwn(MAPS, id);

/** Unknown ids (an older client, a typo) fall back to the old house. */
export const mapById = (id: unknown): GameMap => (isMapId(id) ? MAPS[id] : ESKI_KOSK);
