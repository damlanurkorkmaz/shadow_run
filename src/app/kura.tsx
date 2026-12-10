import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { charById } from '../characters';
import { goalFor } from '../game/engine';
import { play } from '../sound';
import { mapById } from '../game/map';
import { drawMatch, getStore, setStore } from '../store';
import { C, F } from '../theme';
import { t } from '../i18n';

/** Radius of the seat circle. */
const R = 105;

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

  const you = match.seats.find((x) => x.isPlayer) ?? match.seats[0];
  const youGolge = match.playerSide === 'golge';
  // seats around a circle, the first one at the top
  const positions = match.seats.map((_, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / n;
    return { left: R + Math.cos(ang) * R, top: R + Math.sin(ang) * R };
  });

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: insets.top + 16,
          paddingBottom: insets.bottom + 16,
          paddingLeft: insets.left + 24,
          paddingRight: insets.right + 24,
        },
      ]}
    >
      <View style={styles.ring}>
        <View style={styles.center}>
          <Image source={charById(match.seats[golgeIndex].charId).sprites.idle} style={{ width: 80, height: 92, opacity: done ? 1 : 0.25 }} resizeMode="contain" />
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

      <View style={styles.side}>
      <Text style={styles.small}>
        {match.mode === 'bulasma' ? `${t.modes.bulasma.name} · ` : ''}
        {t.drawInfo(t.maps[mapById(match.mapId).id].name, match.seats.length, online)}
      </Text>
      <Text style={styles.title}>{done ? t.drawn : t.drawing}</Text>
      <View style={styles.card}>
        {done ? (
          <>
            <Text style={styles.cardSmall}>{t.thisRoundsShadow}</Text>
            <Text style={[styles.cardBig, { color: youGolge ? C.shadow : C.gold }]}>{youGolge ? t.itsYou : match.golgeName}</Text>
            <Text style={styles.cardBody}>
              {youGolge
                ? t.youAreShadow
                : t.youAreRunner(charById(you.charId).name, goalFor(n - 1, match.mode))}
            </Text>
          </>
        ) : (
          <Text style={styles.cardBody}>{t.whoIsShadow}</Text>
        )}
      </View>

      <View style={styles.count}>
        <Text style={styles.countTxt}>{done ? t.startsIn(count) : ' '}</Text>
      </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.night, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 48 },
  side: { flex: 1, maxWidth: 380, gap: 12 },
  small: { color: C.muted, fontFamily: F.body, fontSize: 13 },
  title: { color: C.ink, fontFamily: F.display, fontSize: 28 },
  ring: { width: R * 2, height: R * 2, margin: 42 },
  center: {
    position: 'absolute',
    left: R - 60,
    top: R - 60,
    width: 120,
    height: 120,
    borderRadius: 60,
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
  count: { alignSelf: 'stretch', height: 60, borderRadius: 18, backgroundColor: C.panel2, alignItems: 'center', justifyContent: 'center' },
  countTxt: { color: C.ink, fontFamily: F.display, fontSize: 18 },
});
