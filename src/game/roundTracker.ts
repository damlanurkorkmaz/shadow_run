import type { RoundStats } from '../progress';
import { isBlackout } from './engine';
import { inCone } from './geom';
import type { MapId } from './map';
import type { GameState, Side } from './types';

/** Watches a round from the player's seat and sums up what quests and badges need. */
export const createRoundTracker = () => {
  let lightTime = 0;
  return {
    /** Call every frame: counts the seconds the Shadow stands in the player's light. */
    tick(s: GameState, dt: number) {
      const me = s.actors.find((a) => a.isPlayer);
      if (!me || me.role !== 'kacak' || !me.lanternOn || isBlackout(s)) return;
      if (s.actors.some((a) => a.role === 'golge' && inCone(me, a.x, a.y))) lightTime += dt;
    },
    stats(s: GameState, o: { side: Side; points: number; map: MapId; online: boolean }): RoundStats {
      const me = s.actors.find((a) => a.isPlayer);
      const runners = s.actors.filter((a) => a.role !== 'golge');
      return {
        role: o.side,
        won: s.winner === o.side,
        caught: me?.role === 'kucuk',
        orbs: me?.orbs ?? 0,
        catches: o.side === 'golge' ? (me?.caught ?? 0) : 0,
        points: o.points,
        lightTime: Math.round(lightTime * 10) / 10,
        map: o.map,
        online: o.online,
        timeLeft: Math.max(0, s.duration - s.t),
        allCaught: runners.length > 0 && runners.every((a) => a.role === 'kucuk'),
        blackout: s.blackoutUsed,
      };
    },
  };
};
