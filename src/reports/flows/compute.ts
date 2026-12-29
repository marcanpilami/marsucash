import type { Period } from '../../core/calendar.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, neg, sub } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Split } from '../../gnucash/model.ts';
import type { MissingPrice } from '../balances.ts';
import { findGains } from '../gains.ts';
import { computeOperations, toBase, totalsByPeriod } from '../operations/compute.ts';
import type { PeriodFlows } from '../treasury/flows.ts';

/**
 * What enters and leaves everything owned. Income, expenses and debts (accounts of type "Liability") are
 * outside: paying back a loan is money going out, borrowing is money coming in. Moving money between the
 * other accounts or buying shares is not a flow, nor is a change of value, even recorded as a gain or a loss.
 * `periods` must follow each other.
 */
export function computeGlobalFlows(ledger: Ledger, periods: readonly Period[]): { flows: PeriodFlows[]; missing: MissingPrice[] } {
  const all = { ...periods.at(-1)!, start: periods[0]!.start };
  const [income, expenses] = (['income', 'expense'] as const).map((kind) => computeOperations(ledger, kind, all));
  const gains = findGains(ledger).results;
  const isFlow = ({ split }: { split: Split }) => !gains.has(split);
  const debts = computeDebtFlows(ledger, periods);
  const inflows = totalsByPeriod(income!.groups, periods, isFlow);
  const outflows = totalsByPeriod(expenses!.groups, periods, isFlow);
  return {
    flows: periods.map((period, i) => {
      const inflow = add(inflows[i]!, debts.borrowed[i]!);
      const outflow = neg(add(outflows[i]!, debts.repaid[i]!));
      return { period, inflow, outflow, net: add(inflow, outflow), other: ZERO };
    }),
    missing: [...income!.missing, ...expenses!.missing, ...debts.missing],
  };
}

/** Capital borrowed and paid back. Each transaction counts for its overall effect, so replacing a loan by another is not a flow. */
function computeDebtFlows(ledger: Ledger, periods: readonly Period[]) {
  const equity = new Set(ledger.accountsOfType('EQUITY').map((a) => a.id));
  const borrowed = periods.map(() => ZERO);
  const repaid = periods.map(() => ZERO);
  const missing: MissingPrice[] = [];
  const amounts = new Map<string, { index: number; amount: Fraction }>();

  for (const account of ledger.accountsOfType('LIABILITY')) {
    for (const entry of ledger.entries(account.id)) {
      const { id, date, splits } = entry.transaction;
      const index = periods.findIndex((p) => p.start <= date && date <= p.end);
      if (index < 0 || splits.some((s) => equity.has(s.accountId))) continue; // opening balances
      const amount = toBase(ledger, account, entry);
      if (amount) amounts.set(id, { index, amount: add(amounts.get(id)?.amount ?? ZERO, amount) });
      else missing.push({ account, day: date });
    }
  }
  for (const { index, amount } of amounts.values()) {
    if (amount.n > 0n) repaid[index] = add(repaid[index]!, amount);
    else borrowed[index] = sub(borrowed[index]!, amount);
  }
  return { borrowed, repaid, missing };
}
