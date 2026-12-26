import type { Day } from '../core/dates.ts';
import type { Fraction } from '../core/fraction.ts';

/** "CURRENCY::EUR", "EURONEXT::AIR"... */
export type CommodityId = string;

export type AccountType =
  | 'ROOT' | 'BANK' | 'CASH' | 'ASSET' | 'STOCK' | 'MUTUAL' | 'RECEIVABLE'
  | 'CREDIT' | 'LIABILITY' | 'PAYABLE' | 'INCOME' | 'EXPENSE' | 'EQUITY' | 'TRADING';

export interface Account {
  readonly id: string;
  readonly name: string;
  readonly type: AccountType;
  readonly commodity: CommodityId | null;
  readonly parentId: string | null;
}

export interface Split {
  readonly accountId: string;
  /** Amount in the currency of the transaction. */
  readonly value: Fraction;
  /** Amount in the commodity of the account. */
  readonly quantity: Fraction;
  readonly memo: string;
}

export interface Transaction {
  readonly id: string;
  readonly date: Day;
  readonly currency: CommodityId;
  readonly description: string;
  /** Year-end entry that empties income and expense accounts into equity. */
  readonly closing: boolean;
  readonly splits: readonly Split[];
}

export interface Price {
  readonly commodity: CommodityId;
  readonly currency: CommodityId;
  readonly date: Day;
  readonly value: Fraction;
}

export interface Budget {
  readonly id: string;
  readonly name: string;
  readonly start: Day;
  /** Last day of its last period. */
  readonly end: Day;
  /** First day of each period. */
  readonly starts: readonly Day[];
  readonly amounts: readonly BudgetAmounts[];
}

export interface BudgetAmounts {
  readonly accountId: string;
  /**
   * One per period, null where nothing was typed in. Signed as in the accounts: income is negative, and
   * paying back a loan is positive. In the currency of the account, or of its parent for shares.
   */
  readonly values: readonly (Fraction | null)[];
}

/** Increase it whenever `Book` changes: cached books are then rebuilt from the original file. */
export const BOOK_VERSION = 3;

/** Everything the reports need from a GnuCash file. Plain data only: it goes through workers and IndexedDB. */
export interface Book {
  readonly accounts: readonly Account[];
  /** Sorted by date. */
  readonly transactions: readonly Transaction[];
  readonly prices: readonly Price[];
  readonly budgets: readonly Budget[];
  /** The budget chosen in the properties of the file, if any. */
  readonly defaultBudgetId: string | null;
  /** When the most recent transaction was typed in (ms since 1970, 0 if unknown). Tells which of two copies is newer. */
  readonly lastEntered: number;
}

export type GnucashErrorCode = 'not-gnucash' | 'sqlite' | 'corrupt' | 'incomplete';

export class GnucashError extends Error {
  readonly code: GnucashErrorCode;
  constructor(code: GnucashErrorCode, message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'GnucashError';
    this.code = code;
  }
}
