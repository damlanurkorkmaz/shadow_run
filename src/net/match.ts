import type { Match } from '../store';
import { mapById } from '../game/map';
import type { DrawInfo } from './protocol';

/** Turns the server's draw into the match the draw screen and the game screen use. */
export const matchFromDraw = (d: DrawInfo, meId: string): Match => {
  const seats = d.seats.map((s) => ({ ...s, isPlayer: s.id === meId }));
  const me = seats.find((s) => s.isPlayer);
  const golge = seats.find((s) => s.id === d.golgeId) ?? seats[0];
  return { seats, playerSide: me?.side ?? 'kacak', golgeName: golge.name, mapId: mapById(d.map).id };
};
