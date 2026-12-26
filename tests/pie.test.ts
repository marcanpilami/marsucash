import { describe, expect, it } from 'vitest';
import { toNumber } from '../src/core/fraction.ts';
import { Ledger } from '../src/core/ledger.ts';
import { computeOperations } from '../src/reports/operations/compute.ts';
import { mainGroups, toPie } from '../src/reports/operations/pie.ts';
import { account, book, transaction } from './helpers.ts';

const NAMES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];

/** Expenses of accounts a to j, for January then February 2026. */
function pies(january: number[], february: number[]) {
  const month = (day: string, amounts: number[]) =>
    transaction(day, 'EUR', ...amounts.map((x, i): [string, string] => [NAMES[i]!, `${x}/1`]));
  const ledger = new Ledger(book(
    [account('all', 'EXPENSE'), ...NAMES.map((n) => account(n, 'EXPENSE', 'EUR', 'all'))],
    [month('2026-01-10', january), month('2026-02-10', february)],
  ));
  return ['2026-01-01', '2026-02-01'].map((day) => {
    const { groups } = computeOperations(ledger, 'expense', ledger.calendar.periodOf(day, 'month'));
    const { slices, colors, excluded } = toPie(groups, mainGroups(ledger, 'expense'));
    return {
      slices: slices.map((s) => [s.account?.name ?? null, toNumber(s.total)]),
      colors: Object.fromEntries([...colors].map(([a, c]) => [a.name, c])),
      excluded: excluded.map((g) => g.account.name),
    };
  });
}

describe('expense pie', () => {
  it('has one slice per account when there is room', () => {
    expect(pies([10, 500, 300], [1, 1, 1])[0]!.slices).toEqual([['a', 10], ['b', 500], ['c', 300]]);
  });

  // "i" and "j" are the smallest over the whole history, but the largest in February
  const [january, february] = pies([900, 800, 700, 600, 500, 400, 300, 200, 1, 2], [9, 8, 7, 6, 5, 4, 3, 2, 50, 60]);

  it('never groups an account larger than one that is drawn', () => {
    for (const pie of [january!, february!]) {
      const drawn = pie.slices.filter(([name]) => name !== null);
      expect(drawn).toHaveLength(7);
      expect(pie.slices.at(-1)![0]).toBeNull();
    }
    expect(january!.slices.at(-1)).toEqual([null, 200 + 1 + 2]);
    expect(february!.slices.at(-1)).toEqual([null, 4 + 3 + 2]);
    expect(Object.keys(february!.colors).sort()).toEqual(['a', 'b', 'c', 'd', 'e', 'i', 'j']);
  });

  it('keeps colors from one period to another, and never uses one twice', () => {
    for (const name of ['a', 'b', 'c', 'd', 'e']) expect(february!.colors[name]).toBe(january!.colors[name]);
    expect(new Set(Object.values(february!.colors)).size).toBe(7);
  });

  it('leaves out net refunds, and says so', () => {
    expect(pies([10, 20, 30], [40, -5, 1])[1]).toMatchObject({ slices: [['a', 40], ['c', 1]], excluded: ['b'] });
  });
});
