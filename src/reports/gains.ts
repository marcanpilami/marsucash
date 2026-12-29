import { compare, isZero, neg } from '../core/fraction.ts';
import type { Ledger } from '../core/ledger.ts';
import type { Split } from '../gnucash/model.ts';

export interface RecordedGains {
  /** On the security itself, for zero shares. */
  readonly costs: ReadonlySet<Split>;
  /** On the income or expense account. */
  readonly results: ReadonlySet<Split>;
}

/**
 * Splits that record the gain or loss of a sale. GnuCash balances an income or expense split with one of the
 * opposite value on the security itself, for zero shares: the cost changes, but no money moves. Taxes and fees
 * of the same transaction have no such counterpart.
 */
export function findGains(ledger: Ledger): RecordedGains {
  const idsOf = (...types: Parameters<Ledger['accountsOfType']>) => new Set(ledger.accountsOfType(...types).map((a) => a.id));
  const securities = idsOf('STOCK', 'MUTUAL');
  const operations = idsOf('INCOME', 'EXPENSE');
  const costs = new Set<Split>();
  const results = new Set<Split>();
  for (const { splits } of ledger.book.transactions) {
    for (const cost of splits) {
      if (!securities.has(cost.accountId) || !isZero(cost.quantity) || isZero(cost.value)) continue;
      const result = splits.find((s) => operations.has(s.accountId) && !results.has(s) && compare(s.value, neg(cost.value)) === 0);
      if (!result) continue;
      costs.add(cost);
      results.add(result);
    }
  }
  return { costs, results };
}
