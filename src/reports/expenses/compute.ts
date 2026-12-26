import type { Period } from '../../core/calendar.ts';
import type { Fraction } from '../../core/fraction.ts';
import { add, compare, sum } from '../../core/fraction.ts';
import type { Entry, Ledger } from '../../core/ledger.ts';
import type { Account } from '../../gnucash/model.ts';
import type { MissingPrice } from '../balances.ts';

export interface ExpenseLine extends Entry {
  /** In the base currency. Negative for a refund. */
  readonly amount: Fraction;
}

export interface AccountExpenses {
  readonly account: Account;
  readonly total: Fraction;
  readonly lines: readonly ExpenseLine[];
}

export interface ExpenseGroup {
  /** First-level account, directly below the top expense account. */
  readonly account: Account;
  readonly total: Fraction;
  /** Largest first. */
  readonly accounts: readonly AccountExpenses[];
}

export interface Expenses {
  readonly period: Period;
  /** Largest first. */
  readonly groups: readonly ExpenseGroup[];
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

export function computeExpenses(ledger: Ledger, period: Period): Expenses {
  const missing: MissingPrice[] = [];
  const groups = new Map<Account, AccountExpenses[]>();

  for (const account of ledger.accountsOfType('EXPENSE')) {
    const lines: ExpenseLine[] = [];
    for (const entry of ledger.entries(account.id)) {
      const { date, closing } = entry.transaction;
      if (closing || date < period.start || date > period.end) continue;
      const amount = toBase(ledger, account, entry);
      if (amount) lines.push({ ...entry, amount });
      else missing.push({ account, day: date });
    }
    if (lines.length === 0) continue;
    const [top, firstLevel] = ledger.path(account).filter((a) => a.type === 'EXPENSE');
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
