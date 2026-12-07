'use no memo';
/* The round lives in a mutable ref that changes every frame, and the screen re-renders once per frame.
 * The React Compiler would cache renders keyed on that unchanged ref, so it is switched off here. */
/* eslint-disable react-hooks/refs */
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState, type GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Chip } from '../components/ui';
import { createGame, golgeOf, isBlackout, playerOf, results, step, timeLeft } from '../game/engine';
import { GameCanvas } from '../game/GameCanvas';
import { dist } from '../game/geom';
import { EMPTY_INPUT, type GameState, type Input } from '../game/types';
import { drawMatch, getStore, setStore } from '../store';
import { C, F } from '../theme';

const STICK = 56;

type Stick = { id: string; ox: number; oy: number; x: number; y: number };
type Zone = { name: 'primary' | 'secondary'; cx: number; cy: number; r: number };

const fmt = (sec: number) => {
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export default function Game() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const gameRef = useRef<GameState | null>(null);
  if (!gameRef.current) {
    const match = getStore().match ?? drawMatch();
    gameRef.current = createGame(match.seats);
  }
  const s = gameRef.current;
  const [, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const stick = useRef<Stick | null>(null);
  const pending = useRef<Input>({ ...EMPTY_INPUT });
  const beat = useRef(0);
  const ended = useRef(false);

  const player = playerOf(s);
  const isGolge = player.role === 'golge';
  const isKucuk = player.role === 'kucuk';

  // touch zones for the round buttons, in screen coordinates
  const bottom = height - insets.bottom - 36;
  const zones: Zone[] = [
    { name: 'primary', cx: width - 28 - 48, cy: bottom - 48, r: 56 },
    { name: 'secondary', cx: width - 28 - 96 - 22 - 34, cy: bottom - 34, r: 42 },
  ];

  /** Haptics, heartbeat and the end of the round. */
  const react = (dt: number) => {
    const me = playerOf(s);
    for (const e of s.events) {
      if (e.type === 'orb' && e.actorId === me.id) Haptics.selectionAsync().catch(() => {});
      if (e.type === 'caught') {
        Haptics.notificationAsync(
          e.actorId === me.id ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning,
        ).catch(() => {});
      }
      if (e.type === 'blackout') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }
    const g = golgeOf(s);
    if (g && me.role === 'kacak') {
      const d = dist(me.x, me.y, g.x, g.y);
      if (d < 240) {
        beat.current -= dt;
        if (beat.current <= 0) {
          beat.current = 0.32 + (d / 240) * 0.9;
          Haptics.impactAsync(d < 120 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        }
      }
    }
    if (s.phase === 'end' && !ended.current) {
      ended.current = true;
      const store = getStore();
      const rows = results(s);
      const mine = rows.find((r) => r.isPlayer)?.points ?? 0;
      setStore({
        lights: store.lights + mine,
        rounds: store.rounds + 1,
        last: {
          winner: s.winner ?? 'golge',
          playerSide: store.match?.playerSide ?? 'kacak',
          playerCaught: me.role === 'kucuk',
          rows,
          collected: s.collected,
          goal: s.goal,
          seconds: Math.round(s.t),
        },
      });
      setTimeout(() => router.replace('/sonuc'), 1400);
    }
  };

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!pausedRef.current && dt > 0) {
        const st = stick.current;
        const input: Input = { ...pending.current, mx: 0, my: 0 };
        if (st) {
          const dx = st.x - st.ox;
          const dy = st.y - st.oy;
          const d = Math.hypot(dx, dy);
          if (d > 6) {
            const k = Math.min(1, d / STICK);
            input.mx = (dx / d) * k;
            input.my = (dy / d) * k;
          }
        }
        pending.current = { ...EMPTY_INPUT };
        step(s, input, dt);
        react(dt);
      }
      setFrame((f) => (f + 1) % 1000000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // the loop reads everything through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hitZone = (x: number, y: number) => zones.find((z) => Math.hypot(x - z.cx, y - z.cy) < z.r);

  const press = (zone: Zone['name']) => {
    const me = playerOf(s);
    if (me.role === 'kacak' && zone === 'primary') pending.current.toggleLantern = true;
    if (me.role === 'golge' && zone === 'primary') pending.current.blackout = true;
    if (me.role === 'golge' && zone === 'secondary') pending.current.dash = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const onStart = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      const zone = hitZone(t.pageX, t.pageY);
      if (zone) {
        press(zone.name);
        continue;
      }
      if (!stick.current) {
        stick.current = { id: String(t.identifier), ox: t.pageX, oy: t.pageY, x: t.pageX, y: t.pageY };
      }
    }
  };
  const onMove = (e: GestureResponderEvent) => {
    const st = stick.current;
    if (!st) return;
    for (const t of e.nativeEvent.changedTouches) {
      if (String(t.identifier) !== st.id) continue;
      st.x = t.pageX;
      st.y = t.pageY;
      // drag the base along so the stick never feels stuck at the edge
      const dx = st.x - st.ox;
      const dy = st.y - st.oy;
      const d = Math.hypot(dx, dy);
      if (d > STICK * 1.6) {
        st.ox = st.x - (dx / d) * STICK * 1.6;
        st.oy = st.y - (dy / d) * STICK * 1.6;
      }
    }
  };
  const onEnd = (e: GestureResponderEvent) => {
    const st = stick.current;
    if (!st) return;
    for (const t of e.nativeEvent.changedTouches) {
      if (String(t.identifier) === st.id) stick.current = null;
    }
  };

  const setPause = (p: boolean) => {
    pausedRef.current = p;
    stick.current = null;
    setPaused(p);
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' && s.phase === 'play') setPause(true);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const g = golgeOf(s);
  const near = g && player.role === 'kacak' ? dist(player.x, player.y, g.x, g.y) : Infinity;
  const blackout = isBlackout(s);
  const runners = s.actors.filter((a) => a.role !== 'golge');
  const st = stick.current;
  let knobX = 0;
  let knobY = 0;
  if (st) {
    const dx = st.x - st.ox;
    const dy = st.y - st.oy;
    const d = Math.hypot(dx, dy) || 1;
    const k = Math.min(d, STICK);
    knobX = (dx / d) * k;
    knobY = (dy / d) * k;
  }
  const dashReady = s.t >= player.dashReadyAt;

  return (
    <View style={styles.root}>
      <GameCanvas state={s} viewer={player} width={width} height={height} />

      <View
        style={StyleSheet.absoluteFill}
        onTouchStart={onStart}
        onTouchMove={onMove}
        onTouchEnd={onEnd}
        onTouchCancel={onEnd}
      />

      {/* joystick */}
      {st && (
        <View pointerEvents="none" style={[styles.stickBase, { left: st.ox - STICK, top: st.oy - STICK }]}>
          <View style={[styles.stickKnob, { transform: [{ translateX: knobX }, { translateY: knobY }] }]} />
        </View>
      )}
      {!st && s.t < 6 && (
        <View pointerEvents="none" style={[styles.hint, { bottom: insets.bottom + 60 }]}>
          <Text style={styles.hintTxt}>Ekranın herhangi bir yerine dokunup sürükle</Text>
        </View>
      )}

      {/* top bar */}
      <View style={[styles.top, { top: insets.top + 8 }]} pointerEvents="box-none">
        <Chip>
          <Text style={styles.timer}>{fmt(timeLeft(s))}</Text>
        </Chip>
        <View style={[styles.progress]}>
          {isGolge ? (
            <>
              <Text style={styles.progLbl}>Avlanan</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {runners.map((r) => (
                  <View key={r.id} style={[styles.dot, r.role === 'kucuk' && { backgroundColor: C.shadow, borderColor: C.shadow }]} />
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.progLbl}>
                Işık {s.collected}/{s.goal}
              </Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${(s.collected / s.goal) * 100}%` }]} />
              </View>
            </>
          )}
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Duraklat" onPress={() => setPause(true)} style={styles.pause}>
          <View style={styles.pauseBar} />
          <View style={styles.pauseBar} />
        </Pressable>
      </View>

      <View pointerEvents="none" style={[styles.status, { top: insets.top + 60 }]}>
        {blackout && (
          <Chip tone="danger">
            <Text style={styles.warn}>Karartma! Fenerler yanmıyor</Text>
          </Chip>
        )}
        {!blackout && near < 170 && (
          <Chip tone="danger">
            <Text style={styles.warn}>Gölge çok yakın</Text>
          </Chip>
        )}
        {isGolge && !blackout && (
          <Chip>
            <Text style={[styles.warn, { color: '#a9c4ff' }]}>{player.revealed ? 'Fener seni görüyor, yavaşladın' : 'Görünmezsin'}</Text>
          </Chip>
        )}
        {isKucuk && (
          <Chip>
            <Text style={[styles.warn, { color: '#a9c4ff' }]}>Yakalandın. Kaçaklara dokunup onları yavaşlat</Text>
          </Chip>
        )}
      </View>

      {/* round buttons, drawn only: touches are read by the layer above */}
      {player.role === 'kacak' && (
        <View pointerEvents="none" style={[styles.zone, zoneBox(zones[0])]}>
          <View style={[styles.lamp, player.lanternOn && styles.lampOn, blackout && { opacity: 0.4 }]}>
            <Text style={[styles.lampTxt, player.lanternOn && { color: C.goldInk }]}>{player.lanternOn ? 'Söndür' : 'Fener'}</Text>
          </View>
          <View style={styles.battery}>
            <View style={[styles.batteryFill, { width: `${player.battery}%` }, player.battery < 25 && { backgroundColor: C.danger }]} />
          </View>
        </View>
      )}
      {isGolge && (
        <>
          <View pointerEvents="none" style={[styles.zone, zoneBox(zones[0])]}>
            <View style={[styles.lamp, styles.dark, s.blackoutUsed && { opacity: 0.35 }]}>
              <Text style={[styles.lampTxt, { fontSize: 13 }]}>{s.blackoutUsed ? 'Kullanıldı' : 'Karartma'}</Text>
            </View>
          </View>
          <View pointerEvents="none" style={[styles.zone, zoneBox(zones[1])]}>
            <View style={[styles.small, !dashReady && { opacity: 0.4 }]}>
              <Text style={styles.smallTxt}>Atıl</Text>
            </View>
          </View>
        </>
      )}

      {paused && (
        <View style={styles.overlay}>
          <View style={styles.pauseCard}>
            <Text style={styles.pauseTitle}>Mola</Text>
            <Text style={styles.pauseBody}>Gölge de bekliyor.</Text>
            <Btn kind="gold" label="Devam" onPress={() => setPause(false)} />
            <Btn label="Turu bırak" onPress={() => router.dismissTo('/')} />
          </View>
        </View>
      )}
    </View>
  );
}

const zoneBox = (z: Zone) => ({ left: z.cx - z.r, top: z.cy - z.r, width: z.r * 2, height: z.r * 2 });

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#020308' },
  top: { position: 'absolute', left: 14, right: 14, flexDirection: 'row', alignItems: 'center', gap: 8 },
  timer: { color: C.ink, fontFamily: F.display, fontSize: 16 },
  progress: {
    flex: 1,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(18,26,43,0.85)',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  progLbl: { color: C.soft, fontFamily: F.medium, fontSize: 13 },
  bar: { flex: 1, height: 8, borderRadius: 8, backgroundColor: '#0a0f1c', overflow: 'hidden' },
  barFill: { height: '100%', backgroundColor: C.gold },
  dot: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: '#3b4a70' },
  pause: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: 'rgba(18,26,43,0.85)',
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pauseBar: { width: 4, height: 14, borderRadius: 1, backgroundColor: C.soft },
  status: { position: 'absolute', left: 0, right: 0, alignItems: 'center', gap: 6 },
  warn: { color: C.danger, fontFamily: F.medium, fontSize: 13 },
  stickBase: {
    position: 'absolute',
    width: STICK * 2,
    height: STICK * 2,
    borderRadius: STICK,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickKnob: { width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.22)' },
  hint: { position: 'absolute', alignSelf: 'center', backgroundColor: 'rgba(18,26,43,0.85)', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 10 },
  hintTxt: { color: C.soft, fontFamily: F.body, fontSize: 13 },
  zone: { position: 'absolute', alignItems: 'center', justifyContent: 'center' },
  lamp: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: C.panel2,
    borderWidth: 3,
    borderColor: C.gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lampOn: { backgroundColor: C.gold },
  lampTxt: { color: C.gold, fontFamily: F.display, fontSize: 14 },
  dark: { backgroundColor: '#000', borderColor: '#3b5bb0' },
  battery: { position: 'absolute', bottom: -6, width: 80, height: 7, borderRadius: 4, backgroundColor: '#0a0f1c', overflow: 'hidden' },
  batteryFill: { height: '100%', backgroundColor: C.gold },
  small: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.shadowDeep, alignItems: 'center', justifyContent: 'center' },
  smallTxt: { color: '#a9c4ff', fontFamily: F.bold, fontSize: 14 },
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(5,7,13,0.8)', alignItems: 'center', justifyContent: 'center', padding: 28 },
  pauseCard: { alignSelf: 'stretch', backgroundColor: C.panel, borderRadius: 24, padding: 22, gap: 12 },
  pauseTitle: { color: C.ink, fontFamily: F.display, fontSize: 30, textAlign: 'center' },
  pauseBody: { color: C.muted, fontFamily: F.body, fontSize: 15, textAlign: 'center', marginBottom: 6 },
});

