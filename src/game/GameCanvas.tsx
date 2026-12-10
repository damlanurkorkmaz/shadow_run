'use no memo';
/* The round lives in a mutable ref that changes every frame, and the screen re-renders once per frame.
 * The React Compiler would cache renders keyed on that unchanged ref, so it is switched off here. */
import {
  Canvas,
  Circle,
  Group,
  Image,
  ImageShader,
  Oval,
  Path,
  RadialGradient,
  Rect,
  Skia,
  type SkImage,
  useImage,
  vec,
} from '@shopify/react-native-skia';
import React from 'react';
import { CHARACTERS, FX_SPRITES, PROP_SPRITES } from '../characters';
import { glowRgba } from './glow';
import { golgeVisibleTo, isBlackout, isBreathing, nearestGolge } from './engine';
import { dist } from './geom';
import type { MapTheme, Prop } from './map';
import { TUNING } from './tuning';
import type { Actor, GameState } from './types';

type Images = {
  chars: Record<string, { idle: SkImage | null; move: SkImage | null; scared: SkImage | null }>;
  props: Record<Prop['kind'], SkImage | null>;
  floors: Record<MapTheme['floor'], SkImage | null>;
  rugs: Record<MapTheme['rug'], SkImage | null>;
  orb: SkImage | null;
  print: SkImage | null;
  little: SkImage | null;
};

/** Loads every sprite once. Hooks are called in a fixed order, so the lists must not change at runtime. */
export const useGameImages = (): Images => {
  const chars: Images['chars'] = {};
  for (const c of CHARACTERS) {
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const idle = useImage(c.sprites.idle);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const move = useImage(c.sprites.move);
    // eslint-disable-next-line react-hooks/rules-of-hooks
    const scared = useImage(c.sprites.scared ?? c.sprites.idle);
    chars[c.id] = { idle, move, scared };
  }
  return {
    chars,
    props: {
      koltuk: useImage(PROP_SPRITES.koltuk),
      kitaplik: useImage(PROP_SPRITES.kitaplik),
      masa: useImage(PROP_SPRITES.masa),
      kutu: useImage(PROP_SPRITES.kutu),
      lamba: useImage(PROP_SPRITES.lamba),
      bitki: useImage(PROP_SPRITES.bitki),
      cesme: useImage(PROP_SPRITES.cesme),
      bank: useImage(PROP_SPRITES.bank),
      palmiye: useImage(PROP_SPRITES.palmiye),
      monstera: useImage(PROP_SPRITES.monstera),
      raf: useImage(PROP_SPRITES.raf),
      fener_direk: useImage(PROP_SPRITES.fener_direk),
      el_arabasi: useImage(PROP_SPRITES.el_arabasi),
      raf_uzun: useImage(PROP_SPRITES.raf_uzun),
      okuma_masasi: useImage(PROP_SPRITES.okuma_masasi),
      merdiven: useImage(PROP_SPRITES.merdiven),
      kure: useImage(PROP_SPRITES.kure),
      kitap_yigini: useImage(PROP_SPRITES.kitap_yigini),
      samdan: useImage(PROP_SPRITES.samdan),
    },
    floors: {
      zemin: useImage(FX_SPRITES.zemin),
      zemin_sera: useImage(FX_SPRITES.zemin_sera),
      zemin_kutuphane: useImage(FX_SPRITES.zemin_kutuphane),
    },
    rugs: { hali: useImage(FX_SPRITES.hali), yosun: useImage(FX_SPRITES.yosun), hali_kutuphane: useImage(FX_SPRITES.hali_kutuphane) },
    orb: useImage(FX_SPRITES.isik),
    print: useImage(FX_SPRITES.iz),
    little: useImage(FX_SPRITES.kucuk),
  };
};

const aspect = (img: SkImage | null) => (img ? img.width() / img.height() : 1);

const conePath = (a: Actor) => {
  const R = TUNING.lanternRange;
  const half = TUNING.lanternHalfAngle;
  const p = Skia.PathBuilder.Make();
  p.moveTo(a.x, a.y);
  p.lineTo(a.x + Math.cos(a.dir - half) * R, a.y + Math.sin(a.dir - half) * R);
  const steps = 8;
  for (let i = 1; i <= steps; i++) {
    const ang = a.dir - half + (2 * half * i) / steps;
    p.lineTo(a.x + Math.cos(ang) * R, a.y + Math.sin(ang) * R);
  }
  p.close();
  return p.build();
};

const HEIGHT = { kacak: 66, golge: 92, kucuk: 46 } as const;

const ActorSprite = ({ a, s, img, viewer }: { a: Actor; s: GameState; img: Images; viewer: Actor }) => {
  const set = img.chars[a.charId];
  const speed = Math.hypot(a.vx, a.vy);
  const moving = speed > 40;
  let image: SkImage | null = set?.idle ?? null;
  let h: number = HEIGHT[a.role];
  if (a.role === 'kucuk') {
    image = img.little;
  } else if (a.role === 'golge') {
    if (s.t < a.dashUntil || speed > 150) image = set?.move ?? image;
  } else {
    const g = nearestGolge(s, a);
    const scared = g && dist(a.x, a.y, g.x, g.y) < 150 && (g.revealed || a.id !== viewer.id);
    if (scared) image = set?.scared ?? image;
    else if (moving) image = set?.move ?? image;
  }
  const w = h * aspect(image);
  const flip = Math.cos(a.dir) < -0.1 ? -1 : 1;
  const bob = moving ? -Math.abs(Math.sin(s.t * 13 + a.x * 0.01)) * 5 : Math.sin(s.t * 2.4) * 1.2;
  const float = a.role === 'golge' ? Math.sin(s.t * 3) * 4 - 6 : 0;
  const ghostly = a.role === 'golge' ? 0.94 : a.role === 'kucuk' ? 0.8 : 1;
  return (
    <Group>
      <Oval x={a.x - a.r} y={a.y - 5} width={a.r * 2} height={10} color="rgba(0,0,0,0.45)" />
      <Group
        transform={[{ translateX: a.x }, { translateY: a.y + bob + float }, { scaleX: flip }]}
        opacity={ghostly}
      >
        <Image image={image} x={-w / 2} y={-h} width={w} height={h} fit="contain" />
      </Group>
    </Group>
  );
};

/** A ring on the map where a teammate sent a quick message; t is the round time it was sent. */
export type Ping = { x: number; y: number; t: number; shadow?: boolean };
const PING_LIFE = 2.5;

type Props = { state: GameState; viewer: Actor; width: number; height: number; pings?: Ping[] };

export const GameCanvas = ({ state: s, viewer, width, height, pings }: Props) => {
  const img = useGameImages();
  const map = s.map;
  // the shorter side shows about 400 world units, whichever way the phone is held
  const scale = Math.min(width, height) / 400;
  const viewW = width / scale;
  const viewH = height / scale;
  const clampCam = (v: number, size: number, total: number) =>
    total <= size ? total / 2 : Math.max(size / 2, Math.min(total - size / 2, v));
  const camX = clampCam(viewer.x, viewW, map.w);
  const camY = clampCam(viewer.y, viewH, map.h);

  // the nearest Shadow is the one whose eyes glow in the dark; each Shadow is shown or hidden on its own
  const g = nearestGolge(s, viewer);
  const blackout = isBlackout(s);
  const viewerIsGolge = viewer.role === 'golge';
  const showGolge = !!g && golgeVisibleTo(s, viewer, g);
  const lit = s.actors.filter((a) => a.lanternOn);

  type Drawable = { y: number; key: string; node: React.ReactNode };
  const drawables: Drawable[] = [];
  for (const p of map.props) {
    const pi = img.props[p.kind];
    const w = p.h * aspect(pi);
    const behind = viewer.y < p.y - 8 && viewer.y > p.y - p.h && Math.abs(viewer.x - p.x) < w / 2;
    drawables.push({
      y: p.y,
      key: `p${p.x}-${p.y}`,
      node: (
        <Group key={`p${p.x}-${p.y}`}>
          <Oval x={p.x - w * 0.42} y={p.y - 10} width={w * 0.84} height={18} color="rgba(0,0,0,0.4)" />
          <Image image={pi} x={p.x - w / 2} y={p.y - p.h} width={w} height={p.h} fit="contain" opacity={behind ? 0.45 : 1} />
        </Group>
      ),
    });
  }
  for (const o of s.orbs) {
    const bob = Math.sin(s.t * 3 + o.id) * 4;
    drawables.push({
      y: o.y,
      key: `o${o.id}`,
      node: <Image key={`o${o.id}`} image={img.orb} x={o.x - 17} y={o.y - 40 + bob} width={34} height={34} />,
    });
  }
  for (const a of s.actors) {
    if (a.role === 'golge' && !golgeVisibleTo(s, viewer, a)) continue;
    drawables.push({
      y: a.y,
      key: a.id,
      node: <ActorSprite key={a.id} a={a} s={s} img={img} viewer={viewer} />,
    });
  }
  drawables.sort((x, y) => x.y - y.y);

  const vision = blackout ? 70 : viewerIsGolge ? TUNING.visionGolge * map.vision.golge : TUNING.visionKacak * map.vision.kacak;
  const cut = ['#000000ff', '#000000e6', '#00000000'];

  return (
    <Canvas style={{ width, height }}>
      <Rect x={0} y={0} width={width} height={height} color="#020308" />
      <Group transform={[{ translateX: width / 2 - camX * scale }, { translateY: height / 2 - camY * scale }, { scale }]}>
        {/* floor */}
        <Rect x={0} y={0} width={map.w} height={map.h}>
          <ImageShader image={img.floors[map.theme.floor]} tx="repeat" ty="repeat" fit="none" transform={[{ scale: map.theme.floorScale }]} />
        </Rect>
        {map.rugs.map((r) => {
          const rug = img.rugs[map.theme.rug];
          const h = r.w / aspect(rug);
          return <Image key={`r${r.x}`} image={rug} x={r.x - r.w / 2} y={r.y - h / 2} width={r.w} height={h} />;
        })}
        {map.walls.map((w, i) => (
          <Group key={`w${i}`}>
            <Rect x={w.x} y={w.y} width={w.w} height={w.h} color={map.theme.wall} />
            <Rect x={w.x} y={w.y} width={w.w} height={Math.min(6, w.h)} color={map.theme.wallTop} />
          </Group>
        ))}
        {/* the shadow's footprints: its only tell */}
        {s.footprints.map((f, i) => {
          const age = (s.t - f.born) / TUNING.footprintLife;
          return (
            <Group
              key={`f${i}-${f.born}`}
              transform={[{ translateX: f.x }, { translateY: f.y }, { rotate: f.angle + Math.PI / 2 }]}
              opacity={Math.max(0, 1 - age) * (viewerIsGolge ? 0.35 : 0.95)}
            >
              <Image image={img.print} x={-7} y={-14} width={14} height={28} />
            </Group>
          );
        })}

        {drawables.map((d) => d.node)}

        {/* darkness with holes cut out for every light */}
        <Group layer>
          <Rect x={-200} y={-200} width={map.w + 400} height={map.h + 400} color={viewerIsGolge ? 'rgba(2,4,14,0.95)' : 'rgba(2,3,9,0.96)'} />
          <Circle cx={viewer.x} cy={viewer.y - 20} r={vision} blendMode="dstOut">
            <RadialGradient c={vec(viewer.x, viewer.y - 20)} r={vision} colors={cut} />
          </Circle>
          {lit.map((a) => (
            <Path key={`c${a.id}`} path={conePath(a)} blendMode="dstOut">
              <RadialGradient c={vec(a.x, a.y)} r={TUNING.lanternRange} colors={cut} />
            </Path>
          ))}
          {s.actors
            .filter((a) => a.role === 'kacak' && a.id !== viewer.id)
            .map((a) => (
              <Circle key={`t${a.id}`} cx={a.x} cy={a.y - 20} r={46} blendMode="dstOut">
                <RadialGradient c={vec(a.x, a.y - 20)} r={46} colors={['#000000aa', '#00000000']} />
              </Circle>
            ))}
          {map.lights.map((l) => (
            <Circle key={`lc${l.x}-${l.y}`} cx={l.x} cy={l.y} r={l.r * 1.25} blendMode="dstOut">
              <RadialGradient c={vec(l.x, l.y)} r={l.r * 1.25} colors={['#000000ee', '#000000aa', '#00000000']} />
            </Circle>
          ))}
          {s.orbs.map((o) => (
            <Circle key={`oc${o.id}`} cx={o.x} cy={o.y - 22} r={64} blendMode="dstOut">
              <RadialGradient c={vec(o.x, o.y - 22)} r={64} colors={['#000000cc', '#00000000']} />
            </Circle>
          ))}
        </Group>

        {/* warm light on top of the dark */}
        {map.lights.map((l) => (
          <Group key={`lw${l.x}-${l.y}`}>
            <Circle cx={l.x} cy={l.y} r={l.r} blendMode="screen">
              <RadialGradient c={vec(l.x, l.y)} r={l.r} colors={['rgba(255,190,90,0.3)', 'rgba(255,190,90,0.12)', 'rgba(255,190,90,0)']} />
            </Circle>
            {/* the edge of the pool, so players can see where it starts */}
            <Circle cx={l.x} cy={l.y} r={l.r} style="stroke" strokeWidth={2} color="rgba(255,207,107,0.22)" />
          </Group>
        ))}
        {lit.map((a) => (
          <Path key={`w${a.id}`} path={conePath(a)} blendMode="screen">
            <RadialGradient c={vec(a.x, a.y)} r={TUNING.lanternRange} colors={[glowRgba(a.glow, 0.32), glowRgba(a.glow, 0)]} />
          </Path>
        ))}
        {s.orbs.map((o) => {
          const bob = Math.sin(s.t * 3 + o.id) * 4;
          return (
            <Group key={`og${o.id}`}>
              <Circle cx={o.x} cy={o.y - 23 + bob} r={30} blendMode="screen">
                <RadialGradient c={vec(o.x, o.y - 23 + bob)} r={30} colors={['rgba(255,207,107,0.55)', 'rgba(255,207,107,0)']} />
              </Circle>
              <Image image={img.orb} x={o.x - 17} y={o.y - 40 + bob} width={34} height={34} />
            </Group>
          );
        })}
        {!viewerIsGolge &&
          s.footprints
            .filter((f) => s.t - f.born < 1.2)
            .map((f, i) => (
              <Circle key={`fg${i}-${f.born}`} cx={f.x} cy={f.y} r={9} color="rgba(127,211,255,0.28)" blendMode="screen" />
            ))}
        {/* eyes in the dark when the shadow is close but unlit */}
        {g && !showGolge && viewer.role === 'kacak' && dist(viewer.x, viewer.y, g.x, g.y) < 110 && (
          <Group opacity={1 - dist(viewer.x, viewer.y, g.x, g.y) / 110}>
            <Circle cx={g.x - 7} cy={g.y - 52} r={3.5} color="#e8f0ff" />
            <Circle cx={g.x + 7} cy={g.y - 52} r={3.5} color="#e8f0ff" />
          </Group>
        )}
        {/* quick messages: two rings spreading out from where they were sent */}
        {(pings ?? [])
          .filter((p) => s.t - p.t >= 0 && s.t - p.t < PING_LIFE)
          .map((p, i) => {
            const k = (s.t - p.t) / PING_LIFE;
            const color = p.shadow ? '127,211,255' : '255,207,107';
            return (
              <Group key={`ping${i}-${p.t}`}>
                <Circle cx={p.x} cy={p.y - 20} r={18 + k * 70} style="stroke" strokeWidth={4} color={`rgba(${color},${0.9 * (1 - k)})`} />
                <Circle cx={p.x} cy={p.y - 20} r={10 + ((k * 2) % 1) * 40} style="stroke" strokeWidth={2} color={`rgba(${color},${0.6 * (1 - k)})`} />
              </Group>
            );
          })}
        {/* the shadow hears runners who stand still too long */}
        {viewerIsGolge &&
          s.actors.filter(isBreathing).map((a) => {
            const p = (s.t * 0.8) % 1;
            return (
              <Circle
                key={`b${a.id}`}
                cx={a.x}
                cy={a.y - 20}
                r={20 + p * 50}
                style="stroke"
                strokeWidth={3}
                color={`rgba(127,211,255,${0.7 * (1 - p)})`}
              />
            );
          })}
      </Group>
      {blackout && <Rect x={0} y={0} width={width} height={height} color="rgba(10,14,40,0.25)" />}
    </Canvas>
  );
};
