/** Expected amounts were worked out by hand from scripts/make-fixture.ts, not copied from the output. */
import { gunzipSync, gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import type { Fraction } from '../src/core/fraction.ts';
import { toNumber, parseFraction } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import type { Account, Budget, Transaction } from '../src/gnucash/model.ts';
import { readGnucash } from '../src/gnucash/read.ts';
import type { BudgetLine, LineFigures } from '../src/reports/budget/compute.ts';
import { SECTIONS, budgetOn, computeBudget, figures, findOverruns, progress, startedPeriods } from '../src/reports/budget/compute.ts';
import { account, book, demoBytes, demoLedger, price, transaction } from './helpers.ts';

const AS_OF = '2026-12-14';
const NOVEMBER = 10;

const budget = (amounts: Record<string, (number | null)[]>, id = 'b', year = 2026): Budget => ({
  id, name: id, start: `${year}-01-01`, end: `${year}-03-31`, starts: [`${year}-01-01`, `${year}-02-01`, `${year}-03-01`],
  amounts: Object.entries(amounts).map(([accountId, values]) => ({
    accountId, values: values.map((v) => (v === null ? null : parseFraction(String(v)))),
  })),
});
const report = (accounts: Account[], transactions: Transaction[], b: Budget, asOf = '2026-03-31', prices = [] as ReturnType<typeof price>[]) =>
  computeBudget(new Ledger({ ...book(accounts, transactions, prices), budgets: [b] }), b, asOf);
const table = (lines: readonly BudgetLine[]) => Object.fromEntries(lines.map((l) =>
  [l.account.name + (l.remainder ? ' (rest)' : '') + (l.unplanned ? ' (unplanned)' : ''), [l.planned.map((f) => toNumber(f)), l.actual.map((f) => toNumber(f))]]));

const taxes = [
  account('root', 'ROOT'), account('bank', 'BANK', 'EUR', 'root'), account('expenses', 'EXPENSE', 'EUR', 'root'),
  account('taxes', 'EXPENSE', 'EUR', 'expenses'), account('income tax', 'EXPENSE', 'EUR', 'taxes'),
  account('land tax', 'EXPENSE', 'EUR', 'taxes'), account('fines', 'EXPENSE', 'EUR', 'taxes'),
  account('building', 'EXPENSE', 'EUR', 'expenses'), account('works', 'EXPENSE', 'EUR', 'building'),
  account('charges', 'EXPENSE', 'EUR', 'building'), account('gifts', 'EXPENSE', 'EUR', 'expenses'),
  account('birthdays', 'EXPENSE', 'EUR', 'gifts'),
];
const spend = (date: string, to: string, amount: number) => transaction(date, 'EUR', [to, String(amount)], ['bank', String(-amount)]);

describe('reading budgets', () => {
  it('gives an amount per account and period', async () => {
    const { budgets, accounts } = await readGnucash(await demoBytes());
    const values = (name: string) => budgets[0]!.amounts
      .find((a) => a.accountId === accounts.find((x) => x.name === name)!.id)!.values.map((v) => v && toNumber(v));
    expect(values('Salaire')).toEqual(Array(12).fill(-3000));
    expect(values('Livret A')).toEqual([0, 0, 0, 0, 0, 1000, 0, 0, 0, 0, 0, 1000]);
    expect(budgets[1]!.starts).toEqual(['2026-07-01', '2026-10-01', '2027-01-01', '2027-04-01']);
  });

  it('understands the signs of older versions, as GnuCash does', async () => {
    const natural = gunzipSync(await demoBytes()).toString();
    const old = natural.replace('Use natural signs in budget amounts', 'Something else');
    const read = async (xml: string) => (await readGnucash(new Uint8Array(gzipSync(xml)))).budgets[0]!.amounts;
    const expected = await read(natural);
    expect(old).not.toBe(natural);
    // No reversal: income is already negative
    expect(await read(old)).toEqual(expected);
    // Credit accounts shown as positive: income and loans are reversed
    const credit = old.replaceAll('>-300000/100</slot:value>', '>300000/100</slot:value>').replaceAll('>60000/100</slot:value>', '>-60000/100</slot:value>');
    expect(await read(credit)).toEqual(expected);
  });
});

describe('budget lines', () => {
  it('follow the level typed in, whatever it is', () => {
    const r = report(taxes, [
      spend('2026-01-10', 'income tax', 110), spend('2026-02-10', 'land tax', 50),
      spend('2026-01-11', 'works', 30), spend('2026-02-11', 'charges', 25),
    ], budget({ 'income tax': [100, 100, 100], 'land tax': [null, null, 60], building: [40, 40, 40] }));
    expect(table(r.lines)).toEqual({
      'income tax': [[100, 100, 100], [110, 0, 0]],
      'land tax': [[0, 0, 60], [0, 50, 0]],
      building: [[40, 40, 40], [30, 25, 0]],
    });
  });

  it('show what remains of a group detailed in part', () => {
    const r = report(taxes, [spend('2026-01-10', 'income tax', 110), spend('2026-01-12', 'fines', 7)],
      budget({ taxes: [130, null, 130], 'income tax': [100, 100, 100] }));
    expect(table(r.lines)).toEqual({ 'taxes (rest)': [[30, 0, 30], [7, 0, 0]], 'income tax': [[100, 100, 100], [110, 0, 0]] });
  });

  it('show unplanned expenses as the largest group without a budget', () => {
    const r = report(taxes, [spend('2026-01-10', 'birthdays', 20), spend('2026-01-12', 'fines', 7), spend('2026-02-01', 'taxes', 3)],
      budget({ 'income tax': [100, 100, 100] }));
    expect(table(r.lines)).toEqual({
      'income tax': [[100, 100, 100], [0, 0, 0]],
      'gifts (unplanned)': [[0, 0, 0], [20, 0, 0]],
      'fines (unplanned)': [[0, 0, 0], [7, 0, 0]],
      'taxes (unplanned)': [[0, 0, 0], [0, 3, 0]],
    });
  });

  it('do not separate an account filled with zeros', () => {
    const r = report(taxes, [spend('2026-01-10', 'works', 20)], budget({ building: [40, 40, 40], works: [0, 0, 0] }));
    expect(table(r.lines)).toEqual({ building: [[40, 40, 40], [20, 0, 0]] });
  });

  it('count shares at their purchase cost, planned in the currency of the parent', () => {
    const r = report(
      [account('root', 'ROOT'), account('bank', 'BANK', 'EUR', 'root'), account('fund', 'ASSET', 'EUR', 'root'),
        account('shares', 'STOCK', 'AIRBUS', 'fund'), account('london', 'BANK', 'GBP', 'root')],
      [transaction('2026-01-10', 'EUR', ['shares', '450', '3'], ['bank', '-450'])],
      budget({ shares: [500, null, null], london: [null, 100, null] }), '2026-03-31',
      [price('AIRBUS', 'EUR', '2026-01-01', '200'), price('GBP', 'EUR', '2026-01-01', '6/5')],
    );
    expect(table(r.lines)).toEqual({ shares: [[500, 0, 0], [450, 0, 0]], london: [[0, 120, 0], [0, 0, 0]] });
  });

  it('stop at the report date', () => {
    const r = report(taxes, [spend('2026-02-10', 'charges', 20), spend('2026-02-20', 'charges', 5)], budget({ building: [40, 40, 40] }), '2026-02-15');
    expect(table(r.lines)).toEqual({ building: [[40, 40, 40], [0, 20, 0]] });
    expect(r.periods.map((p) => p.running)).toEqual([false, true, false]);
  });
});

describe('choosing the budget', () => {
  it('uses the active one where it applies, and one per year', () => {
    const budgets = [budget({ x: [1] }, 'old', 2025), budget({ x: [1] }, 'draft'), budget({ x: [1] }, 'active'), budget({}, 'empty', 2024)];
    const ledger = new Ledger({ ...book([], []), budgets, defaultBudgetId: 'active' });
    expect(['2024-02-01', '2025-02-01', '2026-02-01', '2026-06-01'].map((d) => budgetOn(ledger, d)?.id)).toEqual([undefined, 'old', 'active', undefined]);
    expect(startedPeriods(ledger, '2026-02-15').map(({ period }) => period.key)).toEqual([
      'active:2026-02-01', 'active:2026-01-01', 'old:2025-03-01', 'old:2025-02-01', 'old:2025-01-01',
    ]);
  });
});

describe('the demo budget', () => {
  const demo = async () => {
    const ledger = await demoLedger();
    return computeBudget(ledger, budgetOn(ledger, AS_OF)!, AS_OF);
  };
  const values = (f: { planned: Fraction; actual: Fraction }) => [toNumber(f.planned), toNumber(f.actual)];

  it('gives the totals of a month and of the year so far', async () => {
    const { lines } = await demo();
    const totals = (from: number) => SECTIONS.map((s) => values(figures(lines.filter((l) => l.section === s), from, NOVEMBER)));
    expect(totals(NOVEMBER)).toEqual([[3000, 3000], [880, 750], [600, 600], [0, 0]]);
    // Food: 11 x 400, less a refund of 50. Housing: 11 x 400.
    expect(totals(0)).toEqual([[33000, 33000], [9680, 8750], [6600, 6600], [1000, 0]]);
  });

  it('measures the progress over the whole year', async () => {
    const { lines } = await demo();
    const p = progress(lines.filter((l) => l.section === 'expense'), NOVEMBER)!;
    expect([p.total, p.planned, p.actual, p.remaining].map((f) => toNumber(f))).toEqual([10560, 9680, 8750, 1810]);
    expect(progress([], NOVEMBER)).toBeUndefined();
  });

  it('finds the lines over their budget', async () => {
    const { lines } = await demo();
    const names = (i: number) => Object.fromEntries(Object.entries(findOverruns(lines, i, i)).map(([k, list]: [string, readonly LineFigures[]]) => [k, list.map((f) => [f.line.account.name, toNumber(f.gap)])]));
    expect(names(9)).toEqual({ over: [['Alimentation', 20]], unplanned: [], small: [], within: [['Intérêts', 0], ['Logement', -100]] });
    expect(names(NOVEMBER).over).toEqual([]);
  });

  it('puts small overruns together', () => {
    const r = report(taxes, [spend('2026-01-10', 'income tax', 109), spend('2026-01-11', 'gifts', 9), spend('2026-01-12', 'works', 50)],
      budget({ 'income tax': [100], building: [40] }));
    const found = findOverruns(r.lines, 0, 0);
    expect(found.small.map((f) => f.line.account.name)).toEqual(['income tax', 'gifts']);
    expect(found.over.map((f) => f.line.account.name)).toEqual(['building']);
  });
});
