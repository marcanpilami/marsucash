import type { Period } from '../../core/calendar.ts';
import type { Day } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { sub, sum } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Category, Valuation } from '../valuation/compute.ts';
import { ASSET_CATEGORIES, CATEGORIES, computeValuation } from '../valuation/compute.ts';

export interface Overview {
  /** The months shown. The valuation has one more, first, used as the starting point. */
  readonly months: readonly Period[];
  readonly valuation: Valuation;
  /** Change of the net total over each month shown. */
  readonly changes: readonly Fraction[];
  /** Change of each category over the last month shown. */
  readonly categoryChanges: Readonly<Record<Category, Fraction>>;
  /** Total of the asset categories, equal to liabilities plus net worth. */
  readonly assets: { readonly total: Fraction; readonly change: Fraction };
}

export function computeOverview(ledger: Ledger, asOf: Day, monthCount: number): Overview {
  const periods = ledger.calendar.lastPeriods(asOf, 'month', monthCount + 1);
  const valuation = computeValuation(ledger, periods);
  const lastChange = (totals: readonly Fraction[]) => sub(totals.at(-1)!, totals.at(-2)!);
  const assets = periods.map((_, i) => sum(ASSET_CATEGORIES.map((c) => valuation.categories[c].totals[i]!)));
  return {
    assets: { total: assets.at(-1)!, change: lastChange(assets) },
    months: periods.slice(1),
    valuation,
    changes: valuation.net.slice(1).map((v, i) => sub(v, valuation.net[i]!)),
    categoryChanges: Object.fromEntries(
      CATEGORIES.map((c) => [c, lastChange(valuation.categories[c].totals)]),
    ) as Record<Category, Fraction>,
  };
}
