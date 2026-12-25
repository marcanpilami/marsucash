import type { Period } from '../../core/calendar.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, sub, sum } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account } from '../../gnucash/model.ts';
import { computeTreasury } from './compute.ts';

export interface PeriodFlows {
  readonly period: Period;
  readonly inflow: Fraction;
  /** Zero or negative. */
  readonly outflow: Fraction;
  readonly net: Fraction;
  /** What changed the balance without any money moving: exchange rates and opening balances. */
  readonly other: Fraction;
}

/**
 * Money entering and leaving a set of bank accounts, taken as a whole. Each transaction counts for its
 * overall effect, so a transfer between two of these accounts is not a flow. `periods` must follow
 * each other.
 */
export function computeFlows(ledger: Ledger, accounts: readonly Account[], periods: readonly Period[]): PeriodFlows[] {
  const ids = new Set(accounts.map((a) => a.id));
  const equity = new Set(ledger.accountsOfType('EQUITY').map((a) => a.id));
  const inflows = periods.map(() => ZERO);
  const outflows = periods.map(() => ZERO);

  let index = 0;
  for (const { date, currency, splits } of ledger.book.transactions) {
    if (date < periods[0]!.start) continue;
    while (index < periods.length && date > periods[index]!.end) index++;
    if (index === periods.length) break;
    if (splits.some((s) => equity.has(s.accountId))) continue; // opening balances
    // In the currency of the transaction, splits add up to exactly zero: so do internal transfers.
    const amount = sum(splits.filter((s) => ids.has(s.accountId)).map((s) => s.value));
    if (amount.n === 0n) continue;
    // Without a price, the amount ends up in `other`. The missing price itself is reported by the treasury.
    const flow = ledger.prices.convert(amount, currency, date) ?? ZERO;
    const target = flow.n > 0n ? inflows : outflows;
    target[index] = add(target[index]!, flow);
  }

  // Balances just before the first period, then at the end of each one
  const before = ledger.calendar.previous(periods[0]!, periods[0]!.key.length === 7 ? 'month' : 'year');
  const table = computeTreasury(ledger, [before, ...periods]);
  const totals = table.periods.map((_, i) => sum(table.series.filter((s) => ids.has(s.account.id)).map((s) => s.values[i]!)));
  return periods.map((period, i) => {
    const net = add(inflows[i]!, outflows[i]!);
    return { period, inflow: inflows[i]!, outflow: outflows[i]!, net, other: sub(sub(totals[i + 1]!, totals[i]!), net) };
  });
}
