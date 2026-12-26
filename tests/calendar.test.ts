import { describe, expect, it } from 'vitest';
import { Calendar } from '../src/core/calendar.ts';
import { addDays, addMonths } from '../src/core/dates.ts';
import type { Budget } from '../src/gnucash/model.ts';
import { book, transaction } from './helpers.ts';

const budget = (id: string, start: string, end: string): Budget => ({ id, name: id, start, end, starts: [], amounts: [] });
const calendar = (days: string[], options: { closings?: string[]; budgets?: Budget[]; active?: string } = {}) =>
  new Calendar({
    ...book([], [
      ...days.map((d) => transaction(d, 'EUR')),
      ...(options.closings ?? []).map((d) => ({ ...transaction(d, 'EUR'), closing: true })),
    ].sort((a, b) => (a.date < b.date ? -1 : 1))),
    budgets: options.budgets ?? [],
    defaultBudgetId: options.active ?? null,
  });
const years = (c: Calendar, asOf: string) => c.allPeriods(asOf, 'year').map((p) => `${p.label}: ${p.start} ${p.end}`);

describe('day arithmetic', () => {
  it('handles month ends and leap years', () => {
    expect(addDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addMonths('2025-02-28', 36)).toBe('2028-02-29');
    expect(addMonths('2024-02-29', -12)).toBe('2023-02-28');
    expect(addMonths('2025-01-30', 1)).toBe('2025-02-28');
    expect(addMonths('2025-11-15', 3)).toBe('2026-02-15');
    expect(addMonths('2025-01-15', -1)).toBe('2024-12-15');
  });
});

describe('months', () => {
  const c = calendar(['2024-01-01']);
  it('stop at the current day', () => {
    expect(c.lastPeriods('2026-01-20', 'month', 3)).toEqual([
      { key: '2025-11', label: '2025-11', start: '2025-11-01', end: '2025-11-30', running: false },
      { key: '2025-12', label: '2025-12', start: '2025-12-01', end: '2025-12-31', running: false },
      { key: '2026-01', label: '2026-01', start: '2026-01-01', end: '2026-01-20', running: true },
    ]);
  });
  it('give the last complete one', () => {
    expect(c.lastComplete('2024-02-28', 'month').key).toBe('2024-01');
    expect(c.lastComplete('2024-02-29', 'month').key).toBe('2024-02');
  });
  it('are over on their last day', () => {
    expect(c.current('2024-02-29', 'month').running).toBe(false);
    expect(c.current('2024-02-28', 'month').running).toBe(true);
  });
});

describe('accounting periods', () => {
  it('are calendar years by default', () => {
    const c = calendar(['2024-12-31', '2026-02-01']);
    expect(c.source.kind).toBe('default');
    expect(years(c, '2026-05-02')).toEqual([
      '2024: 2024-01-01 2024-12-31', '2025: 2025-01-01 2025-12-31', '2026: 2026-01-01 2026-05-02',
    ]);
  });

  it('follow the active budget, in both directions', () => {
    const c = calendar(['2023-08-15'], {
      budgets: [budget('draft', '2026-01-01', '2027-12-31'), budget('active', '2024-07-01', '2025-06-30')],
      active: 'active',
    });
    expect(years(c, '2026-07-10')).toEqual([
      '2023-2024: 2023-07-01 2024-06-30', '2024-2025: 2024-07-01 2025-06-30',
      '2025-2026: 2025-07-01 2026-06-30', '2026-2027: 2026-07-01 2026-07-10',
    ]);
    expect(c.pastYearEnds('2026-07-10')).toEqual(['2026-06-30', '2025-06-30', '2024-06-30']);
  });

  it('follow the budget ending last when none is active', () => {
    const c = calendar(['2025-01-01'], {
      budgets: [budget('a', '2025-04-01', '2026-03-31'), budget('b', '2024-01-01', '2024-12-31')], active: 'deleted',
    });
    expect(c.source).toMatchObject({ kind: 'budget', budget: { id: 'a' } });
  });

  it('follow closing entries first, including a long first period', () => {
    const c = calendar(['2023-10-05'], {
      closings: ['2024-12-31', '2024-12-31', '2025-12-31'], budgets: [budget('b', '2025-07-01', '2026-06-30')],
    });
    expect(c.source.kind).toBe('closing');
    expect(years(c, '2026-03-01')).toEqual([
      '2023-2024: 2023-10-05 2024-12-31', '2025: 2025-01-01 2025-12-31', '2026: 2026-01-01 2026-03-01',
    ]);
  });

  it('fill in years that were never closed', () => {
    const c = calendar(['2021-01-01'], { closings: ['2024-12-31'] });
    expect(c.pastYearEnds('2026-01-01')).toEqual(['2025-12-31', '2024-12-31', '2023-12-31', '2022-12-31', '2021-12-31']);
  });

  it('on its last day, a period is not past yet', () => {
    const c = calendar(['2024-05-01']);
    expect(c.pastYearEnds('2025-12-31')).toEqual(['2024-12-31']);
    expect(c.current('2025-12-31', 'year').running).toBe(false);
  });

  it('exist without any transaction', () => {
    expect(calendar([]).pastYearEnds('2026-05-01')).toEqual([]);
  });
});
