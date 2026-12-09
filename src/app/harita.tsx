import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapCards } from '../components/MapCards';
import type { MapId } from '../game/map';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';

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
        <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={() => router.back()} hitSlop={10} style={styles.back}>
          <Ionicons name="chevron-back" size={24} color={C.ink} />
        </Pressable>
        <Text style={styles.title}>{t.pickMap}</Text>
      </View>
      <MapCards selected={mapId} onPick={choose} action="play" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { width: 32, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { color: C.gold, fontFamily: F.logo, fontSize: 30 },
});
