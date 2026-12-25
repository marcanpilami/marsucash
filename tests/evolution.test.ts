import { describe, expect, it } from 'vitest';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import { granularityOf, periodsIn } from '../src/reports/periods.ts';
import { breakDown, computeTreasury, mainAccounts } from '../src/reports/treasury/compute.ts';
import { account, book, demoLedger, transaction } from './helpers.ts';

describe('periods shown', () => {
  it('leave out what comes before the first transaction', async () => {
    const ledger = await demoLedger();
    expect(periodsIn(ledger, 'year', '2026-12-14')).toHaveLength(12);
    const long = periodsIn(ledger, 'threeYears', '2026-12-14');
    expect([long.length, long[0]!.key]).toEqual([24, '2025-01']);
    expect(periodsIn(ledger, 'accountingYears', '2026-12-14').map((p) => p.label)).toEqual(['2025', '2026']);
    expect(granularityOf('accountingYears')).toBe('year');
  });
  it('always have at least one', () => {
    expect(periodsIn(new Ledger(book([], [])), 'year', '2026-12-14')).toHaveLength(1);
  });
});

describe('accounts with their own color', () => {
  const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
  const month = (day: string, amounts: number[]) =>
    transaction(day, 'EUR', ...amounts.map((x, i): [string, string] => [names[i]!, `${x}/1`]));
  // "a" was the largest and is almost empty in February; "j" is overdrawn, then becomes the largest
  const ledger = new Ledger(book(names.map((n) => account(n, 'BANK')), [
    month('2026-01-10', [1000, 90, 80, 70, 60, 50, 40, 30, 20, -10]),
    month('2026-02-10', [-999, 0, 0, 0, 0, 0, 0, 0, 0, 510]),
  ]));
  const shown = (day: string) => breakDown(computeTreasury(ledger, [ledger.calendar.periodOf(day, 'month')]), mainAccounts(ledger));

  it('are the largest over the periods shown, in the order of the book', () => {
    expect(shown('2026-01-01').main.map((s) => s.account.name)).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    expect(shown('2026-02-01').main.map((s) => s.account.name)).toEqual(['b', 'c', 'd', 'e', 'f', 'g', 'j']);
  });
  it('and the others are added up, so that the total stays right', () => {
    expect(shown('2026-01-01').others!.map((v) => toNumber(v))).toEqual([30 + 20 - 10]);
    expect(shown('2026-02-01').others!.map((v) => toNumber(v))).toEqual([1 + 30 + 20]);
  });
  it('keep their color', () => {
    const color = (day: string, name: string) => [...shown(day).colors].find(([a]) => a.name === name)?.[1];
    for (const name of ['b', 'c', 'd', 'e', 'f', 'g']) expect(color('2026-02-01', name)).toBe(color('2026-01-01', name));
  });
  it('are all of them when there is room', async () => {
    const demo = await demoLedger();
    const table = computeTreasury(demo, periodsIn(demo, 'year', '2026-12-14'));
    expect(breakDown(table, mainAccounts(demo))).toMatchObject({ main: table.series, others: undefined });
  });
});
