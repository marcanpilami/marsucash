import type { Day } from '../../core/dates.ts';
import { addDays } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, compare, fraction, isZero, neg, sub, sum } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account, AccountType, Budget } from '../../gnucash/model.ts';
import type { MissingPrice } from '../balances.ts';
import type { ExpenseLine } from '../expenses/compute.ts';
import { toBase } from '../expenses/compute.ts';

export const SECTIONS = ['income', 'expense', 'loan', 'saving'] as const;
export type Section = (typeof SECTIONS)[number];

const SECTION_OF: Partial<Record<AccountType, Section>> = {
  INCOME: 'income', EXPENSE: 'expense',
  LIABILITY: 'loan', CREDIT: 'loan', PAYABLE: 'loan',
  ASSET: 'saving', BANK: 'saving', CASH: 'saving', STOCK: 'saving', MUTUAL: 'saving', RECEIVABLE: 'saving',
};

export interface BudgetPeriod {
  /** Unique among all budgets. */
  readonly key: string;
  readonly start: Day;
  readonly end: Day;
  readonly running: boolean;
}

/** Amounts are positive for income received, money spent, loans paid back and money put aside. */
export interface BudgetLine {
  /** The account whose budget was typed in, or the unplanned one. */
  readonly account: Account;
  readonly section: Section;
  /** Other lines detail a part of this account: this one is what remains. */
  readonly remainder: boolean;
  /** Without any amount in this budget. */
  readonly unplanned: boolean;
  /** One per period of the budget, including those to come. */
  readonly planned: readonly Fraction[];
  /** One per period too. Zero for those to come. */
  readonly actual: readonly Fraction[];
  readonly entries: readonly (readonly ExpenseLine[])[];
}

export interface BudgetReport {
  readonly budget: Budget;
  readonly periods: readonly BudgetPeriod[];
  readonly lines: readonly BudgetLine[];
  readonly missing: readonly MissingPrice[];
}

/** The budget of a day: the active one if it covers it, or else the one ending last. */
export function budgetOn({ book }: Ledger, day: Day): Budget | undefined {
  const covering = book.budgets.filter((b) => b.amounts.length > 0 && b.start <= day && day <= b.end);
  return covering.find((b) => b.id === book.defaultBudgetId)
    ?? covering.reduce<Budget | undefined>((a, b) => (a && a.end >= b.end ? a : b), undefined);
}

const periodsOf = (budget: Budget, asOf: Day): BudgetPeriod[] => budget.starts.map((start, i) => {
  const end = i + 1 < budget.starts.length ? addDays(budget.starts[i + 1]!, -1) : budget.end;
  return { key: `${budget.id}:${start}`, start, end, running: start <= asOf && asOf < end };
});

/** Every period already started, latest first, with the budget to use for it. */
export const startedPeriods = (ledger: Ledger, asOf: Day): { budget: Budget; period: BudgetPeriod }[] =>
  ledger.book.budgets
    .flatMap((budget) => periodsOf(budget, asOf).map((period) => ({ budget, period })))
    .filter(({ budget, period }) => period.start <= asOf && budgetOn(ledger, period.start) === budget)
    .sort((a, b) => (a.period.start < b.period.start ? 1 : -1));

export function computeBudget(ledger: Ledger, budget: Budget, asOf: Day): BudgetReport {
  const periods = periodsOf(budget, asOf);
  const missing: MissingPrice[] = [];
  const paths = new Map(ledger.book.accounts.map((a) => [a, ledger.path(a)]));

  // An account filled with zeros was not really planned: it stays with its parent.
  const typed = new Map(budget.amounts
    .filter((a) => a.values.some((v) => v && !isZero(v)))
    .map((a) => [a.accountId, a.values]));
  const isLine = (a: Account) => typed.has(a.id) && SECTION_OF[a.type] !== undefined;
  const lineAccounts = ledger.book.accounts.filter(isLine);
  const lineOf = (a: Account) => paths.get(a)!.findLast(isLine);

  /** GnuCash takes the amount of shares to be in the currency of their parent. */
  const currencyOf = (a: Account) => paths.get(a)!.findLast((x) => x.commodity?.startsWith('CURRENCY::'))?.commodity;
  function typedAmount(a: Account, i: number): Fraction {
    const value = typed.get(a.id)![i];
    if (!value || isZero(value)) return ZERO;
    const currency = currencyOf(a) ?? ledger.prices.base;
    const converted = ledger.prices.convert(value, currency, periods[i]!.end);
    if (!converted) missing.push({ account: a, day: periods[i]!.end });
    return converted ?? ZERO;
  }

  /** The lines directly below each line. */
  const details = new Map<Account, Account[]>();
  for (const a of lineAccounts) {
    const parent = paths.get(a)!.slice(0, -1).findLast(isLine);
    if (parent) details.set(parent, [...(details.get(parent) ?? []), a]);
  }
  /** As in GnuCash, the amount of an account includes its sub-accounts. Without one, it is their total. */
  const wholeAmounts = new Map<Account, Fraction[]>();
  function wholeAmount(a: Account): Fraction[] {
    let result = wholeAmounts.get(a);
    if (!result) {
      const below = (details.get(a) ?? []).map(wholeAmount);
      result = periods.map((_, i) => {
        const own = typedAmount(a, i);
        return isZero(own) ? sum(below.map((b) => b[i]!)) : own;
      });
      wholeAmounts.set(a, result);
    }
    return result;
  }

  // Unplanned accounts are shown as the largest group that contains nothing planned.
  const containers = new Set(lineAccounts.flatMap((a) => paths.get(a)!));
  function unplannedGroup(a: Account): Account {
    const path = paths.get(a)!;
    const first = path.findIndex((x, i) => (i > 0 || path.length === 1) && !containers.has(x));
    return first < 0 ? a : path[first]!;
  }

  const entries = new Map<Account, ExpenseLine[][]>();
  const empty = () => periods.map((): ExpenseLine[] => []);
  for (const a of lineAccounts) entries.set(a, empty());
  for (const account of ledger.book.accounts) {
    const own = lineOf(account);
    // A transfer that was not planned is neither income nor an expense.
    if (!own && account.type !== 'INCOME' && account.type !== 'EXPENSE') continue;
    const line = own ?? unplannedGroup(account);
    const sign = SECTION_OF[line.type] === 'income' ? neg : (f: Fraction) => f;
    for (const entry of ledger.entries(account.id)) {
      const { date, closing } = entry.transaction;
      if (closing || date < budget.start || date > budget.end || date > asOf) continue;
      const amount = toBase(ledger, account, entry);
      if (!amount) {
        missing.push({ account, day: date });
        continue;
      }
      if (!entries.has(line)) entries.set(line, empty());
      entries.get(line)![periods.findLastIndex((p) => p.start <= date)]!.push({ ...entry, amount: sign(amount) });
    }
  }

  const lines = [...entries].map(([account, list]): BudgetLine => {
    const section = SECTION_OF[account.type]!;
    const unplanned = !typed.has(account.id);
    const below = details.get(account) ?? [];
    const planned = unplanned ? periods.map(() => ZERO) : wholeAmount(account)
      .map((total, i) => sub(total, sum(below.map((b) => wholeAmount(b)[i]!))))
      .map((f) => (section === 'income' ? neg(f) : f));
    return {
      account, section, unplanned, remainder: below.length > 0, planned,
      actual: list.map((l) => sum(l.map((e) => e.amount))),
      // Several accounts may be mixed
      entries: list.map((l) => l.sort((a, b) => (a.transaction.date < b.transaction.date ? -1 : a.transaction.date > b.transaction.date ? 1 : 0))),
    };
  });
  return { budget, periods, missing, lines: lines.filter((l) => [...l.planned, ...l.actual].some((f) => !isZero(f))) };
}

export interface Figures {
  readonly planned: Fraction;
  readonly actual: Fraction;
  /** Actual minus planned. */
  readonly gap: Fraction;
}

/** Totals of some lines, from one period to another, both included. */
export function figures(lines: readonly BudgetLine[], from: number, to: number): Figures {
  const total = (key: 'planned' | 'actual') => sum(lines.flatMap((l) => l[key].slice(from, to + 1)));
  const planned = total('planned');
  const actual = total('actual');
  return { planned, actual, gap: sub(actual, planned) };
}

/** Share of the budget of the whole year. Undefined when nothing was planned. */
export interface Progress {
  readonly total: Fraction;
  readonly actual: Fraction;
  readonly planned: Fraction;
  readonly remaining: Fraction;
}

export function progress(lines: readonly BudgetLine[], to: number): Progress | undefined {
  const { planned, actual } = figures(lines, 0, to);
  const total = sum(lines.flatMap((l) => l.planned));
  return total.n > 0n ? { total, actual, planned, remaining: sub(total, actual) } : undefined;
}

/** Overruns below this amount are put together. */
const SMALL = fraction(10n);

export interface LineFigures extends Figures {
  readonly line: BudgetLine;
}

export interface Overruns {
  /** Largest first, like the others. */
  readonly over: readonly LineFigures[];
  readonly unplanned: readonly LineFigures[];
  readonly small: readonly LineFigures[];
  readonly within: readonly LineFigures[];
}

export const withFigures = (lines: readonly BudgetLine[], from: number, to: number): LineFigures[] =>
  lines.map((line) => ({ line, ...figures([line], from, to) }))
    .filter((f) => !isZero(f.planned) || !isZero(f.actual))
    .sort((a, b) => compare(b.gap, a.gap));

export function findOverruns(lines: readonly BudgetLine[], from: number, to: number): Overruns {
  const all = withFigures(lines.filter((l) => l.section === 'expense'), from, to);
  const large = all.filter((f) => compare(f.gap, SMALL) >= 0);
  return {
    over: large.filter((f) => !f.line.unplanned),
    unplanned: large.filter((f) => f.line.unplanned),
    small: all.filter((f) => f.gap.n > 0n && compare(f.gap, SMALL) < 0),
    within: all.filter((f) => f.gap.n <= 0n),
  };
}

export const totalGap = (items: readonly Figures[]): Fraction => items.reduce((t, f) => add(t, f.gap), ZERO);
