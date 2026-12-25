import type { Day, Period } from '../../core/dates.ts';
import { lastPeriods } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { sub } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Valuation } from '../valuation/compute.ts';
import { computeValuation } from '../valuation/compute.ts';

export interface Overview {
  /** The months shown. The valuation has one more, first, used as the starting point. */
  readonly months: readonly Period[];
  readonly valuation: Valuation;
  /** Change of the net total over each month shown. */
  readonly changes: readonly Fraction[];
}

export function computeOverview(ledger: Ledger, asOf: Day, monthCount: number): Overview {
  const periods = lastPeriods(asOf, 'month', monthCount + 1);
  const valuation = computeValuation(ledger, periods);
  return {
    months: periods.slice(1),
    valuation,
    changes: valuation.net.slice(1).map((v, i) => sub(v, valuation.net[i]!)),
  };
}
