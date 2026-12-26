import type { Granularity, Period } from '../../core/calendar.ts';
import type { Day } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, compare, neg, sum } from '../../core/fraction.ts';
import type { Entry, Ledger } from '../../core/ledger.ts';
import type { Account, AccountType } from '../../gnucash/model.ts';
import type { MissingPrice } from '../balances.ts';

/** What a report is about: money received, or money spent. */
export type Kind = 'income' | 'expense';
const TYPES: Record<Kind, AccountType> = { income: 'INCOME', expense: 'EXPENSE' };

export interface Operation extends Entry {
  /** In the base currency. Positive for income as for expenses, negative for a refund. */
  readonly amount: Fraction;
}

export interface AccountOperations {
  readonly account: Account;
  readonly total: Fraction;
  readonly lines: readonly Operation[];
}

export interface OperationGroup {
  /** First-level account, directly below the top income or expense account. */
  readonly account: Account;
  readonly total: Fraction;
  /** Largest first. */
  readonly accounts: readonly AccountOperations[];
}

export interface Operations {
  readonly period: Period;
  /** Largest first. */
  readonly groups: readonly OperationGroup[];
  readonly total: Fraction;
  readonly missing: readonly MissingPrice[];
}

const byTotal = (a: { total: Fraction }, b: { total: Fraction }) => compare(b.total, a.total);

/** An operation of an income, expense or other account, in the base currency. */
export function toBase(ledger: Ledger, account: Account, { transaction, split }: Entry): Fraction | undefined {
  if (account.commodity === ledger.prices.base) return split.quantity;
  // When the transaction itself is in the base currency, it holds the exact amount.
  if (transaction.currency === ledger.prices.base) return split.value;
  return account.commodity ? ledger.prices.convert(split.quantity, account.commodity, transaction.date) : undefined;
}

export function computeOperations(ledger: Ledger, kind: Kind, period: Period): Operations {
  const type = TYPES[kind];
  const missing: MissingPrice[] = [];
  const groups = new Map<Account, AccountOperations[]>();

  for (const account of ledger.accountsOfType(type)) {
    const lines: Operation[] = [];
    for (const entry of ledger.entries(account.id)) {
      const { date, closing } = entry.transaction;
      if (closing || date < period.start || date > period.end) continue;
      const amount = toBase(ledger, account, entry);
      if (amount) lines.push({ ...entry, amount: kind === 'income' ? neg(amount) : amount });
      else missing.push({ account, day: date });
    }
    if (lines.length === 0) continue;
    const [top, firstLevel] = ledger.path(account).filter((a) => a.type === type);
    const group = firstLevel ?? top!;
    const item = { account, lines, total: sum(lines.map((l) => l.amount)) };
    const items = groups.get(group);
    if (items) items.push(item);
    else groups.set(group, [item]);
  }

  const result = [...groups].map(([account, accounts]) => ({
    account,
    accounts: accounts.sort(byTotal),
    total: sum(accounts.map((a) => a.total)),
  })).sort(byTotal);
  return { period, groups: result, total: result.reduce((t, g) => add(t, g.total), sum([])), missing };
}

/** A division of a longer period, up to the same day. */
export interface Parts {
  readonly periods: readonly Period[];
  readonly granularity: Granularity;
  /** Key of the one to show first: the last one that is over. */
  readonly first: string;
}

/** The accounting period running on that day, by month. */
export const yearByMonth = (ledger: Ledger, asOf: Day): { period: Period; parts: Parts } => ({
  period: ledger.calendar.current(asOf, 'year'),
  parts: { periods: monthsOfYear(ledger, asOf), granularity: 'month', first: ledger.calendar.lastComplete(asOf, 'month').key },
});

/** Everything up to that day, by accounting period. */
export function historyByYear({ calendar }: Ledger, asOf: Day): { period: Period; parts: Parts } {
  const periods = calendar.allPeriods(asOf, 'year');
  return {
    period: { ...periods.at(-1)!, start: periods[0]!.start },
    parts: { periods, granularity: 'year', first: calendar.lastComplete(asOf, 'year').key },
  };
}

function monthsOfYear({ calendar }: Ledger, asOf: Day): Period[] {
  const { start } = calendar.current(asOf, 'year');
  const months = [calendar.current(asOf, 'month')];
  while (months[0]!.start > start) months.unshift(calendar.previous(months[0]!, 'month'));
  return months;
}

/** Total of some groups for each period, which must follow each other. `keep` can leave out some of the lines. */
export function totalsByPeriod(
  groups: readonly OperationGroup[], periods: readonly Period[], keep: (entry: Entry) => boolean = () => true,
): Fraction[] {
  const totals = periods.map(() => ZERO);
  for (const { transaction, split, amount } of groups.flatMap((g) => g.accounts).flatMap((a) => a.lines)) {
    if (!keep({ transaction, split })) continue;
    const i = periods.findLastIndex((p) => p.start <= transaction.date);
    if (i >= 0) totals[i] = add(totals[i]!, amount);
  }
  return totals;
}
