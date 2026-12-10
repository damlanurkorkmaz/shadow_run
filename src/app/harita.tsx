import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MapCards } from '../components/MapCards';
import { Segmented } from '../components/Segmented';
import type { MapId } from '../game/map';
import { DIFFICULTIES, GAME_MODES } from '../game/types';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';

/** Single-player map picker: tap a map to start the draw on it. */
export default function MapPicker() {
  const insets = useSafeAreaInsets();
  const { mapId, mode, difficulty } = useStore();
  const compact = useWindowDimensions().width < 780;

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
        <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
          {t.pickMap}
        </Text>
        <View style={[styles.settings, compact && { gap: 8 }]}>
          <Segmented
            label={t.modeLabel}
            compact={compact}
            options={GAME_MODES.map((id) => ({ id, label: t.modes[id].name }))}
            value={mode}
            onChange={(id) => setStore({ mode: id })}
          />
          <Segmented
            label={t.botsLabel}
            compact={compact}
            options={DIFFICULTIES.map((id) => ({ id, label: t.difficulties[id] }))}
            value={difficulty}
            onChange={(id) => setStore({ difficulty: id })}
          />
        </View>
      </View>
      <Text style={styles.hint} numberOfLines={1} adjustsFontSizeToFit>
        {t.modes[mode].hint}
        {difficulty === 'zor' ? `  ·  ${t.hardHint}` : ''}
      </Text>
      <MapCards selected={mapId} onPick={choose} action="play" />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44 },
  back: { width: 32, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { flexShrink: 1, color: C.gold, fontFamily: F.logo, fontSize: 30 },
  settings: { marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 14 },
  hint: { color: C.soft, fontFamily: F.body, fontSize: 13, marginTop: -2 },
});
