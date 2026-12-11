import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { syncCharacters } from '../account';
import { Btn } from '../components/ui';
import { charById, charsOf } from '../characters';
import { GLOW_IDS, glowRgba, type GlowId } from '../game/glow';
import type { Side } from '../game/types';
import { session } from '../net/session';
import { PRICES } from '../progress';
import { getStore, setStore, unlockItem, useStore } from '../store';
import { C, F } from '../theme';
import { num, t } from '../i18n';

type Tab = Side | 'fener';

const HALO = require('../../assets/efekt/hale.png');

// Landscape: the chosen character is shown big on the left, the choices run in one row on the right.
export default function Characters() {
  const insets = useSafeAreaInsets();
  const { kacakChar, golgeChar, glow, progress } = useStore();
  const [tab, setTab] = useState<Tab>('kacak');
  const side: Side = tab === 'golge' ? 'golge' : 'kacak';
  const selected = tab === 'fener' ? glow : tab === 'kacak' ? kacakChar : golgeChar;
  const current = charById(tab === 'golge' ? golgeChar : kacakChar);
  const kacakSprite = charById(kacakChar).sprites.idle;
  const accent = tab === 'golge' ? C.shadow : C.gold;
  const owned = (id: string) => progress.unlocked.includes(id);

  const choose = (id: string) => {
    if (tab === 'fener') {
      setStore({ glow: id as GlowId });
      if (session.get().status === 'online') session.send({ t: 'look', glow: id });
      return;
    }
    setStore(tab === 'kacak' ? { kacakChar: id } : { golgeChar: id });
    syncCharacters(getStore().kacakChar, getStore().golgeChar);
  };

  const press = (id: string) => {
    if (owned(id)) return choose(id);
    if (!unlockItem(id)) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      return;
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    choose(id);
  };

  const items =
    tab === 'fener'
      ? GLOW_IDS.map((id) => ({ id, name: t.glows[id] }))
      : charsOf(side).map((c) => ({ id: c.id, name: c.name, sprite: c.sprites.idle }));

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
          <Text style={styles.title} numberOfLines={1} adjustsFontSizeToFit>
            {t.characters}
          </Text>
        </View>
        <View style={styles.wallet} accessibilityLabel={`${t.wallet}: ${t.lightsCount(progress.wallet)}`}>
          <View style={styles.walletDot} />
          <Text style={styles.walletTxt}>{num(progress.wallet)}</Text>
          <Text style={styles.walletLbl}>{t.wallet}</Text>
        </View>
        <View style={styles.tabs}>
          {(['kacak', 'golge', 'fener'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === s }}
              onPress={() => setTab(s)}
              style={[styles.tab, tab === s && styles.tabOn]}
            >
              <Text style={[styles.tabTxt, tab === s && styles.tabTxtOn]} numberOfLines={1} adjustsFontSizeToFit>
                {s === 'kacak' ? t.kacak : s === 'golge' ? t.golge : t.lanternTab}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.preview}>
          <View style={styles.previewStage}>
            {tab === 'fener' && <Image source={HALO} style={[styles.previewGlow, { tintColor: glowRgba(glow, 1) }]} resizeMode="contain" />}
            <Image source={current.sprites.idle} style={styles.previewSprite} resizeMode="contain" />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.previewName, { color: tab === 'fener' ? glowRgba(glow, 1) : accent }]}>
              {tab === 'fener' ? t.glows[glow] : current.name}
            </Text>
            <Text style={styles.previewBlurb} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>
              {tab === 'fener' ? t.lanternHint : current.blurb}
            </Text>
          </View>
        </View>
        <Btn kind="gold" label={t.ok} onPress={() => router.back()} />
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flex: 1 }} contentContainerStyle={styles.row}>
        {items.map((c) => {
          const on = c.id === selected;
          const mine = owned(c.id);
          const price = PRICES[c.id] ?? 0;
          const short = !mine && progress.wallet < price;
          const label = on ? t.selected : mine ? t.select : t.unlockFor(price);
          return (
            <Pressable
              key={c.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled: short }}
              accessibilityLabel={mine ? c.name : `${c.name}, ${t.locked}, ${short ? t.needMore(price - progress.wallet) : label}`}
              onPress={() => press(c.id)}
              style={[styles.card, on && { borderColor: tab === 'fener' ? glowRgba(c.id, 1) : accent }]}
            >
              <View style={[styles.stage, tab === 'golge' && { backgroundColor: '#0a0f1f' }]}>
                {'sprite' in c ? (
                  <Image source={c.sprite} style={[styles.sprite, !mine && styles.dim]} resizeMode="contain" />
                ) : (
                  <View style={[styles.glowWrap, !mine && styles.dim]}>
                    <Image source={HALO} style={[styles.halo, { tintColor: glowRgba(c.id, 1) }]} resizeMode="contain" />
                    <Image source={kacakSprite} style={styles.glowSprite} resizeMode="contain" />
                  </View>
                )}
                {!mine && (
                  <View style={styles.lock}>
                    <Ionicons name="lock-closed" size={14} color={C.ink} />
                  </View>
                )}
              </View>
              <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                {c.name}
              </Text>
              <View
                style={[
                  styles.pick,
                  on && { backgroundColor: accent },
                  !mine && !short && { backgroundColor: C.gold },
                  short && styles.pickShort,
                ]}
              >
                {on && <Ionicons name="checkmark" size={14} color={C.goldInk} />}
                {!mine && <Ionicons name={short ? 'lock-closed' : 'lock-open'} size={13} color={short ? C.muted : C.goldInk} />}
                <Text
                  style={[styles.pickTxt, (on || (!mine && !short)) && { color: C.goldInk }, short && { color: C.muted }]}
                  numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}
                >
                  {mine || short ? (mine ? label : num(price)) : label}
                </Text>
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
  stage: { flex: 1, minHeight: 120, borderRadius: 14, backgroundColor: '#121a2b', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  sprite: { width: '88%', height: '80%' },
  name: { color: C.ink, fontFamily: F.bold, fontSize: 15, textAlign: 'center' },
  pick: { flexDirection: 'row', gap: 4, minHeight: 34, borderRadius: 12, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  pickTxt: { color: C.soft, fontFamily: F.bold, fontSize: 13 },
  pickShort: { backgroundColor: C.panel2, opacity: 0.8 },
  dim: { opacity: 0.4 },
  lock: { position: 'absolute', top: 8, right: 8, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: 14, paddingHorizontal: 12, minHeight: 36 },
  walletDot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffcf6b', shadowColor: '#ffcf6b', shadowOpacity: 0.8, shadowRadius: 6, shadowOffset: { width: 0, height: 0 } },
  walletTxt: { color: C.gold, fontFamily: F.bold, fontSize: 16, fontVariant: ['tabular-nums'] },
  walletLbl: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  previewStage: { width: 74, height: 74, alignItems: 'center', justifyContent: 'center' },
  previewGlow: { position: 'absolute', width: 110, height: 110, opacity: 0.9 },
  glowWrap: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center' },
  halo: { position: 'absolute', width: 200, height: 200, opacity: 0.95 },
  glowSprite: { width: '70%', height: '70%' },
});
