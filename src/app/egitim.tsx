'use no memo';
/* The tutorial reads the live round (a mutable object) while rendering, like the game screen. */
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn } from '../components/ui';
import { createGame, golgeOf, playerOf } from '../game/engine';
import { dist } from '../game/geom';
import { GameView } from '../game/GameView';
import type { GameState } from '../game/types';
import { play } from '../sound';
import { drawMatch, getStore, setStore } from '../store';
import { C, F } from '../theme';

type Step = { title: string; body: string };

const STEPS: Step[] = [
  { title: 'Hareket et', body: 'Ekranın herhangi bir yerine dokun ve sürükle. Parlayan ışık küresine git.' },
  { title: 'Fenerini yak', body: 'Sağ alttaki Fener butonuna bas. Fener önünü aydınlatır ama pil harcar.' },
  {
    title: 'Gölge geliyor',
    body: 'Mavi ayak izlerini ve kalp atışını takip et. Gölge’ye dön ve fenerini ona tut: ışıkta görünür olur ve yavaşlar.',
  },
  {
    title: 'Saklan',
    body: 'Feneri söndür ve Gölge’den uzaklaş. Fener açıkken Gölge seni uzaktan görür.',
  },
  { title: 'Işıkları topla', body: 'Son olarak 2 ışık daha topla. Gerçek turda takımınla 15 ışık toplayacaksın.' },
];

export default function Tutorial() {
  const insets = useSafeAreaInsets();
  const [game] = useState<GameState>(() => {
    const { kacakChar, golgeChar } = getStore();
    const s = createGame(
      [
        { id: 'sen', name: 'Sen', side: 'kacak', charId: kacakChar, isPlayer: true },
        { id: 'golge', name: 'Gölge', side: 'golge', charId: golgeChar, isPlayer: false },
      ],
      { activeOrbs: 0, noCatch: true, duration: 9999, goal: 99 },
    );
    const g = golgeOf(s)!;
    g.speedScale = 0;
    // no blackout or dash while learning: the shadow only walks
    s.blackoutUsed = true;
    g.dashReadyAt = Number.POSITIVE_INFINITY;
    s.orbs.push({ id: s.nextOrbId++, x: 340, y: 700, born: 0 });
    return s;
  });
  const stepRef = useRef(0);
  const revealed = useRef(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [done, setDone] = useState(false);

  const advance = () => {
    stepRef.current += 1;
    play('tik', 0.8);
    if (stepRef.current >= STEPS.length) {
      setDone(true);
      setStore({ tutorialDone: true });
      play('kazandi');
      return;
    }
    setStepIndex(stepRef.current);
  };

  const onTick = (s: GameState, dt: number) => {
    const me = playerOf(s);
    const g = golgeOf(s)!;
    switch (stepRef.current) {
      case 0:
        if (s.collected >= 1) advance();
        break;
      case 1:
        if (me.lanternOn) {
          // bring the shadow in from the corridor above
          g.x = 460;
          g.y = 560;
          g.speedScale = 0.5;
          advance();
        }
        break;
      case 2:
        if (g.revealed) revealed.current += dt;
        if (revealed.current > 1) {
          g.speedScale = 0.55;
          advance();
        }
        break;
      case 3:
        if (!me.lanternOn && dist(me.x, me.y, g.x, g.y) > 280) {
          g.speedScale = 0.45;
          s.orbs.push({ id: s.nextOrbId++, x: 110, y: 330, born: s.t });
          s.orbs.push({ id: s.nextOrbId++, x: 300, y: 930, born: s.t });
          advance();
        }
        break;
      case 4:
        if (s.collected >= 3) {
          g.speedScale = 0;
          advance();
        }
        break;
    }
  };

  const step = STEPS[Math.min(stepIndex, STEPS.length - 1)];

  const banner = done ? null : (
    <View style={styles.card}>
      <Text style={styles.count}>
        {stepIndex + 1}/{STEPS.length}
      </Text>
      <Text style={styles.title}>{step.title}</Text>
      <Text style={styles.body}>{step.body}</Text>
    </View>
  );

  return (
    <View style={{ flex: 1 }}>
      <GameView game={game} onTick={onTick} banner={banner} pulse={stepIndex === 1 ? 'primary' : undefined} bare />
      {done && (
        <View style={[styles.overlay, { paddingBottom: insets.bottom + 24 }]}>
          <View style={styles.doneCard}>
            <Text style={styles.doneTitle}>Hazırsın</Text>
            <Text style={styles.doneBody}>
              Kurada Gölge çıkarsa görünmez olursun. Kaçaklara dokunarak onları yakalarsın. Atıl ile kısa süre hızlanır,
              Karartma ile bütün fenerleri 5 saniye söndürürsün.
            </Text>
            <Btn
              kind="gold"
              label="İlk turu oyna"
              onPress={() => {
                setStore({ match: drawMatch(), online: false });
                router.replace('/kura');
              }}
            />
            <Btn label="Menüye dön" onPress={() => router.dismissTo('/')} />
          </View>
        </View>
      )}
    </View>
  );
}

const halo = { textShadowColor: 'rgba(0,0,0,0.95)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 1 } };

const styles = StyleSheet.create({
  // no box behind the instructions: plain text with a dark halo stays readable over the map
  card: { gap: 2 },
  count: { color: C.gold, fontFamily: F.bold, fontSize: 12, ...halo },
  title: { color: '#fff', fontFamily: F.display, fontSize: 17, ...halo },
  body: { color: '#eef2fb', fontFamily: F.medium, fontSize: 14, lineHeight: 19, ...halo },
  doneBody: { color: C.soft, fontFamily: F.body, fontSize: 15, lineHeight: 21 },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(5,7,13,0.78)',
    justifyContent: 'flex-end',
    padding: 20,
  },
  doneCard: { backgroundColor: C.panel, borderRadius: 24, padding: 22, gap: 12, width: '100%', maxWidth: 560, alignSelf: 'center' },
  doneTitle: { color: C.gold, fontFamily: F.display, fontSize: 30 },
});
