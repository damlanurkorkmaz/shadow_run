import { Image, ImageBackground, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { FX_SPRITES, PROP_SPRITES } from '../characters';
import type { MapId } from '../game/map';

/** A little still life of each map: its floor with three of its props standing on it. */
const SCENES: Record<MapId, { floor: number; props: { src: number; left: `${number}%`; h: `${number}%` }[] }> = {
  kosk: {
    floor: FX_SPRITES.zemin,
    props: [
      { src: PROP_SPRITES.kitaplik, left: '6%', h: '86%' },
      { src: PROP_SPRITES.koltuk, left: '38%', h: '62%' },
      { src: PROP_SPRITES.lamba, left: '72%', h: '80%' },
    ],
  },
  sera: {
    floor: FX_SPRITES.zemin_sera,
    props: [
      { src: PROP_SPRITES.palmiye, left: '2%', h: '92%' },
      { src: PROP_SPRITES.cesme, left: '30%', h: '74%' },
      { src: PROP_SPRITES.fener_direk, left: '76%', h: '88%' },
    ],
  },
};

export const MapPreview = ({ id, style }: { id: MapId; style?: StyleProp<ViewStyle> }) => {
  const scene = SCENES[id];
  return (
    <ImageBackground source={scene.floor} resizeMode="repeat" style={[styles.box, style]} imageStyle={styles.floor}>
      <View style={styles.shade} />
      {scene.props.map((p, i) => (
        <Image key={i} source={p.src} resizeMode="contain" style={[styles.prop, { left: p.left, height: p.h }]} />
      ))}
    </ImageBackground>
  );
};

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: 16, backgroundColor: '#0d1220' },
  floor: { opacity: 0.85 },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(5,8,18,0.25)' },
  prop: { position: 'absolute', bottom: '6%', aspectRatio: 0.8 },
});
