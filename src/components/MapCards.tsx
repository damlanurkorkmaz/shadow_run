import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MAP_LIST, type MapId } from '../game/map';
import { C, F } from '../theme';
import { MapPreview } from './MapPreview';

/**
 * The three maps side by side, each with its fly-over, its feature tag and a line about it.
 * Used by the single-player picker and the lobby's map window.
 */
export const MapCards = ({ selected, onPick, action }: { selected: MapId; onPick: (id: MapId) => void; action: 'play' | 'check' }) => {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  // three cards across a phone; wider screens keep them at a comfortable size
  const cardW = Math.max(230, Math.min(340, (width - insets.left - insets.right - 36 - 2 * 14) / MAP_LIST.length));
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.row}>
      {MAP_LIST.map((m) => {
        const on = m.id === selected;
        return (
          <Pressable
            key={m.id}
            accessibilityRole="button"
            accessibilityState={{ selected: on }}
            accessibilityLabel={`${m.name}. ${m.feature}. ${m.blurb}`}
            onPress={() => onPick(m.id)}
            style={({ pressed }) => [styles.card, { width: cardW }, on && styles.cardOn, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            <MapPreview id={m.id} style={styles.preview} />
            <View style={styles.tag}>
              <Text style={styles.tagTxt}>{m.feature}</Text>
            </View>
            <View style={styles.info}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.name}>{m.name}</Text>
                <Text style={styles.blurb} numberOfLines={3}>
                  {m.blurb}
                </Text>
              </View>
              <View style={[styles.go, action === 'check' && !on && styles.goIdle]}>
                <Ionicons
                  name={action === 'play' ? 'play' : 'checkmark'}
                  size={18}
                  color={action === 'check' && !on ? C.muted : C.goldInk}
                />
              </View>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  row: { gap: 14, alignItems: 'stretch' },
  card: { backgroundColor: C.panel, borderRadius: 22, padding: 10, gap: 10, borderWidth: 2, borderColor: 'transparent' },
  cardOn: { borderColor: 'rgba(255,207,107,0.55)' },
  preview: { flex: 1, minHeight: 130 },
  tag: {
    position: 'absolute',
    top: 18,
    left: 18,
    backgroundColor: 'rgba(11,15,26,0.8)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  tagTxt: { color: C.gold, fontFamily: F.bold, fontSize: 12 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingBottom: 2, minHeight: 70 },
  name: { color: C.ink, fontFamily: F.display, fontSize: 18 },
  blurb: { color: C.muted, fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  go: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
  goIdle: { backgroundColor: C.panel2 },
});
