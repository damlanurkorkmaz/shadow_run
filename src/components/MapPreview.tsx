import { useState } from 'react';
import { Image, ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { FX_SPRITES, PROP_SPRITES } from '../characters';
import type { MapId } from '../game/map';

/**
 * A little still life of each map: its floor with three of its props standing on it.
 * `x` is the prop's centre and `h` its height, both as fractions of the box; `aspect` is the
 * sprite's width / height. The box measures itself, so props keep their shape and stay inside.
 */
type SceneProp = { src: number; x: number; h: number; aspect: number };
const SCENES: Record<MapId, { floor: number; props: SceneProp[] }> = {
  kosk: {
    floor: FX_SPRITES.zemin,
    props: [
      { src: PROP_SPRITES.kitaplik, x: 0.22, h: 0.86, aspect: 0.51 },
      { src: PROP_SPRITES.koltuk, x: 0.55, h: 0.6, aspect: 0.76 },
      { src: PROP_SPRITES.lamba, x: 0.82, h: 0.8, aspect: 0.43 },
    ],
  },
  sera: {
    floor: FX_SPRITES.zemin_sera,
    props: [
      { src: PROP_SPRITES.palmiye, x: 0.2, h: 0.88, aspect: 0.74 },
      { src: PROP_SPRITES.cesme, x: 0.56, h: 0.66, aspect: 0.9 },
      { src: PROP_SPRITES.fener_direk, x: 0.86, h: 0.86, aspect: 0.27 },
    ],
  },
  kutuphane: {
    floor: FX_SPRITES.zemin_kutuphane,
    props: [
      { src: PROP_SPRITES.raf_uzun, x: 0.3, h: 0.42, aspect: 1.8 },
      { src: PROP_SPRITES.kure, x: 0.7, h: 0.55, aspect: 0.68 },
      { src: PROP_SPRITES.samdan, x: 0.9, h: 0.84, aspect: 0.41 },
    ],
  },
};

export const MapPreview = ({ id, style }: { id: MapId; style?: StyleProp<ViewStyle> }) => {
  const scene = SCENES[id];
  const [box, setBox] = useState({ w: 0, h: 0 });
  return (
    // measure the outer box: on web the repeating floor image reports its own (natural) size
    <View style={[styles.box, style]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <ImageBackground source={scene.floor} resizeMode="repeat" style={StyleSheet.absoluteFill} imageStyle={styles.floor} />
      <View style={styles.shade} />
      {box.w > 0 &&
        scene.props.map((p, i) => {
          const h = p.h * box.h;
          const w = h * p.aspect;
          const left = Math.max(0, Math.min(box.w - w, p.x * box.w - w / 2));
          return <Image key={i} source={p.src} resizeMode="contain" style={[styles.prop, { left, width: w, height: h }]} />;
        })}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: 16, backgroundColor: '#0d1220' },
  floor: { opacity: 0.85 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(5,8,18,0.25)' },
  prop: { position: 'absolute', bottom: '6%' },
});
