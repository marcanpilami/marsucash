/** Expected amounts were worked out by hand from scripts/make-fixture.ts, not copied from the output. */
import { beforeAll, describe, expect, it } from 'vitest';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import { computeOperations, historyByYear, totalsByPeriod, yearByMonth } from '../src/reports/operations/compute.ts';
import { computeOverview } from '../src/reports/overview/compute.ts';
import { computeTreasury } from '../src/reports/treasury/compute.ts';
import { classifyAccounts, computeValuation } from '../src/reports/valuation/compute.ts';
import { account, book, demoLedger, transaction } from './helpers.ts';

const AS_OF = '2026-12-14';
let ledger: Ledger;
beforeAll(async () => { ledger = await demoLedger(); });

const day = (d: string) => [{ key: d, label: d, start: d, end: d, running: false }];
const numbers = (list: readonly { n: bigint; d: bigint }[]) => list.map((f) => toNumber(f));

describe('treasury', () => {
  it.each([
    ['2025-01-31', 4600 + 10000 + 1000 * 1.2],
    ['2025-12-31', 22200 + 10000 + 860 * 1.2],
    ['2026-11-30', 39850 + 10000 + 860 * 1.15],
  ])('on %s is %d', (d, expected) => {
    expect(numbers(computeTreasury(ledger, day(d)).totals)).toEqual([expected]);
  });
  it('only contains bank accounts', () => {
    expect(computeTreasury(ledger, day(AS_OF)).series.map((s) => s.account.name))
      .toEqual(['Compte courant', 'Livret A', 'Compte Londres']);
  });
});

describe('valuation', () => {
  it('adds up every category', () => {
    const v = computeValuation(ledger, day('2026-11-30'));
    expect(numbers(v.categories.investments.totals)).toEqual([10 * 180 + 100 * 0.8 * 1.15 + 495]);
    expect(numbers(v.categories.otherAssets.totals)).toEqual([200000]);
    expect(numbers(v.categories.property.totals)).toEqual([20 * 210]);
    expect(numbers(v.categories.liabilities.totals)).toEqual([-136200]);
    expect(numbers(v.net)).toEqual([121226]);
  });
  it('puts portfolio cash with the shares, and real estate on its own', () => {
    const names = Object.fromEntries([...classifyAccounts(ledger.book.accounts)].map(([c, list]) => [c, list.map((a) => a.name)]));
    expect(names).toEqual({
      bank: ['Compte courant', 'Livret A', 'Compte Londres'],
      investments: ['PEA & titres', 'Espèces PEA', 'Airbus', 'Vodafone'],
      property: ['SCPI Horizon'],
      otherAssets: ['Actifs', 'Appartement'],
      liabilities: ['Dettes', 'Emprunt immobilier'],
    });
  });
  it('changes with the price, from the month it was set', () => {
    const v = computeValuation(ledger, ledger.calendar.lastPeriods('2025-11-30', 'month', 2));
    const airbus = v.categories.investments.series.find((s) => s.account.name === 'Airbus')!;
    expect(numbers(airbus.values)).toEqual([1500, 1800]);
  });
  it('reports holdings without a price instead of hiding them', () => {
    const other = new Ledger(book([account('gift', 'STOCK', 'GIFT')], [transaction('2026-01-01', 'EUR', ['gift', '0/1', '5/1'])]));
    const { investments } = computeValuation(other, day('2026-01-31')).categories;
    expect(investments.missing.map((m) => m.account.name)).toEqual(['gift']);
  });
});

describe('overview', () => {
  it('gives the change over each month', () => {
    const o = computeOverview(ledger, AS_OF, 2);
    expect(o.months.map((m) => m.key)).toEqual(['2026-11', '2026-12']);
    expect(numbers(o.changes)).toEqual([2250, 2700]);
    expect(toNumber(o.categoryChanges.bank)).toBe(2100);
    expect(numbers([o.assets.total, o.assets.change])).toEqual([52939 + 2387 + 4200 + 200000, 2100]);
    // Balance sheet: assets = debts + net worth
    expect(toNumber(o.assets.total)).toBe(135600 + toNumber(o.valuation.net.at(-1)!));
    expect(toNumber(o.categoryChanges.liabilities)).toBe(600);
  });
});

describe('a past accounting period', () => {
  it('gives the balance sheet at its end', () => {
    const o = computeOverview(ledger, '2025-12-31', 12);
    // SCPI at 200 and GBP at 1.20, not the prices set in 2026
    expect(numbers([o.assets.total])).toEqual([33232 + 1896 + 495 + 4000 + 200000]);
    expect(numbers([o.valuation.net.at(-1)!])).toEqual([239623 - 142800]);
    expect(o.months.at(-1)).toMatchObject({ key: '2025-12', running: false });
  });
});

describe('expenses', () => {
  const summary = (start: string, granularity: 'month' | 'year', end?: string) => {
    const p = ledger.calendar.periodOf(start, granularity);
    const e = computeOperations(ledger, 'expense', end ? { ...p, end } : p);
    return [...e.groups.map((g) => [g.account.name, toNumber(g.total)]), ['total', toNumber(e.total)]];
  };
  it('deducts refunds', () => {
    expect(summary('2026-11-01', 'month')).toEqual([['Logement', 400], ['Alimentation', 350], ['total', 750]]);
  });
  it('ignores the year-end closing, and includes expenses paid in GBP', () => {
    expect(summary('2025-01-01', 'year'))
      .toEqual([['Alimentation', 4872], ['Logement', 4800], ['Frais bancaires', 5], ['total', 9677]]);
  });
  it('covers the current year so far', () => {
    expect(summary('2026-01-01', 'year', AS_OF)).toEqual([['Logement', 4700], ['Alimentation', 4350], ['total', 9050]]);
  });
  it('uses the exact amount of a EUR transaction for a foreign expense account', () => {
    const other = new Ledger(book(
      [account('bank', 'BANK'), account('exp', 'EXPENSE', 'GBP')],
      [transaction('2026-01-01', 'EUR', ['exp', '1234/100', '10/1'], ['bank', '-1234/100'])],
    ));
    expect(toNumber(computeOperations(other, 'expense', other.calendar.periodOf('2026-01-01', 'month')).total)).toBe(12.34);
  });
});

describe('income', () => {
  const groups = (l: Ledger, start: string, granularity: 'month' | 'year') =>
    computeOperations(l, 'income', l.calendar.periodOf(start, granularity)).groups.map((g) => [g.account.name, toNumber(g.total)]);
  it('is positive, and ignores the year-end closing', () => {
    expect(groups(ledger, '2026-11-01', 'month')).toEqual([['Salaire', 3000]]);
    expect(groups(ledger, '2025-01-01', 'year')).toEqual([['Salaire', 36000]]);
  });
  it('deducts what was paid back', () => {
    const other = new Ledger(book(
      [account('bank', 'BANK'), account('all', 'INCOME'), account('pay', 'INCOME', 'EUR', 'all'), account('interest', 'INCOME', 'EUR', 'all')],
      [transaction('2026-01-05', 'EUR', ['pay', '-1000'], ['interest', '-20'], ['bank', '1020']), transaction('2026-01-20', 'EUR', ['pay', '100'], ['bank', '-100'])],
    ));
    expect(groups(other, '2026-01-01', 'month')).toEqual([['pay', 900], ['interest', 20]]);
  });
});

describe('operations by month', () => {
  const amounts = (kind: 'income' | 'expense', asOf: string) => {
    const { groups } = computeOperations(ledger, kind, ledger.calendar.current(asOf, 'year'));
    const months = yearByMonth(ledger, asOf).parts.periods;
    return { keys: months.map((m) => m.key), totals: Object.fromEntries(groups.map((g) => [g.account.name, numbers(totalsByPeriod([g], months))])) };
  };
  it('divides the year so far', () => {
    const { keys, totals } = amounts('expense', AS_OF);
    expect([keys.length, keys[0], keys.at(-1)]).toEqual([12, '2026-01', '2026-12']);
    expect(totals).toEqual({
      Logement: [...Array(11).fill(400), 300],
      Alimentation: [...Array(10).fill(400), 350, 0],
    });
    expect(amounts('income', '2026-03-31').totals).toEqual({ Salaire: [3000, 3000, 3000] });
  });
  it('follows accounting periods, not calendar years', () => {
    const shifted = new Ledger({ ...ledger.book, transactions: ledger.book.transactions.map((t) => ({ ...t, closing: false })),
      budgets: [{ id: 'b', name: 'b', start: '2026-07-01', end: '2027-06-30', starts: [], amounts: [] }] });
    expect(yearByMonth(shifted, AS_OF).parts.periods.map((m) => m.key)).toEqual(['2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12']);
  });
});

describe('operations of the whole history', () => {
  it('are divided by accounting period', () => {
    const { period, parts } = historyByYear(ledger, AS_OF);
    expect([period.start, period.end, parts.first]).toEqual(['2025-01-01', AS_OF, '2025-12-31']);
    const { groups, total } = computeOperations(ledger, 'expense', period);
    expect(Object.fromEntries(groups.map((g) => [g.account.name, numbers(totalsByPeriod([g], parts.periods))]))).toEqual({
      Logement: [4800, 4700], Alimentation: [4872, 4350], 'Frais bancaires': [5, 0],
    });
    expect(toNumber(total)).toBe(9677 + 9050);
  });
  it('stop at the report date', () => {
    const { period, parts } = historyByYear(ledger, '2025-12-31');
    expect(parts.periods.map((p) => p.label)).toEqual(['2025']);
    expect(toNumber(computeOperations(ledger, 'income', period).total)).toBe(36000);
  });
});
