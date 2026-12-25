import type { Period } from '../core/calendar.ts';
import type { Day } from '../core/dates.ts';
import type { Fraction } from '../core/fraction.ts';
import { ZERO, add, isZero } from '../core/fraction.ts';
import type { Ledger } from '../core/ledger.ts';
import type { Account } from '../gnucash/model.ts';

/** An account held on that day, but with no known price: it is missing from the totals. */
export interface MissingPrice {
  readonly account: Account;
  readonly day: Day;
}

export interface AccountSeries {
  readonly account: Account;
  /** One balance per period, in the commodity of the account. */
  readonly balances: readonly Fraction[];
  /** One value per period, in the base currency. */
  readonly values: readonly Fraction[];
}

export interface BalanceTable {
  readonly periods: readonly Period[];
  /** Accounts that were never used over these periods are left out. */
  readonly series: readonly AccountSeries[];
  readonly totals: readonly Fraction[];
  readonly missing: readonly MissingPrice[];
}

/** Values a set of accounts at the end of each period. */
export function balanceTable(ledger: Ledger, accounts: readonly Account[], periods: readonly Period[]): BalanceTable {
  const days = periods.map((p) => p.end);
  const missing: MissingPrice[] = [];
  const series: AccountSeries[] = [];
  for (const account of accounts) {
    const balances = ledger.balances(account.id, days);
    if (balances.every(isZero)) continue;
    const values = balances.map((balance, i) => {
      if (isZero(balance)) return ZERO;
      const value = account.commodity && ledger.prices.convert(balance, account.commodity, days[i]!);
      if (value) return value;
      missing.push({ account, day: days[i]! });
      return ZERO;
    });
    series.push({ account, balances, values });
  }
  const totals = periods.map((_, i) => series.reduce((t, s) => add(t, s.values[i]!), ZERO));
  return { periods, series, totals, missing };
}
