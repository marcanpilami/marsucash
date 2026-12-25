import type { Account } from '../gnucash/model.ts';

/** Number of series colors in theme.css. */
export const COLOR_COUNT = 8;

/**
 * Gives a color, from 1 to 8, to each account shown. `preferred` are the main accounts of the whole
 * history: each has its own color, so that it keeps it from one period to another. The other accounts
 * take the colors left free.
 */
export function assignColors(shown: readonly Account[], preferred: readonly Account[]): Map<Account, number> {
  const colors = new Map<Account, number>();
  for (const a of shown) if (preferred.includes(a)) colors.set(a, preferred.indexOf(a) + 1);
  const taken = new Set(colors.values());
  const free = Array.from({ length: COLOR_COUNT }, (_, i) => i + 1).filter((c) => !taken.has(c));
  for (const a of shown) if (!colors.has(a)) colors.set(a, free.shift()!);
  return colors;
}

/** Everything when there is room, or else the largest, leaving one place for all the others. */
export const keepLargest = <T>(sorted: readonly T[]): readonly T[] =>
  sorted.length <= COLOR_COUNT ? sorted : sorted.slice(0, COLOR_COUNT - 1);
