import type { Period } from '../../core/calendar.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, compare, neg } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account } from '../../gnucash/model.ts';
import { COLOR_COUNT, assignColors, keepLargest } from '../colors.ts';
import type { AccountSeries, BalanceTable } from '../balances.ts';
import { balanceTable } from '../balances.ts';

/** Money available: accounts of type "Bank" only. */
export function computeTreasury(ledger: Ledger, periods: readonly Period[]): BalanceTable {
  return balanceTable(ledger, ledger.accountsOfType('BANK'), periods);
}

/** Largest balance reached, whatever its sign. */
const peak = (s: AccountSeries) =>
  s.values.reduce((max, v) => { const abs = v.n < 0n ? neg(v) : v; return compare(abs, max) > 0 ? abs : max; }, ZERO);

const byPeak = (series: readonly AccountSeries[]) =>
  series.map((s) => ({ s, peak: peak(s) })).sort((a, b) => compare(b.peak, a.peak)).map((x) => x.s);

/** The largest accounts over the whole history, in the order of the book. Only used for colors. */
export function mainAccounts(ledger: Ledger): Account[] {
  if (!ledger.lastDay) return [];
  const { series } = computeTreasury(ledger, ledger.calendar.allPeriods(ledger.lastDay, 'month'));
  const largest = new Set(byPeak(series).slice(0, COLOR_COUNT));
  return series.filter((s) => largest.has(s)).map((s) => s.account);
}

export interface TreasuryBreakdown {
  /** The largest accounts over the periods of the table, in the order of the book. */
  readonly main: readonly AccountSeries[];
  /** Sum of the other accounts for each period, or undefined if there are none. */
  readonly others: readonly Fraction[] | undefined;
  /** For the accounts in `main`. */
  readonly colors: ReadonlyMap<Account, number>;
}

export function breakDown(table: BalanceTable, preferred: readonly Account[]): TreasuryBreakdown {
  const kept = new Set(keepLargest(byPeak(table.series)));
  const main = table.series.filter((s) => kept.has(s));
  const rest = table.series.filter((s) => !kept.has(s));
  return {
    main,
    others: rest.length > 0
      ? table.periods.map((_, i) => rest.reduce((total, s) => add(total, s.values[i]!), ZERO))
      : undefined,
    colors: assignColors(main.map((s) => s.account), preferred),
  };
}
