'use no memo';
/* The round lives in a mutable ref that changes every frame, and the screen re-renders once per frame.
 * The React Compiler would cache renders keyed on that unchanged ref, so it is switched off here. */
/* eslint-disable react-hooks/refs */
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { AppState, type GestureResponderEvent, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Btn, Chip } from '../components/ui';
import { HINT_RANGE } from '../net/protocol';
import { duckMusic, holdMusic, play, setMusic } from '../sound';
import { setStore, useStore } from '../store';
import { C, F } from '../theme';
import { isBlackout, nearestGolge, playerOf, step, timeLeft } from './engine';
import { GameCanvas, type Ping } from './GameCanvas';
import { dist } from './geom';
import { EMPTY_INPUT, type GameState, type Input } from './types';
import { t } from '../i18n';

const STICK = 56;
/** How long the lantern button must be held before the light stays put. */
const HOLD_MS = 220;

type Stick = { id: string; ox: number; oy: number; x: number; y: number };
type Zone = { name: 'primary' | 'secondary'; cx: number; cy: number; r: number };

const fmt = (sec: number) => {
  const s = Math.ceil(sec);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

type Props = {
  game: GameState;
  /** Runs after every simulated step (the tutorial checks its goals here). */
  onTick?: (s: GameState, dt: number) => void;
  /** Called once when the round ends. */
  onEnd?: (s: GameState) => void;
  /** A card shown under the status chips, e.g. tutorial instructions. */
  banner?: ReactNode;
  /** Draws attention to a button. */
  pulse?: 'primary';
  /** Hide the timer and progress bar (tutorial). */
  bare?: boolean;
  /**
   * Online: runs instead of the local simulation every frame. The round keeps going
   * while the pause menu is open, since other people are still playing.
   */
  driver?: (input: Input, dt: number) => void;
  /** Replaces the default "leave the round" action of the pause menu. */
  onQuit?: () => void;
  /** Extra controls at the right of the top bar, before the pause button (online: team radio). */
  hud?: ReactNode;
  /** Online: rings on the map where teammates sent a quick message. */
  pings?: Ping[];
};

/** Heartbeat range: the same distance within which the server shares the hidden shadow's position online. */
const HEART_RANGE = HINT_RANGE;

export const GameView = ({ game: s, onTick, onEnd, banner, pulse, bare, driver, onQuit, hud, pings }: Props) => {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const soundOn = useStore().sound;
  const onTickRef = useRef(onTick);
  const onEndRef = useRef(onEnd);
  const driverRef = useRef(driver);
  onTickRef.current = onTick;
  onEndRef.current = onEnd;
  driverRef.current = driver;
  const [, setFrame] = useState(0);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const stick = useRef<Stick | null>(null);
  /**
   * Lantern button held down: after HOLD_MS the light stays pointed where it was, so the runner
   * can back away from the Shadow while keeping it in the light. A short tap still switches the
   * lantern on or off.
   */
  const hold = useRef<{ id: string; at: number; turnedOn: boolean; aim?: number } | null>(null);
  const pending = useRef<Input>({ ...EMPTY_INPUT });
  const beat = useRef(0);
  const ended = useRef(false);
  const lastPrint = useRef(0);

  const player = playerOf(s);
  const isGolge = player.role === 'golge';
  const isKucuk = player.role === 'kucuk';

  // touch zones for the round buttons, in screen coordinates
  const bottom = height - insets.bottom - 28;
  const right = width - insets.right - 28;
  const zones: Zone[] = [
    { name: 'primary', cx: right - 48, cy: bottom - 48, r: 56 },
    { name: 'secondary', cx: right - 96 - 22 - 34, cy: bottom - 34, r: 42 },
  ];

  /** Haptics, heartbeat and the end of the round. */
  const react = (dt: number) => {
    const me = playerOf(s);
    const g = nearestGolge(s, me);
    for (const e of s.events) {
      if (e.type === 'orb') {
        if (e.actorId === me.id) Haptics.selectionAsync().catch(() => {});
        play('isik', e.actorId === me.id ? 0.9 : 0.35);
      }
      if (e.type === 'caught') {
        Haptics.notificationAsync(
          e.actorId === me.id ? Haptics.NotificationFeedbackType.Error : Haptics.NotificationFeedbackType.Warning,
        ).catch(() => {});
        // a short scare for every catch; full volume when it is you
        play('dehset', e.actorId === me.id ? 1 : 0.6);
      }
      if (e.type === 'freed' && e.actorId === me.id) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        play('fener_ac');
      }
      if (e.type === 'blackout') {
        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
        play('karartma');
      }
      if (e.type === 'dash') {
        const a = s.actors.find((x) => x.id === e.actorId);
        const d = a ? dist(me.x, me.y, a.x, a.y) : 0;
        if (a && (a.id === me.id || d < 300)) play('atil', a.id === me.id ? 0.8 : 1 - d / 300);
      }
    }
    // the shadow's steps: heard by runners when it is near
    const newest = s.footprints.length ? s.footprints[s.footprints.length - 1] : null;
    if (newest && newest.born > lastPrint.current) {
      lastPrint.current = newest.born;
      const d = dist(me.x, me.y, newest.x, newest.y);
      if (me.role !== 'golge' && d < 320) play('adim', 0.25 + 0.75 * (1 - d / 320));
    }
    // heartbeat: starts slow as the shadow comes within range and races when it is close
    const near = g && me.role === 'kacak' ? Math.max(0, 1 - dist(me.x, me.y, g.x, g.y) / HEART_RANGE) : 0;
    duckMusic(near);
    if (near > 0) {
      beat.current -= dt;
      if (beat.current <= 0) {
        beat.current = 0.33 + (1 - near) * 0.85;
        Haptics.impactAsync(near > 0.5 ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
        play('kalp', 0.45 + 0.55 * near);
      }
    } else {
      beat.current = 0;
    }
    if (s.phase === 'end' && !ended.current) {
      ended.current = true;
      setMusic(null);
      const won = (s.winner === 'kacak') === (me.role !== 'golge');
      play(won ? 'kazandi' : 'kaybetti');
      onEndRef.current?.(s);
    }
  };

  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      const drive = driverRef.current;
      if ((!pausedRef.current || drive) && dt > 0) {
        const st = pausedRef.current ? null : stick.current;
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
        const h = hold.current;
        const me = playerOf(s);
        if (h && me.role === 'kacak' && me.lanternOn && now - h.at >= HOLD_MS) {
          if (h.aim === undefined) {
            h.aim = me.dir;
            Haptics.selectionAsync().catch(() => {});
          }
          input.aim = h.aim;
        }
        pending.current = { ...EMPTY_INPUT };
        if (drive) drive(input, dt);
        else step(s, input, dt);
        onTickRef.current?.(s, dt);
        react(dt);
      }
      setFrame((f) => (f + 1) % 1000000);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    setMusic('oyun');
    return () => {
      cancelAnimationFrame(raf);
      holdMusic('mola', false);
      setMusic('menu');
    };
    // the loop reads everything through refs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hitZone = (x: number, y: number) => zones.find((z) => Math.hypot(x - z.cx, y - z.cy) < z.r);

  const press = (zone: Zone['name'], id: string) => {
    const me = playerOf(s);
    if (me.role === 'kacak' && zone === 'primary') {
      // switching on happens at once; switching off waits for the release, a long press locks the light instead
      if (!me.lanternOn) {
        pending.current.toggleLantern = true;
        play('fener_ac', 0.8);
      }
      hold.current = { id, at: performance.now(), turnedOn: !me.lanternOn };
    }
    // a runner turned Shadow has no Blackout: its big button lunges instead
    if (me.role === 'golge' && me.infected && zone === 'primary') pending.current.dash = true;
    else if (me.role === 'golge' && zone === 'primary') pending.current.blackout = true;
    if (me.role === 'golge' && zone === 'secondary') pending.current.dash = true;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };

  const onStart = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      const zone = hitZone(t.pageX, t.pageY);
      if (zone) {
        press(zone.name, String(t.identifier));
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
  const onTouchUp = (e: GestureResponderEvent) => {
    for (const t of e.nativeEvent.changedTouches) {
      const id = String(t.identifier);
      const h = hold.current;
      if (h && h.id === id) {
        const me = playerOf(s);
        if (h.aim === undefined && !h.turnedOn && me.lanternOn) {
          pending.current.toggleLantern = true;
          play('fener_kapa', 0.8);
        }
        hold.current = null;
      }
      if (stick.current?.id === id) stick.current = null;
    }
  };

  const setPause = (p: boolean) => {
    pausedRef.current = p;
    stick.current = null;
    hold.current = null;
    setPaused(p);
    holdMusic('mola', p);
  };

  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active' && s.phase === 'play') setPause(true);
    });
    return () => sub.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const g = nearestGolge(s, player);
  const near = g && player.role === 'kacak' ? dist(player.x, player.y, g.x, g.y) : Infinity;
  const blackout = isBlackout(s);
  const runners = s.actors.filter((a) => a.role !== 'golge' || a.infected);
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
      <GameCanvas state={s} viewer={player} width={width} height={height} pings={pings} />

      <View style={StyleSheet.absoluteFill} onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onTouchUp} onTouchCancel={onTouchUp} />

      {/* joystick */}
      {st && (
        <View pointerEvents="none" style={[styles.stickBase, { left: st.ox - STICK, top: st.oy - STICK }]}>
          <View style={[styles.stickKnob, { transform: [{ translateX: knobX }, { translateY: knobY }] }]} />
        </View>
      )}
      {!st && s.t < 6 && !banner && (
        <View pointerEvents="none" style={[styles.hint, { bottom: insets.bottom + 60 }]}>
          <Text style={styles.hintTxt}>{t.dragHint}</Text>
        </View>
      )}

      {/* top bar */}
      <View style={[styles.top, { top: insets.top + 8, left: insets.left + 14, right: insets.right + 14 }]} pointerEvents="box-none">
        {!bare && (
          <Chip>
            <Text style={styles.timer}>{fmt(timeLeft(s))}</Text>
          </Chip>
        )}
        <View style={[styles.progress, bare && { opacity: 0 }]}>
          {isGolge ? (
            <>
              <Text style={styles.progLbl}>{t.caughtLabel}</Text>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                {runners.map((r) => (
                  <View key={r.id} style={[styles.dot, r.role !== 'kacak' && { backgroundColor: C.shadow, borderColor: C.shadow }]} />
                ))}
              </View>
            </>
          ) : (
            <>
              <Text style={styles.progLbl}>{t.lightProgress(s.collected, s.goal)}</Text>
              <View style={styles.bar}>
                <View style={[styles.barFill, { width: `${(s.collected / s.goal) * 100}%` }]} />
              </View>
            </>
          )}
        </View>
        {hud}
        <Pressable accessibilityRole="button" accessibilityLabel={t.pause} onPress={() => setPause(true)} style={styles.pause}>
          <View style={styles.pauseBar} />
          <View style={styles.pauseBar} />
        </Pressable>
      </View>

      <View pointerEvents="none" style={[styles.status, { top: insets.top + 60 }]}>
        {blackout && (
          <Chip tone="danger">
            <Text style={styles.warn}>{t.blackoutWarn}</Text>
          </Chip>
        )}
        {!blackout && near < 170 && (
          <Chip tone="danger">
            <Text style={styles.warn}>{t.shadowNear}</Text>
          </Chip>
        )}
        {isGolge && !blackout && (
          <Chip>
            <Text style={[styles.warn, { color: '#a9c4ff' }]}>{player.revealed ? t.lanternSeesYou : t.invisible}</Text>
          </Chip>
        )}
        {isKucuk && (
          <Chip>
            <Text style={[styles.warn, { color: '#a9c4ff' }]}>{t.youWereCaught}</Text>
          </Chip>
        )}
        {player.infected && (
          <Chip>
            <Text style={[styles.warn, { color: '#a9c4ff' }]}>{t.youTurned}</Text>
          </Chip>
        )}
        {player.role === 'kacak' && player.freedAt !== undefined && s.t - player.freedAt < 3 && (
          <Chip>
            <Text style={[styles.warn, { color: C.gold }]}>{t.youFreed}</Text>
          </Chip>
        )}
      </View>

      {/* instructions sit in the top-left corner so the middle of the screen stays clear */}
      {banner && (
        <View pointerEvents="none" style={[styles.banner, { top: insets.top + 56, left: insets.left + 14 }]}>
          {banner}
        </View>
      )}

      {/* round buttons, drawn only: touches are read by the layer above */}
      {player.role === 'kacak' && (
        <View pointerEvents="none" style={[styles.zone, zoneBox(zones[0])]}>
          {pulse === 'primary' && <View style={[styles.pulse, { transform: [{ scale: 1 + 0.12 * Math.abs(Math.sin(s.t * 4)) }] }]} />}
          <View style={[styles.lamp, player.lanternOn && styles.lampOn, blackout && { opacity: 0.4 }]}>
            <Text style={[styles.lampTxt, player.lanternOn && { color: C.goldInk }]}>
              {hold.current?.aim !== undefined ? t.lanternLocked : player.lanternOn ? t.lanternOff : t.lantern}
            </Text>
          </View>
          <View style={styles.battery}>
            <View style={[styles.batteryFill, { width: `${player.battery}%` }, player.battery < 25 && { backgroundColor: C.danger }]} />
          </View>
        </View>
      )}
      {isGolge && player.infected && (
        <View pointerEvents="none" style={[styles.zone, zoneBox(zones[0])]}>
          <View style={[styles.lamp, styles.dark, !dashReady && { opacity: 0.4 }]}>
            <Text style={[styles.lampTxt, { fontSize: 15 }]}>{t.dash}</Text>
          </View>
        </View>
      )}
      {isGolge && !player.infected && (
        <>
          <View pointerEvents="none" style={[styles.zone, zoneBox(zones[0])]}>
            <View style={[styles.lamp, styles.dark, s.blackoutUsed && { opacity: 0.35 }]}>
              <Text style={[styles.lampTxt, { fontSize: 13 }]}>{s.blackoutUsed ? t.used : t.blackout}</Text>
            </View>
          </View>
          <View pointerEvents="none" style={[styles.zone, zoneBox(zones[1])]}>
            <View style={[styles.small, !dashReady && { opacity: 0.4 }]}>
              <Text style={styles.smallTxt}>{t.dash}</Text>
            </View>
          </View>
        </>
      )}

      {paused && (
        <View style={styles.overlay}>
          <View style={styles.pauseCard}>
            <View style={styles.pauseInfo}>
              <Text style={styles.pauseTitle}>{t.pauseTitle}</Text>
              <Text style={styles.pauseBody}>{driver ? t.pauseOnline : t.pauseOffline}</Text>
              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: soundOn }}
                onPress={() => setStore({ sound: !soundOn })}
                style={styles.soundRow}
              >
                <Ionicons name={soundOn ? 'volume-high' : 'volume-mute'} size={22} color={soundOn ? C.gold : C.muted} />
                <Text style={styles.soundTxt}>{soundOn ? t.soundOn : t.soundOff}</Text>
              </Pressable>
            </View>
            <View style={styles.pauseActions}>
              <Btn kind="gold" icon="play" label={t.continue} onPress={() => setPause(false)} />
              <Btn
                icon="exit-outline"
                label={onQuit ? t.leaveRoom : t.quitRound}
                onPress={() => (onQuit ? onQuit() : router.dismissTo('/'))}
              />
            </View>
          </View>
        </View>
      )}
    </View>
  );
};

const zoneBox = (z: Zone) => ({ left: z.cx - z.r, top: z.cy - z.r, width: z.r * 2, height: z.r * 2 });

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#020308' },
  top: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 8 },
  timer: { color: C.ink, fontFamily: F.display, fontSize: 16 },
  progress: {
    flex: 1,
    maxWidth: 360,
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
  banner: { position: 'absolute', width: 290 },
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
  hint: {
    position: 'absolute',
    alignSelf: 'center',
    backgroundColor: 'rgba(18,26,43,0.85)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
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
  pulse: { position: 'absolute', width: 112, height: 112, borderRadius: 56, borderWidth: 3, borderColor: 'rgba(255,207,107,0.6)' },
  lampTxt: { color: C.gold, fontFamily: F.display, fontSize: 14 },
  dark: { backgroundColor: '#000', borderColor: '#3b5bb0' },
  battery: { position: 'absolute', bottom: -6, width: 80, height: 7, borderRadius: 4, backgroundColor: '#0a0f1c', overflow: 'hidden' },
  batteryFill: { height: '100%', backgroundColor: C.gold },
  small: { width: 68, height: 68, borderRadius: 34, backgroundColor: C.shadowDeep, alignItems: 'center', justifyContent: 'center' },
  smallTxt: { color: '#a9c4ff', fontFamily: F.bold, fontSize: 14 },
  overlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: 'rgba(5,7,13,0.8)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  pauseCard: {
    width: '100%',
    maxWidth: 580,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    backgroundColor: C.panel,
    borderRadius: 24,
    padding: 24,
  },
  pauseInfo: { flex: 1, gap: 6 },
  pauseTitle: { color: C.gold, fontFamily: F.logo, fontSize: 40 },
  pauseBody: { color: C.soft, fontFamily: F.body, fontSize: 15 },
  soundRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start', marginTop: 6 },
  soundTxt: { color: C.soft, fontFamily: F.medium, fontSize: 14 },
  pauseActions: { width: 230, gap: 12 },
});
