import type { Day } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ONE, ZERO, add, div, isZero, mul, neg, sub, sum, toNumber } from '../../core/fraction.ts';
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
  /** No share: a change of the cost, a gain recorded after a sale, income of the security, or just a link. */
  | 'cost' | 'gain' | 'dividend' | 'link'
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
  /** In the base currency, signed like the split. For a dividend, the income before taxes. */
  readonly amount: Fraction;
  /** Of a sale, computed here: price received minus average cost. Undefined if more was sold than held. */
  readonly gain?: Fraction | undefined;
  /** Once the movement is done. */
  readonly after: Holding;
}

/** Money received by the owner, or paid if negative, in the base currency. */
export interface CashFlow {
  readonly date: Day;
  readonly amount: Fraction;
}

/**
 * What the shares cost and brought, since they were first bought. Unlike the movements, it follows the shares: when
 * they go to another account, their part of it goes along.
 */
export interface History {
  readonly flows: readonly CashFlow[];
  readonly realized: Fraction;
  readonly dividends: Fraction;
  /** False if more was sold than held: the purchase is then unknown. */
  readonly complete: boolean;
  /** Whether a part of it comes from another account. */
  readonly transferred: boolean;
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
  readonly history: History;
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
  const { movements, histories } = computeMovements(ledger, SHOWN.flatMap((c) => byCategory.get(c)!), asOf, missing);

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
        history: histories.get(account.id) ?? NO_HISTORY,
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
const isLink = ({ quantity, value }: Split) => isZero(quantity) && isZero(value);
const isInShares = ({ commodity }: Account) => commodity !== null && !commodity.startsWith('CURRENCY::');

function valueOf(ledger: Ledger, { commodity }: Account, quantity: Fraction, day: Day): Fraction | undefined {
  if (isZero(quantity)) return ZERO;
  return commodity ? ledger.prices.convert(quantity, commodity, day) : undefined;
}

const NO_HISTORY: History = { flows: [], realized: ZERO, dividends: ZERO, complete: true, transferred: false };

const scale = (h: History, ratio: Fraction): History => ({
  ...h,
  flows: h.flows.map(({ date, amount }) => ({ date, amount: mul(amount, ratio) })),
  realized: mul(h.realized, ratio),
  dividends: mul(h.dividends, ratio),
});
const merge = (a: History, b: History): History => ({
  flows: [...a.flows, ...b.flows],
  realized: add(a.realized, b.realized),
  dividends: add(a.dividends, b.dividends),
  complete: a.complete && b.complete,
  transferred: a.transferred || b.transferred,
});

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
function computeMovements(ledger: Ledger, accounts: readonly Account[], asOf: Day, missing: MissingPrice[]) {
  const known = new Map(accounts.map((a) => [a.id, a]));
  const equity = new Set(ledger.accountsOfType('EQUITY').map((a) => a.id));
  const incomes = new Set(ledger.accountsOfType('INCOME').map((a) => a.id));
  const gains = findGains(ledger);
  const histories = new Map<string, History>();
  const result = new Map<string, Movement[]>();
  const holding = (id: string): { quantity: Fraction; cost: Fraction } => result.get(id)?.at(-1)?.after ?? { quantity: ZERO, cost: ZERO };

  function apply(transaction: Transaction): void {
    const { date, currency, splits } = transaction;
    const moved = findTransfers(splits, known);
    const opening = splits.some((s) => equity.has(s.accountId));
    // The income belongs to the security linked by an empty split. With several, their shares of it are unknown.
    const linked = new Set(splits.filter((s) => isLink(s) && known.has(s.accountId) && isInShares(known.get(s.accountId)!)).map((s) => s.accountId));
    let income = linked.size === 1 ? neg(sum(splits.filter((s) => incomes.has(s.accountId) && !gains.results.has(s)).map((s) => s.value))) : ZERO;

    function move(split: Split): void {
      const account = known.get(split.accountId)!;
      const { quantity: held, cost } = holding(account.id);
      const quantity = add(held, split.quantity);
      const dividend = isLink(split) && linked.has(account.id) ? income : ZERO;
      if (!isZero(dividend)) income = ZERO; // counted once, even with two links
      const amount = ledger.prices.convert(isZero(dividend) ? split.value : dividend, currency, date);
      if (!amount) missing.push({ account, day: date });
      const paid = amount ?? ZERO;
      const transfer = moved.get(account.commodity!);

      let kind: MovementKind;
      let newCost = cost;
      let gain: Fraction | undefined;
      let history = histories.get(account.id) ?? NO_HISTORY;
      const flow = (received: Fraction): History => ({ ...history, flows: [...history.flows, { date, amount: received }] });
      if (!isInShares(account)) {
        kind = opening ? 'opening' : 'money';
      } else if (split.quantity.n > 0n) {
        kind = transfer ? 'transferIn' : isZero(split.value) ? 'free' : opening ? 'opening' : 'buy';
        const added = transfer ? mul(transfer.cost, div(split.quantity, transfer.quantity)) : paid;
        // Shares sold before being bought: only those left are held
        history = transfer ? { ...merge(history, scale(transfer.history, div(split.quantity, transfer.quantity))), transferred: true } : flow(neg(paid));
        newCost = held.n >= 0n ? add(cost, added) : quantity.n > 0n ? mul(added, div(quantity, split.quantity)) : ZERO;
      } else if (split.quantity.n < 0n) {
        kind = transfer ? 'transferOut' : isZero(split.value) && quantity.n > 0n ? 'merge' : 'sell';
        if (kind !== 'merge') {
          newCost = quantity.n > 0n ? mul(cost, div(quantity, held)) : ZERO;
          const removed = sub(cost, newCost);
          if (transfer) {
            const left = quantity.n > 0n ? div(quantity, held) : ZERO;
            transfer.cost = add(transfer.cost, removed);
            transfer.history = merge(transfer.history, { ...scale(history, sub(ONE, left)), complete: history.complete && quantity.n >= 0n });
            history = isZero(left) ? NO_HISTORY : scale(history, left);
          } else {
            if (quantity.n >= 0n) gain = sub(neg(paid), removed);
            history = { ...flow(neg(paid)), realized: add(history.realized, gain ?? ZERO), complete: history.complete && gain !== undefined };
          }
        }
      } else {
        kind = gains.costs.has(split) ? 'gain' : !isZero(split.value) ? 'cost' : isZero(dividend) ? 'link' : 'dividend';
        if (kind === 'cost' && held.n > 0n) {
          newCost = add(cost, paid);
          history = flow(neg(paid));
        } else if (kind === 'dividend') {
          history = { ...flow(paid), dividends: add(history.dividends, paid) };
        }
      }

      histories.set(account.id, history);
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
  return { movements: result, histories };
}

/** Filled by the accounts that the shares leave, then shared between those that receive them. */
interface Transfer {
  readonly quantity: Fraction;
  cost: Fraction;
  history: History;
}

/** Securities of a transaction that leave some accounts for others, in the same number. */
function findTransfers(splits: readonly Split[], known: ReadonlyMap<string, Account>): Map<string, Transfer> {
  const result = new Map<string, Transfer>();
  const own = splits.filter((s) => known.has(s.accountId) && isInShares(known.get(s.accountId)!) && !isZero(s.quantity));
  for (const commodity of new Set(own.map((s) => known.get(s.accountId)!.commodity!))) {
    const same = own.filter((s) => known.get(s.accountId)!.commodity === commodity);
    const [into, from] = [same.filter((s) => s.quantity.n > 0n), same.filter((s) => s.quantity.n < 0n)];
    if (from.length === 0 || !isZero(sum(same.map((s) => s.quantity))) || into.some((a) => from.some((b) => a.accountId === b.accountId))) continue;
    result.set(commodity, { quantity: sum(into.map((s) => s.quantity)), cost: ZERO, history: NO_HISTORY });
  }
  return result;
}
