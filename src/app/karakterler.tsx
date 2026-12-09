import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { syncCharacters } from '../account';
import { Btn } from '../components/ui';
import { charById, charsOf } from '../characters';
import type { Side } from '../game/types';
import { getStore, setStore, useStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';

// Landscape: the chosen character is shown big on the left, the choices run in one row on the right.
export default function Characters() {
  const insets = useSafeAreaInsets();
  const { kacakChar, golgeChar } = useStore();
  const [side, setSide] = useState<Side>('kacak');
  const selected = side === 'kacak' ? kacakChar : golgeChar;
  const current = charById(selected);
  const accent = side === 'kacak' ? C.gold : C.shadow;

  const choose = (id: string) => {
    setStore(side === 'kacak' ? { kacakChar: id } : { golgeChar: id });
    syncCharacters(getStore().kacakChar, getStore().golgeChar);
  };

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 14,
          paddingBottom: insets.bottom + 14,
          paddingLeft: insets.left + 18,
          paddingRight: insets.right + 18,
        },
      ]}
    >
      <View style={styles.left}>
        <View style={styles.topRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={t.back} onPress={() => router.back()} hitSlop={10} style={styles.back}>
            <Ionicons name="chevron-back" size={24} color={C.ink} />
          </Pressable>
          <Text style={styles.title}>{t.characters}</Text>
        </View>
        <View style={styles.tabs}>
          {(['kacak', 'golge'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: side === s }}
              onPress={() => setSide(s)}
              style={[styles.tab, side === s && styles.tabOn]}
            >
              <Text style={[styles.tabTxt, side === s && styles.tabTxtOn]}>{s === 'kacak' ? t.kacak : t.golge}</Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.preview}>
          <Image source={current.sprites.idle} style={styles.previewSprite} resizeMode="contain" />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.previewName, { color: accent }]}>{current.name}</Text>
            <Text style={styles.previewBlurb} numberOfLines={3}>
              {current.blurb}
            </Text>
          </View>
        </View>
        <Text style={styles.sub}>{t.charactersHint}</Text>
        <Btn kind="gold" label={t.ok} onPress={() => router.back()} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.row}>
        {charsOf(side).map((c) => {
          const on = c.id === selected;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={c.name}
              onPress={() => choose(c.id)}
              style={[styles.card, on && { borderColor: accent }]}
            >
              <View style={[styles.stage, side === 'golge' && { backgroundColor: '#0a0f1f' }]}>
                <Image source={c.sprites.idle} style={styles.sprite} resizeMode="contain" />
              </View>
              <Text style={styles.name} numberOfLines={1}>
                {c.name}
              </Text>
              <View style={[styles.pick, on && { backgroundColor: accent }]}>
                {on && <Ionicons name="checkmark" size={14} color={C.goldInk} />}
                <Text style={[styles.pickTxt, on && { color: C.goldInk }]}>{on ? t.selected : t.select}</Text>
              </View>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 18 },
  left: { width: 270, gap: 10, justifyContent: 'space-between' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { width: 36, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { color: C.gold, fontFamily: F.logo, fontSize: 30 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  tabs: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 16, padding: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: C.panel2 },
  tabTxt: { color: C.muted, fontFamily: F.medium, fontSize: 15 },
  tabTxtOn: { color: C.ink },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel, borderRadius: 18, padding: 10 },
  previewSprite: { width: 74, height: 74 },
  previewName: { fontFamily: F.display, fontSize: 18 },
  previewBlurb: { color: C.soft, fontFamily: F.body, fontSize: 12, lineHeight: 16 },
  row: { gap: 12, alignItems: 'stretch', paddingRight: 4 },
  card: { width: 150, backgroundColor: C.panel, borderRadius: 20, padding: 10, gap: 8, borderWidth: 2, borderColor: 'transparent', justifyContent: 'space-between' },
  stage: { flex: 1, minHeight: 120, borderRadius: 14, backgroundColor: '#121a2b', alignItems: 'center', justifyContent: 'center' },
  sprite: { width: '88%', height: '80%' },
  name: { color: C.ink, fontFamily: F.bold, fontSize: 15, textAlign: 'center' },
  pick: { flexDirection: 'row', gap: 4, minHeight: 34, borderRadius: 12, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  pickTxt: { color: C.soft, fontFamily: F.bold, fontSize: 13 },
});
