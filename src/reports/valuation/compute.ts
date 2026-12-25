import type { Period } from '../../core/calendar.ts';
import type { Fraction } from '../../core/fraction.ts';
import { sum } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account } from '../../gnucash/model.ts';
import type { BalanceTable } from '../balances.ts';
import { balanceTable } from '../balances.ts';

export const CATEGORIES = ['bank', 'investments', 'property', 'otherAssets', 'liabilities'] as const;
export type Category = (typeof CATEGORIES)[number];
/** In the order of a French balance sheet: from the least to the most liquid. */
export const ASSET_CATEGORIES = ['property', 'otherAssets', 'investments', 'bank'] as const satisfies readonly Category[];

/** Category ("Type" in the GnuCash security editor) given to the securities that represent real estate. */
const PROPERTY_NAMESPACE = 'IMMOBILIER';

const isSecurity = (a: Account) => a.type === 'STOCK' || a.type === 'MUTUAL';
const isProperty = (a: Account) =>
  isSecurity(a) && a.commodity?.split('::')[0]?.trim().toUpperCase() === PROPERTY_NAMESPACE;

/** Sorts accounts into categories. Income, expense and equity accounts have none. */
export function classifyAccounts(accounts: readonly Account[]): Map<Category, Account[]> {
  // Accounts directly containing shares, such as a PEA. The root is not one, whatever it contains.
  const roots = new Set(accounts.filter((a) => a.type === 'ROOT').map((a) => a.id));
  const portfolios = new Set(
    accounts.filter((a) => isSecurity(a) && !isProperty(a) && a.parentId && !roots.has(a.parentId)).map((a) => a.parentId!),
  );
  const categoryOf = (a: Account): Category | undefined => {
    switch (a.type) {
      case 'BANK': case 'CASH': return 'bank';
      case 'STOCK': case 'MUTUAL': return isProperty(a) ? 'property' : 'investments';
      // The cash part of a portfolio is an ordinary asset account next to the shares.
      case 'ASSET': return portfolios.has(a.id) || (a.parentId && portfolios.has(a.parentId)) ? 'investments' : 'otherAssets';
      case 'RECEIVABLE': return 'otherAssets';
      case 'LIABILITY': case 'PAYABLE': case 'CREDIT': return 'liabilities';
      default: return undefined;
    }
  };
  const result = new Map<Category, Account[]>(CATEGORIES.map((c) => [c, []]));
  for (const a of accounts) {
    const category = categoryOf(a);
    if (category) result.get(category)!.push(a);
  }
  return result;
}

export interface Valuation {
  readonly periods: readonly Period[];
  /** Liabilities are negative. */
  readonly categories: Readonly<Record<Category, BalanceTable>>;
  /** Assets minus liabilities. */
  readonly net: readonly Fraction[];
}

export function computeValuation(ledger: Ledger, periods: readonly Period[]): Valuation {
  const accounts = classifyAccounts(ledger.book.accounts);
  const categories = Object.fromEntries(
    CATEGORIES.map((c) => [c, balanceTable(ledger, accounts.get(c)!, periods)]),
  ) as Record<Category, BalanceTable>;
  const net = periods.map((_, i) => sum(Object.values(categories).map((t) => t.totals[i]!)));
  return { periods, categories, net };
}
