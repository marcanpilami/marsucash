import { describe, expect, it } from 'vitest';
import { lastPeriods, periodsSince, previousPeriod, periodOf } from '../src/core/dates.ts';
import { add, div, fraction, parseFraction, sum, toNumber } from '../src/core/fraction.ts';
import { PriceTable } from '../src/core/prices.ts';
import { account, book, price, transaction } from './helpers.ts';

describe('fractions', () => {
  it('are exact', () => {
    expect(add(parseFraction('10/100'), parseFraction('20/100'))).toEqual(parseFraction('3/10'));
    expect(sum(Array(3).fill(fraction(1n, 3n)))).toEqual(fraction(1n));
    expect(div(fraction(1n), fraction(-2n))).toEqual({ n: -1n, d: 2n });
  });
  it('round half away from zero', () => {
    expect(toNumber(parseFraction('1005/1000'))).toBe(1.01);
    expect(toNumber(parseFraction('-1005/1000'))).toBe(-1.01);
    expect(toNumber(parseFraction('-1004/1000'))).toBe(-1);
  });
  it('reject anything else', () => {
    expect(() => parseFraction('1.5')).toThrow(SyntaxError);
    expect(() => parseFraction('1/0')).toThrow(RangeError);
  });
});

describe('periods', () => {
  it('stop at the current day', () => {
    expect(lastPeriods('2026-01-20', 'month', 3)).toEqual([
      { key: '2025-11', start: '2025-11-01', end: '2025-11-30' },
      { key: '2025-12', start: '2025-12-01', end: '2025-12-31' },
      { key: '2026-01', start: '2026-01-01', end: '2026-01-20' },
    ]);
  });
  it('handle leap years', () => {
    expect(previousPeriod(periodOf('2024-03-31', 'month')).end).toBe('2024-02-29');
  });
  it('cover the whole history', () => {
    expect(periodsSince('2024-12-31', '2026-05-02', 'year').map((p) => p.key)).toEqual(['2024', '2025', '2026']);
  });
});

describe('prices', () => {
  const on = (table: PriceTable, commodity: string, day: string) => {
    const rate = table.rate(commodity, day);
    return rate && toNumber(rate, 4);
  };

  it('use the latest one known on the day', () => {
    const table = new PriceTable(book([], [], [
      price('ACME', 'EUR', '2026-11-13', '15/1'), price('ACME', 'EUR', '2026-01-01', '10/1'),
    ]), 'CURRENCY::EUR');
    expect(on(table, 'X::ACME', '2025-12-31')).toBeUndefined();
    expect(on(table, 'X::ACME', '2026-01-31')).toBe(10);
    expect(on(table, 'X::ACME', '2026-10-31')).toBe(10);
    expect(on(table, 'X::ACME', '2026-11-13')).toBe(15);
  });

  it('go through another currency, whichever way it is quoted', () => {
    const table = new PriceTable(book([], [], [
      price('ACME', 'GBP', '2026-01-01', '10/1'),
      price('EUR', 'GBP', '2026-01-01', '4/5'),
      price('GBP', 'EUR', '2026-02-01', '6/5'),
    ]), 'CURRENCY::EUR');
    expect(on(table, 'X::ACME', '2026-01-31')).toBe(12.5);
    expect(on(table, 'X::ACME', '2026-02-28')).toBe(12);
  });

  it('fall back to transactions only when the price database has nothing yet', () => {
    const table = new PriceTable(book(
      [account('bank', 'BANK'), account('acme', 'STOCK', 'ACME')],
      [
        transaction('2026-01-10', 'EUR', ['acme', '300/1', '10/1'], ['bank', '-300/1']),
        transaction('2026-03-10', 'EUR', ['acme', '500/1', '10/1'], ['bank', '-500/1']),
        transaction('2026-04-10', 'EUR', ['acme', '0/1', '20/1']),
      ],
      [price('ACME', 'EUR', '2026-02-01', '40/1')],
    ), 'CURRENCY::EUR');
    expect(on(table, 'X::ACME', '2026-01-31')).toBe(30);
    expect(on(table, 'X::ACME', '2026-04-30')).toBe(40);
  });
});
