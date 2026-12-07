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
    <ScrollView
      style={styles.root}
      contentContainerStyle={{ paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28, paddingHorizontal: 22, gap: 16 }}
    >
      <View style={[styles.hero, !kacakWon && { backgroundColor: '#0b1226' }]}>
        <View style={[styles.glow, { backgroundColor: kacakWon ? 'rgba(255,207,107,0.14)' : 'rgba(127,211,255,0.1)' }]} />
        <Text style={[styles.small, { color: kacakWon ? '#d9c79a' : '#a9b8de' }]}>
          {mins}:{secs} · {last.collected}/{last.goal} ışık
        </Text>
        <Text style={[styles.title, { color: kacakWon ? '#ffe6a8' : '#cfe3ff' }]}>
          {kacakWon ? 'Kaçaklar\nkazandı' : 'Gölge\nkazandı'}
        </Text>
        <Text style={styles.sub}>{youWon ? 'Senin takımın kazandı.' : last.playerCaught ? 'Yakalandın, ama tur bitti.' : 'Bu sefer olmadı.'}</Text>
      </View>

      {best && (
        <View style={styles.stat}>
          <Text style={styles.statLbl}>En çok ışık toplayan</Text>
          <Text style={styles.statVal}>{best.name}</Text>
        </View>
      )}

      <View style={styles.table}>
        {last.rows.map((r, i) => (
          <View key={r.id} style={[styles.row, i === last.rows.length - 1 && { borderBottomWidth: 0 }]}>
            <Text style={styles.rank}>{i + 1}</Text>
            <Image source={charById(r.charId).sprites.idle} style={styles.avatar} resizeMode="contain" />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>
                {r.name}
                {r.isPlayer ? ' (sen)' : ''}
              </Text>
              <Text style={styles.role}>{r.role}</Text>
            </View>
            <Text style={styles.pts}>{r.points}</Text>
          </View>
        ))}
      </View>

      <Btn kind="gold" label={online ? 'Lobiye dön' : 'Sonraki tur'} onPress={again} style={{ minHeight: 62 }} />
      <Btn
        label={online ? 'Odadan çık' : 'Menüye dön'}
        onPress={() => {
          if (online) session.leaveRoom();
          router.dismissTo('/');
        }}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night },
  hero: { height: 220, borderRadius: 26, backgroundColor: '#1a1a14', padding: 20, justifyContent: 'flex-end', overflow: 'hidden', gap: 4 },
  glow: { position: 'absolute', width: 320, height: 320, borderRadius: 160, top: -160, alignSelf: 'center' },
  small: { fontFamily: F.body, fontSize: 13 },
  title: { fontFamily: F.display, fontSize: 32, lineHeight: 36 },
  sub: { color: C.soft, fontFamily: F.body, fontSize: 15 },
  stat: { backgroundColor: C.panel, borderRadius: 16, padding: 14, gap: 2 },
  statLbl: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  statVal: { color: C.ink, fontFamily: F.bold, fontSize: 16 },
  table: { backgroundColor: '#121a2b', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderBottomWidth: 1, borderBottomColor: '#1c2640' },
  rank: { width: 16, color: '#7f8aa6', fontFamily: F.body, fontSize: 14 },
  avatar: { width: 40, height: 40 },
  name: { color: C.ink, fontFamily: F.medium, fontSize: 15 },
  role: { color: C.muted, fontFamily: F.body, fontSize: 12 },
  pts: { color: C.gold, fontFamily: F.display, fontSize: 16 },
});
