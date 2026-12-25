import { expect, it } from 'vitest';
import { fraction, toNumber } from '../src/core/fraction.ts';
import { CATEGORIES, computeValuation } from '../src/reports/valuation/compute.ts';
import { changesOf } from '../src/reports/changes.ts';
import { periodsIn, withBaseline } from '../src/reports/periods.ts';
import { demoLedger } from './helpers.ts';

const f = (...values: number[]) => values.map((v) => fraction(BigInt(v)));

it('separates what goes up from what goes down', () => {
  const [first, second] = changesOf([f(100, 150), f(-80, -70), f(50, 20)], 2);
  expect(first).toBeUndefined();
  expect(second!.each.map((c) => toNumber(c))).toEqual([50, 10, -30]);
  expect([second!.up, second!.down, second!.net].map((c) => toNumber(c))).toEqual([60, -30, 30]);
});

it('starts from the period before those shown, but never counts opening balances', async () => {
  const ledger = await demoLedger();
  const range = (r: 'year' | 'threeYears' | 'accountingYears') => withBaseline(ledger, periodsIn(ledger, r, '2026-12-14'), r);
  expect([range('year').baseline, range('year').periods[0]!.key]).toEqual([true, '2025-12']);
  expect(range('threeYears').baseline).toBe(false);
  expect(range('accountingYears').baseline).toBe(false);
});

it('gives the changes of the valuation', async () => {
  const ledger = await demoLedger();
  // June 2026: salary and expenses +1600, GBP from 1.20 to 1.15 on 860 GBP (-43) and on 80 GBP of shares (-4), loan +600
  const periods = ledger.calendar.lastPeriods('2026-06-30', 'month', 2);
  const { categories } = computeValuation(ledger, periods);
  const june = changesOf(CATEGORIES.map((c) => categories[c].totals), 2)[1]!;
  expect([june.up, june.down, june.net].map((c) => toNumber(c))).toEqual([1557 + 600, -4, 2153]);
});
