import { router } from 'expo-router';
import { useState } from 'react';
import { createGame, playerOf, results } from '../game/engine';
import { mapById } from '../game/map';
import { GameView } from '../game/GameView';
import type { GameState } from '../game/types';
import { syncOfflineRound } from '../account';
import { createRoundTracker } from '../game/roundTracker';
import { drawMatch, finishRound, getStore, setStore } from '../store';

export default function Game() {
  const [game] = useState(() => {
    const m = getStore().match ?? drawMatch();
    const { difficulty } = getStore();
    return createGame(m.seats, { map: mapById(m.mapId), mode: m.mode ?? 'klasik', difficulty });
  });
  const [tracker] = useState(createRoundTracker);

  const onEnd = (s: GameState) => {
    const store = getStore();
    const rows = results(s);
    const mine = rows.find((r) => r.isPlayer)?.points ?? 0;
    setStore({
      lights: store.lights + mine,
      rounds: store.rounds + 1,
      last: {
        winner: s.winner ?? 'golge',
        playerSide: store.match?.playerSide ?? 'kacak',
        playerCaught: playerOf(s).role === 'kucuk',
        rows,
        collected: s.collected,
        goal: s.goal,
        seconds: Math.round(s.t),
      },
    });
    const side = store.match?.playerSide ?? 'kacak';
    finishRound(tracker.stats(s, { side, points: mine, map: s.map.id, online: false, difficulty: store.difficulty }));
    syncOfflineRound(mine);
    setTimeout(() => router.replace('/sonuc'), 1400);
  };

  return <GameView game={game} onTick={tracker.tick} onEnd={onEnd} />;
}
