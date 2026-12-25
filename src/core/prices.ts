import type { Book, CommodityId } from '../gnucash/model.ts';
import type { Day } from './dates.ts';
import type { Fraction } from './fraction.ts';
import { ONE, div, isZero, mul } from './fraction.ts';

interface Quote {
  readonly date: Day;
  readonly rate: Fraction;
}

/** commodity → currency → quotes sorted by date */
type Quotes = Map<CommodityId, Map<CommodityId, Quote[]>>;

function record(quotes: Quotes, from: CommodityId, to: CommodityId, quote: Quote): void {
  let byCurrency = quotes.get(from);
  if (!byCurrency) quotes.set(from, (byCurrency = new Map()));
  const list = byCurrency.get(to);
  if (list) list.push(quote);
  else byCurrency.set(to, [quote]);
}

function recordBothWays(quotes: Quotes, from: CommodityId, to: CommodityId, date: Day, rate: Fraction): void {
  if (rate.n <= 0n || from === to) return;
  record(quotes, from, to, { date, rate });
  record(quotes, to, from, { date, rate: div(ONE, rate) });
}

function sortAll(quotes: Quotes): void {
  // The sort is stable: for a given day, the last recorded quote wins.
  for (const byCurrency of quotes.values()) {
    for (const list of byCurrency.values()) list.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  }
}

function latest(list: readonly Quote[] | undefined, day: Day): Quote | undefined {
  if (!list) return undefined;
  let low = 0;
  let high = list.length;
  while (low < high) {
    const mid = (low + high) >> 1;
    if (list[mid]!.date <= day) low = mid + 1;
    else high = mid;
  }
  return list[low - 1];
}

/**
 * Converts any commodity to the base currency, with the latest price known on a given day.
 * Prices come from the price database. Rates implied by transactions are only used when it has none.
 */
export class PriceTable {
  readonly base: CommodityId;
  readonly #database: Quotes = new Map();
  readonly #implied: Quotes = new Map();

  constructor(book: Book, base: CommodityId) {
    this.base = base;
    for (const p of book.prices) recordBothWays(this.#database, p.commodity, p.currency, p.date, p.value);

    const commodityOf = new Map(book.accounts.map((a) => [a.id, a.commodity]));
    for (const t of book.transactions) {
      for (const s of t.splits) {
        const commodity = commodityOf.get(s.accountId);
        if (!commodity || commodity === t.currency || isZero(s.quantity)) continue;
        recordBothWays(this.#implied, commodity, t.currency, t.date, div(s.value, s.quantity));
      }
    }
    sortAll(this.#database);
    sortAll(this.#implied);
  }

  /** Value of one unit in the base currency, or undefined if no price is known yet on that day. */
  rate(commodity: CommodityId, day: Day): Fraction | undefined {
    if (commodity === this.base) return ONE;
    return this.#direct(commodity, this.base, day) ?? this.#viaCurrency(commodity, day);
  }

  convert(amount: Fraction, commodity: CommodityId, day: Day): Fraction | undefined {
    const rate = this.rate(commodity, day);
    return rate && mul(amount, rate);
  }

  #direct(from: CommodityId, to: CommodityId, day: Day): Fraction | undefined {
    return (latest(this.#database.get(from)?.get(to), day) ?? latest(this.#implied.get(from)?.get(to), day))?.rate;
  }

  /** Example: a share quoted in GBP, then GBP to EUR. Picks the most recent quote. */
  #viaCurrency(commodity: CommodityId, day: Day): Fraction | undefined {
    for (const source of [this.#database, this.#implied]) {
      let best: { date: Day; rate: Fraction } | undefined;
      for (const [currency, list] of source.get(commodity) ?? []) {
        if (!currency.startsWith('CURRENCY::')) continue;
        const quote = latest(list, day);
        const toBase = quote && this.#direct(currency, this.base, day);
        if (quote && toBase && (!best || quote.date > best.date)) {
          best = { date: quote.date, rate: mul(quote.rate, toBase) };
        }
      }
      if (best) return best.rate;
    }
    return undefined;
  }
}
