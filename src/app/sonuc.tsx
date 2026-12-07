import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { charById } from '../characters';
import { session } from '../net/session';
import { drawMatch, setStore, useStore } from '../store';
import { C, F } from '../theme';

export default function Result() {
  const insets = useSafeAreaInsets();
  const { last, online } = useStore();

  if (!last) {
    return (
      <View style={[styles.root, { paddingTop: insets.top + 40, paddingHorizontal: 24 }]}>
        <Btn kind="gold" label="Menüye dön" onPress={() => router.dismissTo('/')} />
      </View>
    );
  }

  const kacakWon = last.winner === 'kacak';
  const youWon = (last.playerSide === 'kacak') === kacakWon;
  const best = last.rows.find((r) => r.role.startsWith('Kaçak') || r.role.startsWith('Avlandı'));
  // the winning side's top scorer stands in the hero card
  const hero = last.rows.find((r) => (kacakWon ? !r.role.startsWith('Gölge') : r.role.startsWith('Gölge')));
  const mins = Math.floor(last.seconds / 60);
  const secs = String(last.seconds % 60).padStart(2, '0');

  const again = () => {
    if (online) {
      router.replace('/lobi');
      return;
    }
    setStore({ match: drawMatch(), online: false });
    router.replace('/kura');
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
            {mins}:{secs} · {last.collected}/{last.goal} ışık
          </Text>
          <Text style={[styles.title, { color: kacakWon ? '#ffe6a8' : '#cfe3ff' }]}>
            {kacakWon ? 'Kaçaklar kazandı' : 'Gölge kazandı'}
          </Text>
          <Text style={styles.sub}>{youWon ? 'Senin takımın kazandı.' : last.playerCaught ? 'Yakalandın, ama tur bitti.' : 'Bu sefer olmadı.'}</Text>
        </View>
        <View style={styles.actions}>
          <Btn kind="gold" icon={online ? 'people' : 'play'} label={online ? 'Lobiye dön' : 'Sonraki tur'} onPress={again} />
          <Btn
            icon={online ? 'exit-outline' : 'home'}
            label={online ? 'Odadan çık' : 'Menüye dön'}
            onPress={() => {
              if (online) session.leaveRoom();
              router.dismissTo('/');
            }}
          />
        </View>
      </View>

      <View style={styles.right}>
        <View style={styles.tableHead}>
          <Text style={styles.headTxt}>Skorlar</Text>
          {best && (
            <Text style={styles.best} numberOfLines={1}>
              En çok ışık: <Text style={{ color: C.gold }}>{best.name}</Text>
            </Text>
          )}
        </View>
        <ScrollView style={styles.table} contentContainerStyle={{ paddingVertical: 2 }}>
          {last.rows.map((r, i) => (
            <View key={r.id} style={[styles.row, r.isPlayer && styles.rowMe, i === last.rows.length - 1 && { borderBottomWidth: 0 }]}>
              <Text style={styles.rank}>{i + 1}</Text>
              <Image source={charById(r.charId).sprites.idle} style={styles.avatar} resizeMode="contain" />
              <View style={{ flex: 1 }}>
                <Text style={styles.name} numberOfLines={1}>
                  {r.name}
                  {r.isPlayer ? ' (sen)' : ''}
                </Text>
                <Text style={styles.role}>{r.role}</Text>
              </View>
              <Text style={styles.pts}>{r.points}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  split: { flexDirection: 'row', gap: 18 },
  left: { width: 300, gap: 12 },
  right: { flex: 1, gap: 8 },
  actions: { gap: 10 },
  hero: { flex: 1, borderRadius: 24, backgroundColor: '#1a1a14', padding: 18, justifyContent: 'flex-end', overflow: 'hidden', gap: 4 },
  heroSprite: { position: 'absolute', top: 10, right: 12, width: 130, height: 130 },
  small: { fontFamily: F.body, fontSize: 13 },
  title: { fontFamily: F.logo, fontSize: 34, lineHeight: 38 },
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
});
