import type { Account, AccountType, Book, CommodityId, Split, Transaction } from '../gnucash/model.ts';
import { Calendar } from './calendar.ts';
import type { Day } from './dates.ts';
import type { Fraction } from './fraction.ts';
import { ZERO, add } from './fraction.ts';
import { PriceTable } from './prices.ts';

export interface Entry {
  readonly transaction: Transaction;
  readonly split: Split;
}

/** A book, indexed for reporting. This is what every report receives. */
export class Ledger {
  readonly book: Book;
  readonly prices: PriceTable;
  readonly calendar: Calendar;
  readonly #accounts: Map<string, Account>;
  /** Entries by account, sorted by date. */
  readonly #entries = new Map<string, Entry[]>();

  constructor(book: Book, base: CommodityId = 'CURRENCY::EUR') {
    this.book = book;
    this.prices = new PriceTable(book, base);
    this.calendar = new Calendar(book);
    this.#accounts = new Map(book.accounts.map((a) => [a.id, a]));
    for (const transaction of book.transactions) {
      for (const split of transaction.splits) {
        const list = this.#entries.get(split.accountId);
        if (list) list.push({ transaction, split });
        else this.#entries.set(split.accountId, [{ transaction, split }]);
      }
    }
  }

  get firstDay(): Day | undefined {
    return this.book.transactions[0]?.date;
  }

  get lastDay(): Day | undefined {
    return this.book.transactions.at(-1)?.date;
  }

  accountsOfType(...types: AccountType[]): Account[] {
    return this.book.accounts.filter((a) => types.includes(a.type));
  }

  entries(accountId: string): readonly Entry[] {
    return this.#entries.get(accountId) ?? [];
  }

  /** From the top-level account down to the given one, without the root. */
  path(account: Account): Account[] {
    const result: Account[] = [];
    for (let a: Account | undefined = account; a && a.type !== 'ROOT'; a = a.parentId ? this.#accounts.get(a.parentId) : undefined) {
      if (result.includes(a)) break;
      result.unshift(a);
    }
    return result;
  }

  /** Balance at the end of each day, in the commodity of the account. `days` must be sorted. */
  balances(accountId: string, days: readonly Day[]): Fraction[] {
    const entries = this.entries(accountId);
    let balance = ZERO;
    let next = 0;
    return days.map((day) => {
      for (; next < entries.length && entries[next]!.transaction.date <= day; next++) {
        balance = add(balance, entries[next]!.split.quantity);
      }
      return balance;
    });
  }
}
