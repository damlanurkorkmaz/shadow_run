import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapPreview } from '../components/MapPreview';
import { MAP_LIST, type MapId } from '../game/map';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';

/** Single-player map picker: tap a map to start the draw on it. */
export default function MapPicker() {
  const insets = useSafeAreaInsets();
  const { mapId } = useStore();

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
              style={({ pressed }) => [styles.card, last && styles.cardLast, pressed && { transform: [{ scale: 0.98 }] }]}
            >
              <MapPreview id={m.id} style={styles.preview} />
              <View style={styles.info}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.name}>{m.name}</Text>
                  <Text style={styles.blurb} numberOfLines={2}>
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
  row: { gap: 16, alignItems: 'stretch' },
  card: { width: 360, backgroundColor: C.panel, borderRadius: 22, padding: 10, gap: 10, borderWidth: 2, borderColor: 'transparent' },
  cardLast: { borderColor: 'rgba(255,207,107,0.45)' },
  preview: { flex: 1, minHeight: 150 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 6, paddingBottom: 4, minHeight: 64 },
  name: { color: C.ink, fontFamily: F.display, fontSize: 20 },
  blurb: { color: C.muted, fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  go: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' },
});
