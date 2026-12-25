import { readFile } from 'node:fs/promises';
import { Ledger } from '../src/core/ledger.ts';
import { parseFraction } from '../src/core/fraction.ts';
import type { Account, AccountType, Book, Price, Transaction } from '../src/gnucash/model.ts';
import { readGnucash } from '../src/gnucash/read.ts';

export const demoBytes = async () =>
  new Uint8Array(await readFile(new URL('./fixtures/demo.gnucash', import.meta.url)));
export const demoLedger = async () => new Ledger(await readGnucash(await demoBytes()));

const id = (commodity: string) => (/^[A-Z]{3}$/.test(commodity) ? `CURRENCY::${commodity}` : `X::${commodity}`);
export const account = (name: string, type: AccountType, commodity = 'EUR', parentId: string | null = null): Account =>
  ({ id: name, name, type, commodity: id(commodity), parentId });
export const price = (commodity: string, currency: string, date: string, value: string): Price =>
  ({ commodity: id(commodity), currency: id(currency), date, value: parseFraction(value) });
export const transaction = (date: string, currency: string, ...splits: [string, string, string?][]): Transaction => ({
  id: date, date, currency: id(currency), description: '', closing: false,
  splits: splits.map(([accountId, value, quantity]) => ({
    accountId, value: parseFraction(value), quantity: parseFraction(quantity ?? value), memo: '',
  })),
});
export const book = (accounts: Account[], transactions: Transaction[], prices: Price[] = []): Book =>
  ({ accounts, transactions, prices, budgets: [], defaultBudgetId: null, lastEntered: 0 });
