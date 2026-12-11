import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { session } from '../net/session';
import { useSession } from '../net/useSession';
import { useStore } from '../store';
import { C, F } from '../theme';
import { num, t } from '../i18n';
import { rowKind, rowLabel } from '../resultText';
import { OUTBREAK_BONUS } from '../game/engine';

export default function Result() {
  const insets = useSafeAreaInsets();
  const { last, online } = useStore();

  if (!last) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 40, paddingHorizontal: 24 }]}>
        <Btn kind="gold" label={t.backToMenu} onPress={() => router.dismissTo('/')} />
      </View>
    );
  }

  const kacakWon = last.winner === 'kacak';
  const youWon = (last.playerSide === 'kacak') === kacakWon;
  const best = last.rows.find((r) => rowKind(r) !== 'golge');
  // the winning side's top scorer stands in the hero card
  const shadowSide = (r: (typeof last.rows)[number]) => rowKind(r) === 'golge' || rowKind(r) === 'donustu';
  const hero = last.rows.find((r) => shadowSide(r) !== kacakWon);
  const mins = Math.floor(last.seconds / 60);
  const secs = String(last.seconds % 60).padStart(2, '0');

  const rw = last.rewards;
  const iAmSalgin = last.rows.some((r) => r.isPlayer && r.title === 'salgin');
  const chips: { key: string; icon: keyof typeof Ionicons.glyphMap; label: string; amount: number; hot?: boolean }[] = rw
    ? [
        // the Salgın bonus is part of the round's points; show it as its own chip
        { key: 'round', icon: 'sparkles', label: t.roundLights, amount: rw.points - (iAmSalgin ? OUTBREAK_BONUS : 0) },
        ...(iAmSalgin
          ? [{ key: 'salgin', icon: 'git-network' as const, label: t.salgin, amount: OUTBREAK_BONUS, hot: true }]
          : []),
        ...(rw.hard ? [{ key: 'hard', icon: 'flame' as const, label: t.hardBonus, amount: rw.hard }] : []),
        ...rw.quests.map((q) => ({ key: `q${q.id}`, icon: 'checkmark-circle' as const, label: t.questDone, amount: q.reward, hot: true })),
        ...(rw.bonus ? [{ key: 'bonus', icon: 'gift' as const, label: t.dailyBonus, amount: rw.bonus, hot: true }] : []),
        ...rw.badges.map((b) => ({ key: `b${b.id}`, icon: 'ribbon' as const, label: t.badgeText[b.id][0], amount: b.reward, hot: true })),
      ]
    : [];
  const earned = chips.reduce((sum, c) => sum + c.amount, 0);

  const again = () => {
    // back to the map picker (it stays under this screen), so each round can be on a new map
    router.dismissTo('/harita');
  };

  return (
    <View
      style={[
        styles.root,
        styles.split,
        {
          paddingTop: insets.top + 14,
          paddingBottom: insets.bottom + 14,
          paddingLeft: insets.left + 18,
          paddingRight: insets.right + 18,
        },
      ]}
    >
      <View style={styles.left}>
        <View style={[styles.hero, !kacakWon && { backgroundColor: '#0b1226' }]}>
          <LinearGradient
            colors={kacakWon ? ['rgba(255,207,107,0.28)', 'rgba(255,207,107,0)'] : ['rgba(127,211,255,0.22)', 'rgba(127,211,255,0)']}
            style={StyleSheet.absoluteFill}
          />
          {hero && <Image source={charById(hero.charId).sprites.idle} style={styles.heroSprite} resizeMode="contain" />}
          <Text style={[styles.small, { color: kacakWon ? '#d9c79a' : '#a9b8de' }]}>
            {t.timeAndLights(`${mins}:${secs}`, last.collected, last.goal)}
          </Text>
          <Text style={[styles.title, { color: kacakWon ? '#ffe6a8' : '#cfe3ff' }]}>
            {kacakWon ? t.kacakWon : t.golgeWon}
          </Text>
          <Text style={styles.sub}>{youWon ? t.yourTeamWon : last.playerCaught ? t.caughtButOver : t.notThisTime}</Text>
        </View>
        {online ? (
          <OnlineActions />
        ) : (
          <View style={styles.actions}>
            <Btn kind="gold" icon="play" label={t.nextRound} onPress={again} />
            <Btn icon="home" label={t.backToMenu} onPress={() => router.dismissTo('/')} />
          </View>
        )}
      </View>

      <View style={styles.right}>
        <View style={styles.tableHead}>
          <Text style={styles.headTxt}>{t.scores}</Text>
          {best && (
            <Text style={styles.best} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
              {t.mostLight}<Text style={{ color: C.gold }}>{best.name}</Text>
            </Text>
          )}
        </View>
        <ScrollView style={styles.table} contentContainerStyle={{ paddingVertical: 2 }}>
          {last.rows.map((r, i) => (
            <View key={r.id} style={[styles.row, r.isPlayer && styles.rowMe, i === last.rows.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={styles.rank}>{i + 1}</Text>
              <Image source={charById(r.charId).sprites.idle} style={styles.avatar} resizeMode="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                  {r.name}
                  {r.isPlayer ? t.youTag : ''}
                </Text>
                <Text style={styles.role}>{rowLabel(r)}</Text>
              </View>
              {r.title === 'salgin' && (
                <View style={styles.title2} accessibilityLabel={`${t.salgin}: ${t.salginHint}`}>
                  <Ionicons name="git-network" size={12} color={C.goldInk} />
                  <Text style={styles.title2Txt}>{t.salgin}</Text>
                </View>
              )}
              <Text style={styles.pts}>{r.points}</Text>
            </View>
          ))}
        </ScrollView>
        {chips.length > 0 && (
          <View style={styles.rewards}>
            <View style={styles.rewardsHead}>
              <Text style={styles.rewardsTitle}>{t.rewardsTitle}</Text>
              <Text style={styles.rewardsTotal}>+{num(earned)}</Text>
              {rw && rw.streak > 0 && (
                <View style={styles.streak}>
                  <Ionicons name="flame" size={13} color="#ff9a4d" />
                  <Text style={styles.streakTxt}>{rw.streak}</Text>
                </View>
              )}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {chips.map((c) => (
                <View key={c.key} style={[styles.chip, c.hot && styles.chipHot]}>
                  <Ionicons name={c.icon} size={15} color={c.hot ? C.goldInk : C.gold} />
                  <Text style={[styles.chipLbl, c.hot && { color: C.goldInk }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
                    {c.label}
                  </Text>
                  <Text style={[styles.chipAmt, c.hot && { color: C.goldInk }]}>+{num(c.amount)}</Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}
      </View>
    </View>
  );
}

/** Online: rematch with the same room in one tap, or go back to the lobby, or leave. */
const OnlineActions = () => {
  const net = useSession();
  const { profile } = useStore();
  const players = (net.room?.players ?? []).filter((p) => p.connected);
  const ready = players.filter((p) => p.again).length;
  const asked = !!players.find((p) => p.id === profile?.id)?.again;
  const count = players.length > 1 ? ` · ${ready}/${players.length}` : '';
  return (
    <View style={styles.actions}>
      <Btn
        kind="gold"
        icon={asked ? 'hourglass' : 'refresh'}
        label={(asked ? t.waitingOthers : t.rematch) + count}
        disabled={asked || !net.room}
        onPress={() => session.send({ t: 'again' })}
      />
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Btn icon="people" label={t.lobbyShort} onPress={() => router.dismissTo('/lobi')} style={{ flex: 1, paddingHorizontal: 12 }} />
        <Btn
          icon="exit-outline"
          label={t.leave}
          onPress={() => {
            session.leaveRoom();
            router.dismissTo('/');
          }}
          style={{ flex: 1, paddingHorizontal: 12 }}
        />
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  split: { flexDirection: 'row', gap: 18 },
  left: { width: 300, gap: 12 },
  right: { flex: 1, gap: 8 },
  actions: { gap: 10 },
  hero: { flex: 1, borderRadius: 24, backgroundColor: '#1a1a14', padding: 18, justifyContent: 'flex-end', overflow: 'hidden', gap: 4 },
  heroSprite: { position: 'absolute', top: 10, right: 12, width: 130, height: 130 },
  small: { fontFamily: F.body, fontSize: 13 },
  title: { fontFamily: F.logo, fontSize: 34, lineHeight: 47 },
  sub: { color: C.soft, fontFamily: F.body, fontSize: 14 },
  tableHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, paddingHorizontal: 4 },
  headTxt: { color: C.ink, fontFamily: F.display, fontSize: 18 },
  best: { flexShrink: 1, color: C.muted, fontFamily: F.body, fontSize: 13 },
  table: { flex: 1, backgroundColor: '#121a2b', borderRadius: 20, paddingHorizontal: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, borderBottomWidth: 1, borderBottomColor: '#1c2640' },
  rowMe: { backgroundColor: 'rgba(255,207,107,0.06)', marginHorizontal: -14, paddingHorizontal: 14 },
  rank: { width: 16, color: '#7f8aa6', fontFamily: F.body, fontSize: 14 },
  avatar: { width: 40, height: 40 },
  name: { color: C.ink, fontFamily: F.medium, fontSize: 15 },
  role: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  pts: { color: C.gold, fontFamily: F.display, fontSize: 16 },
  rewards: { gap: 6 },
  title2: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: C.gold, borderRadius: 10, paddingHorizontal: 8, height: 22, marginRight: 10 },
  title2Txt: { color: C.goldInk, fontFamily: F.bold, fontSize: 11 },
  rewardsHead: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4 },
  rewardsTitle: { color: C.soft, fontFamily: F.medium, fontSize: 13 },
  rewardsTotal: { color: C.gold, fontFamily: F.bold, fontSize: 14, fontVariant: ['tabular-nums'] },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 2, marginLeft: 'auto' },
  streakTxt: { color: '#ffb877', fontFamily: F.bold, fontSize: 13 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: C.panel2, borderRadius: 14, paddingHorizontal: 12, minHeight: 34 },
  chipHot: { backgroundColor: C.gold },
  chipLbl: { color: C.soft, fontFamily: F.medium, fontSize: 12, maxWidth: 130 },
  chipAmt: { color: C.gold, fontFamily: F.bold, fontSize: 13, fontVariant: ['tabular-nums'] },
});
