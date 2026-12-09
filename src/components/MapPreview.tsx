import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { MapId } from '../game/map';

/** Bird's-eye pictures of each map, made by tools/make_map_previews.py from the real map data. */
const PREVIEWS: Record<MapId, number> = {
  kosk: require('../../assets/harita/onizleme/kosk.jpg'),
  sera: require('../../assets/harita/onizleme/sera.jpg'),
  kutuphane: require('../../assets/harita/onizleme/kutuphane.jpg'),
};
const ASPECT = 960 / 600;
/** How far past the box the picture reaches, so there is room to drift across it. */
const ZOOM = 1.35;
const DRIFT_MS = 14000;

/**
 * A slow fly-over of the map: the overview drifts from one side to the other and back, so
 * the player sees the whole layout before picking it. Still when the phone asks for less motion.
 */
export const MapPreview = ({ id, style, still }: { id: MapId; style?: StyleProp<ViewStyle>; still?: boolean }) => {
  const [box, setBox] = useState({ w: 0, h: 0 });
  // created once and kept: the drift is driven natively, so it never re-renders
  const [t] = useState(() => new Animated.Value(0));
  const [reduce, setReduce] = useState(false);

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled()
      .then(setReduce)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (still || reduce || box.w === 0) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(t, { toValue: 1, duration: DRIFT_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(t, { toValue: 0, duration: DRIFT_MS, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [still, reduce, box.w, t]);

  // cover the box at ZOOM, then drift across the spare width (and a little of the spare height)
  const h = Math.max(box.h, box.w / ASPECT) * ZOOM;
  const w = h * ASPECT;
  const spareX = Math.max(0, w - box.w);
  const spareY = Math.max(0, h - box.h);
  const translateX = t.interpolate({ inputRange: [0, 1], outputRange: [0, -spareX] });
  const translateY = t.interpolate({ inputRange: [0, 1], outputRange: [-spareY * 0.25, -spareY * 0.75] });

  return (
    <View style={[styles.box, style]} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {box.w > 0 && (
        <Animated.View style={{ width: w, height: h, transform: [{ translateX }, { translateY }] }}>
          <Image source={PREVIEWS[id]} style={{ width: w, height: h }} resizeMode="cover" />
        </Animated.View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  box: { overflow: 'hidden', borderRadius: 16, backgroundColor: '#0d1220' },
});
