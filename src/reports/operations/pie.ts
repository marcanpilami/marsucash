import type { Fraction } from '../../core/fraction.ts';
import { sum } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account } from '../../gnucash/model.ts';
import { COLOR_COUNT, assignColors, keepLargest } from '../colors.ts';
import type { Kind, OperationGroup } from './compute.ts';
import { computeOperations } from './compute.ts';

/** The largest first-level accounts over the whole history, in the order of the book. Only used for colors. */
export function mainGroups(ledger: Ledger, kind: Kind): Account[] {
  if (!ledger.firstDay || !ledger.lastDay) return [];
  const all = { key: '', label: '', start: ledger.firstDay, end: ledger.lastDay, running: false };
  const largest = new Set(computeOperations(ledger, kind, all).groups.slice(0, COLOR_COUNT).map((g) => g.account));
  return ledger.book.accounts.filter((a) => largest.has(a));
}

export interface Slice {
  /** Null for all the smallest accounts of the period. */
  readonly account: Account | null;
  readonly total: Fraction;
}

export interface Pie {
  readonly slices: readonly Slice[];
  /** Accounts with their own slice. */
  readonly colors: ReadonlyMap<Account, number>;
  /** Groups whose total is negative, such as refunds above the expenses: a slice cannot be negative. */
  readonly excluded: readonly OperationGroup[];
}

/** `groups` must be sorted, largest first. Slices follow the order of the colors. */
export function toPie(groups: readonly OperationGroup[], preferred: readonly Account[]): Pie {
  const drawn = groups.filter((g) => g.total.n > 0n);
  const kept = keepLargest(drawn);
  const colors = assignColors(kept.map((g) => g.account), preferred);
  const slices: Slice[] = [...kept].sort((a, b) => colors.get(a.account)! - colors.get(b.account)!);
  const others = drawn.slice(kept.length);
  if (others.length > 0) slices.push({ account: null, total: sum(others.map((g) => g.total)) });
  return { slices, colors, excluded: groups.filter((g) => g.total.n < 0n) };
}
