'use no memo';
/* The online round is a mutable object updated from the network every frame. */
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { loadAccount } from '../account';
import { RadioHud } from '../components/RadioHud';
import { GameView } from '../game/GameView';
import type { Input } from '../game/types';
import { mapById } from '../game/map';
import { localBotNames } from '../net/match';
import { NetGame } from '../net/netGame';
import type { EndInfo } from '../net/protocol';
import { session } from '../net/session';
import { createRoundTracker } from '../game/roundTracker';
import { finishRound, getStore, setStore } from '../store';

/** Stick updates go out at most this often; button presses go at once. */
const SEND_EVERY = 50;

export default function OnlineGame() {
  const [net] = useState(() => {
    const { match, profile } = getStore();
    return new NetGame(match?.seats ?? [], profile?.id ?? '', mapById(match?.mapId));
  });
  const [tracker] = useState(createRoundTracker);
  const endInfo = useRef<EndInfo | null>(null);
  const lastSent = useRef<{ at: number; mx: number; my: number; aim?: number }>({ at: 0, mx: 0, my: 0 });

  useEffect(() => {
    const offSnap = session.onSnapshot((snap) => net.apply(snap, performance.now()));
    const offEnd = session.onEnd((e) => {
      endInfo.current = e;
      net.finish(e.winner);
    });
    return () => {
      offSnap();
      offEnd();
    };
  }, [net]);

  const driver = (input: Input, dt: number) => {
    const now = performance.now();
    const last = lastSent.current;
    const pressed = input.toggleLantern || input.dash || input.blackout;
    const moved = Math.abs(input.mx - last.mx) > 0.15 || Math.abs(input.my - last.my) > 0.15;
    const aimed = input.aim !== last.aim;
    if (pressed || moved || aimed || now - last.at > SEND_EVERY) {
      session.sendInput({
        t: 'in',
        mx: Math.round(input.mx * 100) / 100,
        my: Math.round(input.my * 100) / 100,
        ...(input.toggleLantern ? { l: 1 as const } : null),
        ...(input.dash ? { d: 1 as const } : null),
        ...(input.blackout ? { b: 1 as const } : null),
        ...(input.aim !== undefined ? { a: Math.round(input.aim * 100) / 100 } : null),
      });
      lastSent.current = { at: now, mx: input.mx, my: input.my, aim: input.aim };
    }
    net.frame(now, input, dt);
  };

  const onEnd = () => {
    const e = endInfo.current;
    const match = getStore().match;
    if (e) {
      const rows = localBotNames(e.rows).map((r) => ({ ...r, isPlayer: r.id === net.meId }));
      setStore({
        last: {
          winner: e.winner,
          playerSide: match?.playerSide ?? 'kacak',
          playerCaught: net.me.role === 'kucuk',
          rows,
          collected: e.collected,
          goal: e.goal,
          seconds: e.seconds,
        },
      });
      const side = match?.playerSide ?? 'kacak';
      const points = rows.find((r) => r.isPlayer)?.points ?? 0;
      finishRound(tracker.stats(net.state, { side, points, map: net.state.map.id, online: true }));
    }
    // the server has saved the round: refresh lights and stats
    loadAccount();
    setTimeout(() => router.replace('/sonuc'), 1400);
  };

  return (
    <GameView
      game={net.state}
      driver={driver}
      onTick={tracker.tick}
      onEnd={onEnd}
      hud={<RadioHud />}
      onQuit={() => {
        session.leaveRoom();
        router.dismissTo('/');
      }}
    />
  );
}
