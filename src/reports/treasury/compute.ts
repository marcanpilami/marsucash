import type { Period } from '../../core/calendar.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { BalanceTable } from '../balances.ts';
import { balanceTable } from '../balances.ts';

/** Money available: accounts of type "Bank" only. */
export function computeTreasury(ledger: Ledger, periods: readonly Period[]): BalanceTable {
  return balanceTable(ledger, ledger.accountsOfType('BANK'), periods);
}
