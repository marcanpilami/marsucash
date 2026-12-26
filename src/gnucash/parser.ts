import { SaxesParser } from 'saxes';
import { neg, parseFraction, sum } from '../core/fraction.ts';
import { addDays, addMonths } from '../core/dates.ts';
import type { Account, AccountType, Book, Budget, BudgetAmounts, CommodityId, Price, Split, Transaction } from './model.ts';
import { GnucashError } from './model.ts';
import { timestampToDay, timestampToTime } from './timestamp.ts';

interface Element {
  readonly name: string;
  readonly attributes: Record<string, string>;
  readonly children: Element[];
  text: string;
}

const RECORDS = new Set(['gnc:count-data', 'gnc:account', 'gnc:transaction', 'price', 'gnc:budget', 'book:slots']);
/** Scheduled transaction models: they look like real accounts and transactions, but are not. */
const IGNORED = 'gnc:template-transactions';

const child = (e: Element | undefined, name: string) => e?.children.find((c) => c.name === name);
const text = (e: Element | undefined, name: string) => child(e, name)?.text.trim() ?? '';

function required(e: Element, name: string): string {
  const value = text(e, name);
  if (!value) throw new GnucashError('corrupt', `Missing <${name}> in <${e.name}>`);
  return value;
}

function commodity(e: Element | undefined): CommodityId | null {
  const id = text(e, 'cmdty:id');
  if (!id) return null;
  const space = text(e, 'cmdty:space');
  return `${space === 'ISO4217' ? 'CURRENCY' : space}::${id}`;
}

function requiredCommodity(e: Element, name: string): CommodityId {
  const id = commodity(child(e, name));
  if (!id) throw new GnucashError('corrupt', `Missing <${name}> in <${e.name}>`);
  return id;
}

const slot = (slots: Element | undefined, key: string) =>
  child(slots?.children.find((s) => text(s, 'slot:key') === key), 'slot:value');

function toAccount(e: Element): Account {
  return {
    id: required(e, 'act:id'),
    name: text(e, 'act:name'),
    type: required(e, 'act:type') as AccountType,
    commodity: commodity(child(e, 'act:commodity')),
    parentId: text(e, 'act:parent') || null,
  };
}

function toSplit(e: Element): Split {
  return {
    accountId: required(e, 'split:account'),
    value: parseFraction(required(e, 'split:value')),
    quantity: parseFraction(required(e, 'split:quantity')),
    memo: text(e, 'split:memo'),
  };
}

function toTransaction(e: Element): Transaction {
  const slots = child(e, 'trn:slots');
  const posted = child(e, 'trn:date-posted');
  if (!posted) throw new GnucashError('corrupt', 'Transaction without a date');
  return {
    id: required(e, 'trn:id'),
    // The slot, when present, is the exact day that was typed in.
    date: text(slot(slots, 'date-posted'), 'gdate') || timestampToDay(required(posted, 'ts:date')),
    currency: requiredCommodity(e, 'trn:currency'),
    description: text(e, 'trn:description'),
    closing: Number(slot(slots, 'book_closing')?.text ?? 0) !== 0,
    splits: (child(e, 'trn:splits')?.children ?? []).filter((s) => s.name === 'trn:split').map(toSplit),
  };
}

function toPrice(e: Element): Price {
  const time = child(e, 'price:time');
  if (!time) throw new GnucashError('corrupt', 'Price without a date');
  return {
    commodity: requiredCommodity(e, 'price:commodity'),
    currency: requiredCommodity(e, 'price:currency'),
    date: timestampToDay(required(time, 'ts:date')),
    value: parseFraction(required(e, 'price:value')),
  };
}

/** Undefined for a budget without any period. */
function toBudget(e: Element): Budget | undefined {
  const recurrence = child(e, 'bgt:recurrence');
  const start = text(child(recurrence, 'recurrence:start'), 'gdate');
  const count = Number(text(e, 'bgt:num-periods'));
  const step = Number(text(recurrence, 'recurrence:mult') || 1);
  if (!start || !(count * step > 0)) return undefined;
  const unit = text(recurrence, 'recurrence:period_type');
  const startOf = (index: number) =>
    unit === 'day' ? addDays(start, step * index)
    : unit === 'week' ? addDays(start, 7 * step * index)
    : unit === 'year' ? addMonths(start, 12 * step * index)
    : addMonths(start, step * index); // "month" and its variants, such as "end of month"
  const amounts = (child(e, 'bgt:slots')?.children ?? []).flatMap((s): BudgetAmounts[] => {
    const accountId = text(s, 'slot:key');
    if (accountId === 'notes') return [];
    const values = Array.from({ length: count }, (_, i) => {
      const value = slot(child(s, 'slot:value'), String(i));
      return value?.attributes['type'] === 'numeric' ? parseFraction(value.text) : null;
    });
    return values.some((v) => v) ? [{ accountId, values }] : [];
  });
  return {
    id: required(e, 'bgt:id'), name: text(e, 'bgt:name'), start, end: addDays(startOf(count), -1),
    starts: Array.from({ length: count }, (_, i) => startOf(i)), amounts,
  };
}

const CREDIT_TYPES: readonly AccountType[] = ['LIABILITY', 'CREDIT', 'PAYABLE', 'EQUITY', 'INCOME'];

/**
 * Before version 4, GnuCash stored budgets with the signs shown on screen, which depended on a preference of
 * the computer. This guesses that preference in the same way as GnuCash does when it converts such a file.
 */
function withNaturalSigns(budget: Budget, types: ReadonlyMap<string, AccountType>): Budget {
  const tally = (type: AccountType) => budget.amounts
    .filter((a) => types.get(a.accountId) === type)
    .map((a) => sum(a.values.filter((v) => v !== null)).n)
    .reduce((n, total) => n + (total > 0n ? 1 : total < 0n ? -1 : 0), 0);
  const reversed: readonly AccountType[] =
    tally('EXPENSE') < 0 ? ['INCOME', 'EXPENSE'] : tally('INCOME') < 0 ? [] : CREDIT_TYPES;
  return {
    ...budget,
    amounts: budget.amounts.map((a) => reversed.includes(types.get(a.accountId)!)
      ? { ...a, values: a.values.map((v) => v && neg(v)) } : a),
  };
}

/** Streaming parser: feed it chunks of XML with `write`, then call `close`. */
export class BookParser {
  readonly #sax = new SaxesParser();
  /** Open elements of the record being read. Empty between records. */
  #stack: Element[] = [];
  #ignoredDepth = 0;
  #sawRoot = false;

  readonly #accounts: Account[] = [];
  readonly #transactions: Transaction[] = [];
  readonly #prices: Price[] = [];
  readonly #budgets: Budget[] = [];
  #defaultBudgetId: string | null = null;
  #naturalBudgetSigns = false;
  #lastEntered = 0;
  readonly #counts = new Map<string, number>();

  constructor() {
    this.#sax.on('error', (e) => {
      throw new GnucashError(this.#sawRoot ? 'corrupt' : 'not-gnucash', e.message);
    });
    this.#sax.on('opentag', (tag) => this.#open(tag.name, tag.attributes as Record<string, string>));
    this.#sax.on('text', (t) => this.#text(t));
    this.#sax.on('cdata', (t) => this.#text(t));
    this.#sax.on('closetag', (tag) => this.#close(tag.name));
  }

  write(chunk: string): void {
    this.#sax.write(chunk);
  }

  close(): Book {
    this.#sax.close();
    // The file announces its own content: use it to detect anything we failed to read.
    for (const [type, found] of [['transaction', this.#transactions.length], ['price', this.#prices.length]] as const) {
      const expected = this.#counts.get(type);
      if (expected !== undefined && expected !== found) {
        throw new GnucashError('incomplete', `Expected ${expected} ${type} records, found ${found}`);
      }
    }
    const known = new Set(this.#accounts.map((a) => a.id));
    for (const t of this.#transactions) {
      for (const s of t.splits) {
        if (!known.has(s.accountId)) throw new GnucashError('corrupt', `Transaction ${t.id} uses an unknown account`);
      }
    }
    const types = new Map(this.#accounts.map((a) => [a.id, a.type]));
    return {
      accounts: this.#accounts,
      transactions: this.#transactions.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0)),
      prices: this.#prices,
      budgets: this.#naturalBudgetSigns ? this.#budgets : this.#budgets.map((b) => withNaturalSigns(b, types)),
      defaultBudgetId: this.#defaultBudgetId,
      lastEntered: this.#lastEntered,
    };
  }

  #open(name: string, attributes: Record<string, string>): void {
    if (!this.#sawRoot) {
      if (name !== 'gnc-v2') throw new GnucashError('not-gnucash', `Unexpected root element <${name}>`);
      this.#sawRoot = true;
    }
    if (this.#ignoredDepth > 0 || name === IGNORED) {
      this.#ignoredDepth++;
      return;
    }
    const parent = this.#stack.at(-1);
    if (!parent && !RECORDS.has(name)) return;
    const element: Element = { name, attributes, children: [], text: '' };
    parent?.children.push(element);
    this.#stack.push(element);
  }

  #text(value: string): void {
    const current = this.#stack.at(-1);
    if (current && this.#ignoredDepth === 0) current.text += value;
  }

  #close(_name: string): void {
    if (this.#ignoredDepth > 0) {
      this.#ignoredDepth--;
      return;
    }
    const element = this.#stack.pop();
    if (element && this.#stack.length === 0) this.#record(element);
  }

  #record(e: Element): void {
    switch (e.name) {
      case 'gnc:account': this.#accounts.push(toAccount(e)); break;
      case 'gnc:transaction':
        this.#transactions.push(toTransaction(e));
        this.#lastEntered = Math.max(this.#lastEntered, timestampToTime(text(child(e, 'trn:date-entered'), 'ts:date')));
        break;
      case 'price': this.#prices.push(toPrice(e)); break;
      case 'gnc:budget': {
        const budget = toBudget(e);
        if (budget) this.#budgets.push(budget);
        break;
      }
      case 'book:slots':
        this.#defaultBudgetId = slot(slot(slot(e, 'options'), 'Budgeting'), 'Default Budget')?.text.trim() || null;
        this.#naturalBudgetSigns = slot(slot(e, 'features'), 'Use natural signs in budget amounts') !== undefined;
        break;
      case 'gnc:count-data': this.#counts.set(e.attributes['cd:type'] ?? '', Number(e.text)); break;
    }
  }
}
