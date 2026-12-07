import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { charById } from '../characters';
import { play } from '../sound';
import { drawMatch, getStore, setStore } from '../store';
import { C, F } from '../theme';

export default function Draw() {
  const insets = useSafeAreaInsets();
  const match = useMemo(() => {
    const m = getStore().match ?? drawMatch();
    if (!getStore().match) setStore({ match: m });
    return m;
  }, []);
  const online = getStore().online;
  const golgeIndex = match.seats.findIndex((s) => s.side === 'golge');
  const n = match.seats.length;
  const [lit, setLit] = useState(0);
  const [done, setDone] = useState(false);
  // online the server starts the round on its own clock, so the countdown is shorter
  const [count, setCount] = useState(online ? 2 : 3);

  // spin the light around the circle, slowing down until it stops on the shadow
  useEffect(() => {
    let i = 0;
    let delay = 70;
    const total = 12 + (((golgeIndex - 12) % n) + n) % n;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      i += 1;
      setLit(i % n);
      Haptics.selectionAsync().catch(() => {});
      play('tik', 0.6);
      if (i >= total) {
        setDone(true);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        return;
      }
      delay *= 1.16;
      timer = setTimeout(tick, delay);
    };
    timer = setTimeout(tick, 300);
    return () => clearTimeout(timer);
  }, [golgeIndex, n]);

  useEffect(() => {
    if (!done) return;
    if (count === 0) {
      router.replace(online ? '/cevrimici-oyun' : '/oyun');
      return;
    }
    play('tik', 1);
    const t = setTimeout(() => setCount((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [done, count, online]);

  const you = match.seats[0];
  const youGolge = match.playerSide === 'golge';
  // seats around a circle, the first one at the top
  const positions = match.seats.map((_, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { left: 120 + Math.cos(ang) * 120, top: 120 + Math.sin(ang) * 120 };
  });

  return (
    <View style={[styles.root, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 28 }]}>
      <Text style={styles.small}>
        Eski köşk · {match.seats.length} oyuncu{online ? ' · online' : ''}
      </Text>
      <Text style={styles.title}>{done ? 'Kura çekildi' : 'Kura çekiliyor'}</Text>

      <View style={styles.ring}>
        <View style={styles.center}>
          <Image source={charById(match.seats[golgeIndex].charId).sprites.idle} style={{ width: 96, height: 110, opacity: done ? 1 : 0.25 }} resizeMode="contain" />
        </View>
        {match.seats.map((s, i) => {
          const on = lit === i;
          const isG = done && i === golgeIndex;
          return (
            <View key={s.id} style={[styles.seat, positions[i], on && styles.seatOn, isG && styles.seatG]}>
              {done ? (
                <Image source={charById(s.charId).sprites.idle} style={{ width: 52, height: 52 }} resizeMode="contain" />
              ) : (
                <Text style={[styles.initial, on && { color: C.goldInk }]}>{s.name.charAt(0)}</Text>
              )}
              <Text style={[styles.seatName, (on || isG) && { color: isG ? C.shadow : C.goldInk }]}>{s.name}</Text>
            </View>
          );
        })}
      </View>

      <View style={styles.card}>
        {done ? (
          <>
            <Text style={styles.cardSmall}>Bu turun Gölge’si</Text>
            <Text style={[styles.cardBig, { color: youGolge ? C.shadow : C.gold }]}>{youGolge ? 'Sensin' : match.golgeName}</Text>
            <Text style={styles.cardBody}>
              {youGolge
                ? 'Görünmezsin. Fener ışığından uzak dur, Kaçakları yakala.'
                : `Sen ${charById(you.charId).name} ile Kaçak’sın. Takımınla 12 ışık topla.`}
            </Text>
          </>
        ) : (
          <Text style={styles.cardBody}>Işık kimde durursa Gölge o…</Text>
        )}
      </View>

      <View style={styles.count}>
        <Text style={styles.countTxt}>{done ? `Başlıyor · ${count}` : ' '}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, alignItems: 'center', paddingHorizontal: 24, gap: 14 },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  title: { color: C.ink, fontFamily: F.display, fontSize: 28 },
  ring: { width: 240, height: 240, marginVertical: 34 },
  center: {
    position: 'absolute',
    left: 50,
    top: 50,
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: C.deep,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seat: {
    position: 'absolute',
    width: 84,
    height: 84,
    marginLeft: -42,
    marginTop: -42,
    borderRadius: 42,
    backgroundColor: C.panel2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  seatOn: { backgroundColor: C.gold },
  seatG: { backgroundColor: C.shadowDeep, borderWidth: 2, borderColor: C.shadow },
  initial: { color: C.soft, fontFamily: F.display, fontSize: 24 },
  seatName: { color: C.soft, fontFamily: F.bold, fontSize: 12 },
  card: { alignSelf: 'stretch', backgroundColor: C.panel, borderRadius: 22, padding: 20, alignItems: 'center', gap: 6, minHeight: 130, justifyContent: 'center' },
  cardSmall: { color: C.muted, fontFamily: F.body, fontSize: 14 },
  cardBig: { fontFamily: F.display, fontSize: 30 },
  cardBody: { color: C.soft, fontFamily: F.body, fontSize: 15, textAlign: 'center', lineHeight: 21 },
  count: { marginTop: 'auto', alignSelf: 'stretch', height: 60, borderRadius: 18, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  countTxt: { color: C.ink, fontFamily: F.display, fontSize: 18 },
});
