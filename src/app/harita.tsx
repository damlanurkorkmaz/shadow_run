import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPreview } from '../components/MapPreview';
import { MAP_LIST, type MapId } from '../game/map';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';

/** Single-player map picker: tap a map to start the draw on it. */
export default function MapPicker() {
  const insets = useSafeAreaInsets();
  const { mapId } = useStore();
  const { width } = useWindowDimensions();
  // three cards side by side on a phone; wider screens keep them at a comfortable size
  const cardW = Math.max(230, Math.min(340, (width - insets.left - insets.right - 36 - 2 * 14) / MAP_LIST.length));

  const choose = (id: MapId) => {
    setStore({ mapId: id });
    setStore({ match: drawMatch(), online: false });
    router.push('/kura');
  };

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 14,
          paddingLeft: insets.left + 18,
          paddingRight: insets.right + 18,
        },
      ]}
    >
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Geri" onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={C.ink} />
        </Pressable>
        <Text style={styles.title}>Harita seç</Text>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.row}>
        {MAP_LIST.map((m) => {
          const last = m.id === mapId;
          return (
            <Pressable
              key={m.id}
              accessibilityRole="button"
              accessibilityLabel={`${m.name}. ${m.blurb}`}
              onPress={() => choose(m.id)}
              style={({ pressed }) => [styles.card, { width: cardW }, last && styles.cardLast, pressed && { transform: [{ scale: 0.98 }] }]}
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
                <View style={styles.go}>
                  <Ionicons name="play" size={18} color={C.goldInk} />
                </View>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { width: 32, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { color: C.gold, fontFamily: F.logo, fontSize: 30 },
  row: { gap: 14, alignItems: 'stretch' },
  card: { backgroundColor: C.panel, borderRadius: 22, padding: 10, gap: 10, borderWidth: 2, borderColor: 'transparent' },
  cardLast: { borderColor: 'rgba(255,207,107,0.45)' },
  preview: { flex: 1, minHeight: 130 },
  tag: { position: 'absolute', top: 18, left: 18, backgroundColor: 'rgba(11,15,26,0.8)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  tagTxt: { color: C.gold, fontFamily: F.bold, fontSize: 12 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4, paddingBottom: 2, minHeight: 70 },
  name: { color: C.ink, fontFamily: F.display, fontSize: 18 },
  blurb: { color: C.muted, fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  go: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
});
