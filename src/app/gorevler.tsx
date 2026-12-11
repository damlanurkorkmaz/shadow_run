import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { num, t } from '../i18n';
import { BADGES, DAILY_BONUS, dayKey, liveStreak, questById, streakBoost } from '../progress';
import { refreshDay, useStore } from '../store';
import { C, F } from '../theme';

type Tab = 'quests' | 'badges';

const BADGE_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  first: 'footsteps',
  lights100: 'sparkles',
  lights1000: 'sunny',
  untouched: 'shield-checkmark',
  lastSecond: 'timer',
  hunter: 'paw',
  allCaught: 'skull',
  lantern20: 'flashlight',
  blackout: 'moon',
  explorer: 'map',
  social: 'people',
  streak7: 'flame',
  collector: 'albums',
};

// Landscape: streak and wallet on the left, today's quests or the badge wall on the right.
export default function Quests() {
  const insets = useSafeAreaInsets();
  const { progress } = useStore();
  const [tab, setTab] = useState<Tab>('quests');
  useEffect(refreshDay, []);
  const streak = liveStreak(progress, dayKey());
  const boost = Math.round((streakBoost(streak) - 1) * 100);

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
            {tab === 'quests' ? t.quests : t.badges}
          </Text>
        </View>
        <View style={styles.tabs}>
          {(['quests', 'badges'] as const).map((s) => (
            <Pressable
              key={s}
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === s }}
              onPress={() => setTab(s)}
              style={[styles.tab, tab === s && styles.tabOn]}
            >
              <Text style={[styles.tabTxt, tab === s && styles.tabTxtOn]}>
                {s === 'quests' ? t.quests : `${t.badges} ${progress.badges.length}/${BADGES.length}`}
              </Text>
            </Pressable>
          ))}
        </View>
        <View style={styles.streak}>
          <Ionicons name="flame" size={30} color={streak ? '#ff9a4d' : C.muted} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={[styles.streakTitle, !streak && { color: C.soft }]}>{t.streakDays(streak)}</Text>
            <Text style={styles.streakHint} numberOfLines={3} adjustsFontSizeToFit minimumFontScale={0.7}>
              {streak ? t.streakHint(boost) : t.noStreak}
            </Text>
          </View>
        </View>
        <View style={styles.wallet}>
          <View style={styles.coin} />
          <Text style={styles.walletTxt}>{num(progress.wallet)}</Text>
          <Text style={styles.walletLbl}>{t.wallet}</Text>
        </View>
        <Btn kind="gold" label={t.ok} onPress={() => router.back()} />
      </View>

      {tab === 'quests' ? (
        <View style={styles.right}>
          <View style={styles.headRow}>
            <Text style={styles.head}>{t.dailyQuests}</Text>
            <Text style={styles.sub}>{t.questsRenew}</Text>
          </View>
          {progress.quests.map((id, i) => {
            const q = questById(id);
            const done = progress.qdone[i];
            const have = Math.min(q.target, Math.floor(progress.qp[i] ?? 0));
            const reward = Math.round(q.reward * streakBoost(streak));
            return (
              <View key={id} style={[styles.quest, done && styles.questDone]} accessible accessibilityLabel={t.questText[id](q.target)}>
                <View style={[styles.check, done && { backgroundColor: C.gold, borderColor: C.gold }]}>
                  {done && <Ionicons name="checkmark" size={18} color={C.goldInk} />}
                </View>
                <View style={{ flex: 1, gap: 6 }}>
                  <Text style={[styles.questTitle, done && { color: C.soft }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7} maxFontSizeMultiplier={1.2}>
                    {t.questText[id](q.target)}
                  </Text>
                  <View style={styles.barRow}>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${(have / q.target) * 100}%` }]} />
                    </View>
                    <Text style={styles.count}>
                      {have}/{q.target}
                    </Text>
                  </View>
                </View>
                <View style={[styles.reward, done && { opacity: 0.5 }]}>
                  <View style={styles.coinSmall} />
                  <Text style={styles.rewardTxt}>+{num(reward)}</Text>
                </View>
              </View>
            );
          })}
          <View style={[styles.bonus, progress.bonus && { borderColor: C.gold }]}>
            <Ionicons name={progress.bonus ? 'gift' : 'gift-outline'} size={20} color={C.gold} />
            <Text style={styles.bonusTxt}>{t.allQuestsBonus(DAILY_BONUS)}</Text>
            {progress.bonus && <Ionicons name="checkmark-circle" size={20} color={C.gold} />}
          </View>
        </View>
      ) : (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.grid} showsVerticalScrollIndicator={false}>
          {BADGES.map((b) => {
            const got = progress.badges.includes(b.id);
            const [name, how] = t.badgeText[b.id];
            return (
              <View key={b.id} style={[styles.badge, got && styles.badgeGot]} accessible accessibilityLabel={`${name}. ${how}`}>
                <View style={[styles.medal, got && styles.medalGot]}>
                  <Ionicons name={got ? BADGE_ICONS[b.id] : 'lock-closed'} size={got ? 24 : 18} color={got ? C.goldInk : C.muted} />
                </View>
                <Text style={[styles.badgeName, !got && { color: C.soft }]} numberOfLines={1} adjustsFontSizeToFit>
                  {name}
                </Text>
                <Text style={styles.badgeHow} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                  {how}
                </Text>
                <Text style={[styles.badgeReward, got && { color: C.muted }]}>+{num(b.reward)}</Text>
              </View>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', gap: 18 },
  left: { width: 230, gap: 10, justifyContent: 'space-between' },
  right: { flex: 1, gap: 8, justifyContent: 'center' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  back: { width: 36, height: 44, alignItems: 'flex-start', justifyContent: 'center' },
  title: { flex: 1, color: C.gold, fontFamily: F.logo, fontSize: 30 },
  tabs: { flexDirection: 'row', backgroundColor: C.panel, borderRadius: 16, padding: 4 },
  tab: { flex: 1, minHeight: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  tabOn: { backgroundColor: C.panel2 },
  tabTxt: { color: C.muted, fontFamily: F.medium, fontSize: 14 },
  tabTxtOn: { color: C.ink },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.panel, borderRadius: 18, padding: 12 },
  streakTitle: { color: '#ffb877', fontFamily: F.display, fontSize: 17 },
  streakHint: { color: C.muted, fontFamily: F.body, fontSize: 11, lineHeight: 15 },
  wallet: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.panel, borderRadius: 14, paddingHorizontal: 12, minHeight: 36 },
  coin: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#ffcf6b' },
  walletTxt: { color: C.gold, fontFamily: F.bold, fontSize: 16, fontVariant: ['tabular-nums'] },
  walletLbl: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  headRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  head: { color: C.ink, fontFamily: F.display, fontSize: 20 },
  sub: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  quest: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.panel, borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, minHeight: 62 },
  questDone: { backgroundColor: 'rgba(255,207,107,0.08)' },
  check: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  questTitle: { color: C.ink, fontFamily: F.bold, fontSize: 14, lineHeight: 18 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bar: { flex: 1, height: 6, borderRadius: 3, backgroundColor: C.panel2, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 3, backgroundColor: C.gold },
  count: { color: C.soft, fontFamily: F.medium, fontSize: 12, fontVariant: ['tabular-nums'] },
  reward: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: C.panel2, borderRadius: 12, paddingHorizontal: 10, minHeight: 30 },
  coinSmall: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#ffcf6b' },
  rewardTxt: { color: C.gold, fontFamily: F.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
  bonus: { flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 14, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.line, paddingHorizontal: 14, minHeight: 40 },
  bonusTxt: { flex: 1, color: C.soft, fontFamily: F.medium, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingVertical: 4 },
  badge: { width: 128, backgroundColor: C.panel, borderRadius: 18, padding: 10, gap: 4, alignItems: 'center' },
  badgeGot: { backgroundColor: 'rgba(255,207,107,0.1)', borderWidth: 1, borderColor: 'rgba(255,207,107,0.35)' },
  medal: { width: 44, height: 44, borderRadius: 22, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  medalGot: { backgroundColor: C.gold },
  badgeName: { color: C.ink, fontFamily: F.bold, fontSize: 13 },
  badgeHow: { color: C.muted, fontFamily: F.body, fontSize: 10.5, lineHeight: 13, textAlign: 'center', minHeight: 26 },
  badgeReward: { color: C.gold, fontFamily: F.bold, fontSize: 11, fontVariant: ['tabular-nums'] },
});
