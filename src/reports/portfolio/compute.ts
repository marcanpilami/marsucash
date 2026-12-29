import type { Day } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ZERO, add, div, isZero, mul, neg, sub, sum, toNumber } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { Account, Split, Transaction } from '../../gnucash/model.ts';
import type { MissingPrice } from '../balances.ts';
import { findGains } from '../gains.ts';
import type { Category } from '../valuation/compute.ts';
import { classifyAccounts } from '../valuation/compute.ts';

export type MovementKind =
  | 'opening' | 'buy' | 'sell'
  /** Between two accounts holding the same security: the cost moves with the shares. */
  | 'transferIn' | 'transferOut'
  /** Number of shares changed for no money: free shares, split or reverse split. */
  | 'free' | 'merge'
  /** No share: a change of the cost, a gain recorded after a sale, or just a link to another operation. */
  | 'cost' | 'gain' | 'link'
  /** For an account in a currency. */
  | 'money';

/** What is held at some point. Amounts are in the base currency. */
export interface Holding {
  /** Number of shares, or balance in the currency of the account. */
  readonly quantity: Fraction;
  /** Purchase cost of what is still held, at the weighted average price. Zero for an account in a currency. */
  readonly cost: Fraction;
  /** With the latest price known, or undefined if there is none. */
  readonly value: Fraction | undefined;
}

export interface Movement {
  readonly kind: MovementKind;
  readonly transaction: Transaction;
  readonly split: Split;
  /** In the base currency, signed like the split. */
  readonly amount: Fraction;
  /** Of a sale, computed here: price received minus average cost. Undefined if more was sold than held. */
  readonly gain?: Fraction | undefined;
  /** Once the movement is done. */
  readonly after: Holding;
}

export interface Position extends Holding {
  readonly account: Account;
  /** Counted in shares, as opposed to an account in a currency. */
  readonly inShares: boolean;
  /** Total of the gains of all sales. */
  readonly realized: Fraction;
  /** Sales whose gain is not in the file yet. */
  readonly unrecorded: ReadonlySet<Movement>;
  /** Oldest first. */
  readonly movements: readonly Movement[];
}

export interface PositionGroup {
  readonly category: Category;
  /** The account containing the investments, such as a PEA. Null for the other categories. */
  readonly account: Account | null;
  readonly total: Fraction;
  /** Largest first. */
  readonly positions: readonly Position[];
}

export interface Portfolio {
  readonly groups: readonly PositionGroup[];
  /** Nothing is held any more. The last one closed is first. */
  readonly closed: readonly Position[];
  readonly total: Fraction;
  /** Over the positions in shares whose price is known. */
  readonly cost: Fraction;
  readonly unrealized: Fraction;
  readonly missing: readonly MissingPrice[];
}

/** Everything owned but the bank accounts, which have their own report. */
const SHOWN = ['investments', 'property', 'otherAssets'] as const satisfies readonly Category[];

/** Weighted average purchase price of one share (PAMP), without the fees recorded as expenses. */
export const averagePrice = ({ quantity, cost }: Holding): Fraction | undefined => (quantity.n > 0n ? div(cost, quantity) : undefined);
export const unrealizedGain = ({ value, cost }: Holding): Fraction | undefined => value && sub(value, cost);

export function computePortfolio(ledger: Ledger, asOf: Day): Portfolio {
  const byCategory = classifyAccounts(ledger.book.accounts);
  const missing: MissingPrice[] = [];
  const movements = computeMovements(ledger, SHOWN.flatMap((c) => byCategory.get(c)!), asOf, missing);

  const groups: PositionGroup[] = [];
  const closed: Position[] = [];
  for (const category of SHOWN) {
    const held = new Map<Account | null, Position[]>();
    const accounts = byCategory.get(category)!;
    const parents = new Set(accounts.filter(isInShares).map((a) => a.parentId));
    for (const account of accounts) {
      const list = movements.get(account.id);
      if (!list) continue;
      const { quantity, cost } = list.at(-1)!.after;
      const position: Position = {
        account, quantity, cost, value: valueOf(ledger, account, quantity, asOf), inShares: isInShares(account),
        realized: sum(list.flatMap((m) => m.gain ?? [])), unrecorded: findUnrecorded(list), movements: list,
      };
      if (isZero(quantity)) {
        closed.push(position);
        continue;
      }
      if (!position.value) missing.push({ account, day: asOf });
      // The cash of a portfolio may be recorded on the containing account itself.
      const container = category !== 'investments' ? null : parents.has(account.id) ? account : (ledger.path(account).at(-2) ?? null);
      held.set(container, [...(held.get(container) ?? []), position]);
    }
    groups.push(...[...held].map(([account, positions]) => ({
      category, account, positions: positions.sort((a, b) => compareValues(b, a)), total: sum(positions.map((p) => p.value ?? ZERO)),
    })).sort((a, b) => sign(sub(b.total, a.total))));
  }

  const priced = groups.flatMap((g) => g.positions).filter((p) => p.inShares && p.value);
  const lastDay = (p: Position) => p.movements.at(-1)!.transaction.date;
  return {
    groups,
    closed: closed.sort((a, b) => lastDay(b).localeCompare(lastDay(a))),
    total: sum(groups.map((g) => g.total)),
    cost: sum(priced.map((p) => p.cost)),
    unrealized: sum(priced.map((p) => unrealizedGain(p)!)),
    missing,
  };
}

const sign = (f: Fraction) => (f.n > 0n ? 1 : f.n < 0n ? -1 : 0);
const compareValues = (a: Position, b: Position) => sign(sub(a.value ?? ZERO, b.value ?? ZERO));
const isInShares = ({ commodity }: Account) => commodity !== null && !commodity.startsWith('CURRENCY::');

function valueOf(ledger: Ledger, { commodity }: Account, quantity: Fraction, day: Day): Fraction | undefined {
  if (isZero(quantity)) return ZERO;
  return commodity ? ledger.prices.convert(quantity, commodity, day) : undefined;
}

/**
 * A gain is recorded in the transaction of the sale, or in another one on the same day or later. Its amount may
 * differ from the one computed here, for instance if GnuCash computed it from its lots.
 */
function findUnrecorded(movements: readonly Movement[]): Set<Movement> {
  const cents = (f: Fraction) => toNumber(f);
  const recorded = movements.filter((m) => m.kind === 'gain');
  const together = new Set(recorded.map((m) => m.transaction));
  const sales = movements.filter((m) => m.kind === 'sell' && m.gain && cents(m.gain) !== 0);
  const left = new Set(sales.filter((m) => !together.has(m.transaction)));
  const sold = new Set(movements.filter((m) => m.kind === 'sell').map((m) => m.transaction));
  for (const { transaction, amount } of recorded) {
    if (sold.has(transaction)) continue;
    const before = [...left].filter((m) => m.transaction.date <= transaction.date);
    const sale = before.findLast((m) => cents(m.gain!) === cents(amount)) ?? before.at(-1);
    if (sale) left.delete(sale);
  }
  return left;
}

/** By account. All accounts go forward together, as shares moved from one to another keep their cost. */
function computeMovements(ledger: Ledger, accounts: readonly Account[], asOf: Day, missing: MissingPrice[]): Map<string, Movement[]> {
  const known = new Map(accounts.map((a) => [a.id, a]));
  const equity = new Set(ledger.accountsOfType('EQUITY').map((a) => a.id));
  const gains = findGains(ledger).costs;
  const result = new Map<string, Movement[]>();
  const holding = (id: string): { quantity: Fraction; cost: Fraction } => result.get(id)?.at(-1)?.after ?? { quantity: ZERO, cost: ZERO };

  function apply(transaction: Transaction): void {
    const { date, currency, splits } = transaction;
    const moved = findTransfers(splits, known);
    const opening = splits.some((s) => equity.has(s.accountId));

    function move(split: Split): void {
      const account = known.get(split.accountId)!;
      const { quantity: held, cost } = holding(account.id);
      const quantity = add(held, split.quantity);
      const amount = ledger.prices.convert(split.value, currency, date);
      if (!amount) missing.push({ account, day: date });
      const paid = amount ?? ZERO;
      const transfer = moved.get(account.commodity!);

      let kind: MovementKind;
      let newCost = cost;
      let gain: Fraction | undefined;
      if (!isInShares(account)) {
        kind = opening ? 'opening' : 'money';
      } else if (split.quantity.n > 0n) {
        kind = transfer ? 'transferIn' : isZero(split.value) ? 'free' : opening ? 'opening' : 'buy';
        const added = transfer ? mul(transfer.cost, div(split.quantity, transfer.quantity)) : paid;
        // Shares sold before being bought: only those left are held
        newCost = held.n >= 0n ? add(cost, added) : quantity.n > 0n ? mul(added, div(quantity, split.quantity)) : ZERO;
      } else if (split.quantity.n < 0n) {
        kind = transfer ? 'transferOut' : isZero(split.value) && quantity.n > 0n ? 'merge' : 'sell';
        if (kind !== 'merge') {
          newCost = quantity.n > 0n ? mul(cost, div(quantity, held)) : ZERO;
          const removed = sub(cost, newCost);
          if (transfer) transfer.cost = add(transfer.cost, removed);
          else if (quantity.n >= 0n) gain = sub(neg(paid), removed);
        }
      } else {
        kind = gains.has(split) ? 'gain' : isZero(split.value) ? 'link' : 'cost';
        if (kind === 'cost' && held.n > 0n) newCost = add(cost, paid);
      }

      const movement = { kind, transaction, split, amount: paid, gain, after: { quantity, cost: newCost, value: valueOf(ledger, account, quantity, date) } };
      const list = result.get(account.id);
      if (list) list.push(movement);
      else result.set(account.id, [movement]);
    }

    // What leaves first, for transfers. What only changes the cost last.
    const rank = ({ quantity: { n } }: Split) => (n < 0n ? 0 : n > 0n ? 1 : 2);
    splits.filter((s) => known.has(s.accountId)).sort((a, b) => rank(a) - rank(b)).forEach(move);
  }

  /** Whether everything sold is held already. */
  const covered = ({ splits }: Transaction) => splits.every(({ accountId, quantity }) => {
    const account = known.get(accountId);
    return !account || !isInShares(account) || quantity.n >= 0n || add(holding(accountId).quantity, quantity).n >= 0n;
  });

  // The file does not tell the order within a day: shares are bought before they are sold.
  let sameDay: Transaction[] = [];
  const flush = () => {
    while (sameDay.length > 0) apply(sameDay.splice(Math.max(0, sameDay.findIndex(covered)), 1)[0]!);
  };
  for (const transaction of ledger.book.transactions) {
    if (transaction.date > asOf) break;
    if (!transaction.splits.some((s) => known.has(s.accountId))) continue;
    if (sameDay[0] && sameDay[0].date !== transaction.date) flush();
    sameDay.push(transaction);
  }
  flush();
  return result;
}

/** Securities of a transaction that leave some accounts for others, in the same number. */
function findTransfers(splits: readonly Split[], known: ReadonlyMap<string, Account>): Map<string, { quantity: Fraction; cost: Fraction }> {
  const result = new Map<string, { quantity: Fraction; cost: Fraction }>();
  const own = splits.filter((s) => known.has(s.accountId) && isInShares(known.get(s.accountId)!) && !isZero(s.quantity));
  for (const commodity of new Set(own.map((s) => known.get(s.accountId)!.commodity!))) {
    const same = own.filter((s) => known.get(s.accountId)!.commodity === commodity);
    const [into, from] = [same.filter((s) => s.quantity.n > 0n), same.filter((s) => s.quantity.n < 0n)];
    if (from.length === 0 || !isZero(sum(same.map((s) => s.quantity))) || into.some((a) => from.some((b) => a.accountId === b.accountId))) continue;
    result.set(commodity, { quantity: sum(into.map((s) => s.quantity)), cost: ZERO });
  }
  return result;
}
