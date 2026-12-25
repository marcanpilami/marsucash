import type { Granularity, Period } from '../core/calendar.ts';
import type { Day } from '../core/dates.ts';
import type { Ledger } from '../core/ledger.ts';

export const RANGES = ['year', 'threeYears', 'accountingYears'] as const;
export type Range = (typeof RANGES)[number];

export const granularityOf = (range: Range): Granularity => (range === 'accountingYears' ? 'year' : 'month');

/**
 * Adds the period before the first one, used as the starting point of its change. There is none when
 * the accounts start with these periods: opening balances are not a change.
 */
export function withBaseline(ledger: Ledger, periods: readonly Period[], range: Range): { periods: Period[]; baseline: boolean } {
  const previous = ledger.calendar.previous(periods[0]!, granularityOf(range));
  const baseline = ledger.firstDay !== undefined && previous.end >= ledger.firstDay;
  return { periods: baseline ? [previous, ...periods] : [...periods], baseline };
}

/** The periods to show, without those before the first transaction. */
export function periodsIn(ledger: Ledger, range: Range, asOf: Day): Period[] {
  if (range === 'accountingYears') return ledger.calendar.allPeriods(asOf, 'year');
  const periods = ledger.calendar.lastPeriods(asOf, 'month', range === 'year' ? 12 : 36);
  const used = periods.filter((p) => ledger.firstDay && p.end >= ledger.firstDay);
  return used.length > 0 ? used : periods.slice(-1);
}
