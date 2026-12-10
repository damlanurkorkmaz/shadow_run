import type { Match } from '../store';
import { mapById } from '../game/map';
import { t } from '../i18n';
import { isGameMode } from '../game/types';
import type { DrawInfo } from './protocol';

/** Turns the server's draw into the match the draw screen and the game screen use. */
export const matchFromDraw = (d: DrawInfo, meId: string): Match => {
  const seats = localBotNames(d.seats).map((s) => ({ ...s, isPlayer: s.id === meId }));
  const me = seats.find((s) => s.isPlayer);
  const golge = seats.find((s) => s.id === d.golgeId) ?? seats[0];
  return { seats, playerSide: me?.side ?? 'kacak', golgeName: golge.name, mapId: mapById(d.map).id, mode: isGameMode(d.mode) ? d.mode : 'klasik' };
};

/**
 * The server names its bots bot0, bot1, ...; each phone shows them with names in its own
 * language, skipping any name a real player in the room already has.
 */
export const localBotNames = <T extends { id: string; name: string }>(list: T[]): T[] => {
  const people = new Set(list.filter((x) => !/^bot\d+$/.test(x.id)).map((x) => x.name));
  const pool = t.botNames.filter((n) => !people.has(n));
  return list.map((x) => {
    const m = /^bot(\d+)$/.exec(x.id);
    const name = m ? pool[Number(m[1])] : undefined;
    return name ? { ...x, name } : x;
  });
};
