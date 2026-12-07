import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { charsOf } from '../characters';
import type { Side } from '../game/types';
import { syncCharacters } from '../account';
import { getStore, setStore, useStore } from '../store';
import { C, F } from '../theme';

export default function Characters() {
  const insets = useSafeAreaInsets();
  const { kacakChar, golgeChar } = useStore();
  const [side, setSide] = useState<Side>('kacak');
  const selected = side === 'kacak' ? kacakChar : golgeChar;

  return (
    <View style={{ flex: 1, backgroundColor: C.night, paddingTop: insets.top + 16 }}>
      <View style={styles.header}>
        <Text style={styles.title}>Karakterler</Text>
        <Text style={styles.sub}>Kurada hangi rol çıkarsa o rolün karakteriyle oynarsın.</Text>
        <View style={styles.tabs}>
          {(['kacak', 'golge'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: side === s }}
              onPress={() => setSide(s)}
              style={[styles.tab, side === s && styles.tabOn]}
            >
              <Text style={[styles.tabTxt, side === s && styles.tabTxtOn]}>{s === 'kacak' ? 'Kaçak' : 'Gölge'}</Text>
            </Pressable>
          ))}
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.grid}>
        {charsOf(side).map((c) => {
          const on = c.id === selected;
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              accessibilityLabel={c.name}
              onPress={() => {
                setStore(side === 'kacak' ? { kacakChar: c.id } : { golgeChar: c.id });
                syncCharacters(getStore().kacakChar, getStore().golgeChar);
              }}
              style={[styles.card, on && { borderColor: side === 'kacak' ? C.gold : C.shadow }]}
            >
              <View style={[styles.stage, side === 'golge' && { backgroundColor: '#0a0f1f' }]}>
                <Image source={c.sprites.idle} style={styles.sprite} resizeMode="contain" />
              </View>
              <Text style={styles.name}>{c.name}</Text>
              <Text style={styles.blurb}>{c.blurb}</Text>
              {on && <Text style={[styles.badge, { color: side === 'kacak' ? C.gold : C.shadow }]}>Seçili</Text>}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ padding: 20, paddingBottom: insets.bottom + 16 }}>
        <Btn kind="gold" label="Tamam" onPress={() => router.back()} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, gap: 6 },
  title: { color: C.ink, fontFamily: F.display, fontSize: 28 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 14 },
  tabs: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 16, padding: 4, marginTop: 10 },
  tab: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: C.panel2 },
  tabTxt: { color: C.muted, fontFamily: F.medium, fontSize: 15 },
  tabTxtOn: { color: C.ink },
  grid: { padding: 20, flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: { width: '23%', minWidth: 150, flexGrow: 1, backgroundColor: C.panel, borderRadius: 20, padding: 12, gap: 4, borderWidth: 2, borderColor: 'transparent' },
  stage: { height: 140, borderRadius: 14, backgroundColor: '#121a2b', alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  sprite: { width: '80%', height: 120 },
  name: { color: C.ink, fontFamily: F.bold, fontSize: 15 },
  blurb: { color: C.muted, fontFamily: F.body, fontSize: 13, lineHeight: 18 },
  badge: { fontFamily: F.bold, fontSize: 12, marginTop: 4 },
});
