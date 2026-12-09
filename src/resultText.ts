import type { ResultRow } from './game/engine';
import { t } from './i18n';

/** Which side a score row belongs to; rows from an older server only carry the Turkish summary. */
export const rowKind = (r: ResultRow): 'golge' | 'kucuk' | 'kacak' =>
  r.kind ?? (r.role.startsWith('Gölge') ? 'golge' : r.role.startsWith('Avlandı') ? 'kucuk' : 'kacak');

export const rowLabel = (r: ResultRow) => {
  if (r.count === undefined) return r.role;
  const kind = rowKind(r);
  return kind === 'golge' ? t.rowGolge(r.count) : kind === 'kucuk' ? t.rowCaught(r.count) : t.rowKacak(r.count);
};
