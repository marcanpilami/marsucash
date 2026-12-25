import type { Book, Budget } from '../gnucash/model.ts';
import type { Day } from './dates.ts';
import { addDays, addMonths, monthOf } from './dates.ts';

/** A "year" is an accounting period, which may differ from the calendar year. */
export type Granularity = 'month' | 'year';

export interface Period {
  /** Unique among periods of the same granularity: "2026-03" for a month, the last day for a year. */
  readonly key: string;
  /** "2026-03" for a month. "2026", or "2025-2026" when it covers both, for a year. */
  readonly label: string;
  readonly start: Day;
  /** Last day of the period, or the "as of" day if the period is still running. */
  readonly end: Day;
  /** Whether the period goes on after `end`. */
  readonly running: boolean;
}

export type YearSource =
  | { readonly kind: 'closing' }
  | { readonly kind: 'budget'; readonly budget: Budget }
  | { readonly kind: 'default' };

/**
 * Longest accounting period accepted, in months. Longer gaps between two closings are years that were
 * never closed. A company's first accounting period often exceeds twelve months.
 */
const LONGEST_YEAR = 18;

function referenceBudget(book: Book): Budget | undefined {
  return book.budgets.find((b) => b.id === book.defaultBudgetId)
    ?? book.budgets.reduce<Budget | undefined>((a, b) => (a && a.end >= b.end ? a : b), undefined);
}

/** Months and accounting periods of a book. GnuCash does not store the latter in the file, so they are deduced. */
export class Calendar {
  readonly source: YearSource;
  readonly #firstDay: Day | undefined;
  /** An end of accounting period, repeated every year where nothing else is known. */
  readonly #anchor: Day;
  /** Ends known from closing entries, sorted. */
  readonly #ends: readonly Day[];

  constructor(book: Book) {
    this.#firstDay = book.transactions[0]?.date;
    const closings = [...new Set(book.transactions.filter((t) => t.closing).map((t) => t.date))].sort();
    const budget = referenceBudget(book);
    if (closings.length > 0) {
      this.source = { kind: 'closing' };
      this.#anchor = closings.at(-1)!;
      // The first period starts with the first transaction.
      let previous = addDays(this.#firstDay!, -1);
      const ends = [previous];
      for (const closing of closings) {
        const missing: Day[] = [];
        for (let end = closing; addMonths(previous, LONGEST_YEAR) < end;) {
          end = addMonths(end, -12);
          missing.unshift(end);
        }
        ends.push(...missing, closing);
        previous = closing;
      }
      this.#ends = ends;
    } else {
      this.source = budget ? { kind: 'budget', budget } : { kind: 'default' };
      this.#anchor = budget?.end ?? '2000-12-31';
      this.#ends = [];
    }
  }

  periodOf(day: Day, granularity: Granularity): Period {
    if (granularity === 'month') {
      const key = day.slice(0, 7);
      return { key, label: key, ...monthOf(day), running: false };
    }
    // After the last closing, periods simply repeat every year.
    const known = day <= (this.#ends.at(-1) ?? '') ? this.#ends : [];
    const end = known.find((e) => e >= day) ?? this.#anniversary(day, 0);
    const start = addDays(known.findLast((e) => e < day) ?? this.#anniversary(day, -1), 1);
    const [from, to] = [start.slice(0, 4), end.slice(0, 4)];
    return { key: end, label: from === to ? to : `${from}-${to}`, start, end, running: false };
  }

  previous(period: Period, granularity: Granularity): Period {
    return this.periodOf(addDays(period.start, -1), granularity);
  }

  /** The period containing `asOf`, stopped there. */
  current(asOf: Day, granularity: Granularity): Period {
    const period = this.periodOf(asOf, granularity);
    return { ...period, end: asOf, running: asOf < period.end };
  }

  /** The last period entirely over on that day. */
  lastComplete(asOf: Day, granularity: Granularity): Period {
    const current = this.current(asOf, granularity);
    return current.running ? this.previous(current, granularity) : current;
  }

  /** The last `count` periods, oldest first. The last one contains `asOf` and stops there. */
  lastPeriods(asOf: Day, granularity: Granularity, count: number): Period[] {
    const result = [this.current(asOf, granularity)];
    while (result.length < count) result.unshift(this.previous(result[0]!, granularity));
    return result;
  }

  /** All periods from the first transaction to `asOf`. */
  allPeriods(asOf: Day, granularity: Granularity): Period[] {
    const result = [this.current(asOf, granularity)];
    while (this.#firstDay && result[0]!.start > this.#firstDay) result.unshift(this.previous(result[0]!, granularity));
    return result;
  }

  /** Ends of the accounting periods already over, latest first. */
  pastYearEnds(today: Day): Day[] {
    return this.allPeriods(today, 'year').slice(0, -1).map((p) => p.end).reverse();
  }

  /** The end of period on or after `day` (0), or the one before it (-1). */
  #anniversary(day: Day, offset: 0 | -1): Day {
    const years = Number(day.slice(0, 4)) - Number(this.#anchor.slice(0, 4));
    const sameYear = addMonths(this.#anchor, years * 12);
    return addMonths(this.#anchor, (years + (sameYear < day ? 1 : 0) + offset) * 12);
  }
}
