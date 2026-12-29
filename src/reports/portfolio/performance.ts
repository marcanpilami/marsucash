import type { Period } from '../../core/calendar.ts';
import type { Day } from '../../core/dates.ts';
import { addMonths } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { ONE, ZERO, add, div, isZero, mul, sum, toNumber } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import type { CashFlow, Position } from './compute.ts';
import { averagePrice, unrealizedGain } from './compute.ts';

/** Before fees and taxes, as neither is linked to a security in the file. */
export interface Performance {
  readonly unrealized: Fraction;
  readonly realized: Fraction;
  readonly dividends: Fraction;
  /** Sum of the three. */
  readonly total: Fraction;
  /** Undefined if a purchase is unknown, or if everything happened on the same day. */
  readonly rate: Rate | undefined;
}

export interface Rate {
  /** 0.05 for 5 %. */
  readonly value: number;
  /** Per year. Otherwise over the whole time held, when it is shorter than a year: a yearly rate would mislead. */
  readonly yearly: boolean;
  readonly start: Day;
  /** The report date, or the last movement of a closed position. */
  readonly end: Day;
}

/** Undefined without shares, without a price, or once everything has gone to another account. */
export function computePerformance(position: Position, asOf: Day): Performance | undefined {
  const { inShares, value, quantity, history } = position;
  const unrealized = unrealizedGain(position);
  if (!inShares || !value || !unrealized || history.flows.length === 0) return undefined;
  const { realized, dividends, complete } = history;
  const flows = isZero(quantity) ? history.flows : [...history.flows, { date: asOf, amount: value }];
  return { unrealized, realized, dividends, total: sum([unrealized, realized, dividends]), rate: complete ? internalRate(flows) : undefined };
}

const dayNumber = (day: Day) => Date.parse(`${day}T00:00:00Z`) / 86_400_000;

/**
 * Internal rate of return: the constant rate at which the money paid in would have given the money received, each on
 * its own day. It has no exact expression, hence the plain numbers: it is only displayed.
 */
export function internalRate(flows: readonly CashFlow[]): Rate | undefined {
  const days = flows.map((f) => f.date).sort();
  const [start, end] = [days[0], days.at(-1)];
  if (!start || !end || start === end) return undefined;
  const length = dayNumber(end) - dayNumber(start);
  const yearly = length >= 365;
  const unit = yearly ? 365 : length;
  const timed = flows.map(({ date, amount }) => ({ amount: toNumber(amount, 6), time: (dayNumber(end) - dayNumber(date)) / unit }));
  /** What would be left at the end if everything grew by this factor. */
  const final = (growth: number) => timed.reduce((t, { amount, time }) => t + amount * growth ** time, 0);

  // Without growth, what is left is the total gain: its sign tells on which side the rate is.
  const gained = final(1);
  let [low, high] = [0, 1];
  if (gained > 0) {
    [low, high] = [1, 2];
    while (final(high) > 0) {
      high *= 2;
      if (high > 1e6) return undefined; // nothing was paid
    }
  } else if (final(0) < 0) {
    return undefined;
  }
  for (let i = 0; i < 100; i++) {
    const middle = (low + high) / 2;
    if (final(middle) > 0) low = middle;
    else high = middle;
  }
  return { value: (low + high) / 2 - 1, yearly, start, end };
}

export interface Yield {
  /** Received over the twelve months before the report date. */
  readonly received: Fraction;
  /** Dividends of one share over these months, compared with its latest price, then with its average purchase price. */
  readonly onPrice: Fraction | undefined;
  readonly onCost: Fraction | undefined;
}

/** By share, so that buying or selling during the year does not distort it. Splits are taken into account. */
export function computeYield(position: Position, asOf: Day): Yield {
  const { movements, quantity, value } = position;
  const from = addMonths(asOf, -12);
  let received = ZERO;
  let perShare = ZERO;
  /** Shares of today for one share of that time. */
  let factor = ONE;
  for (let i = movements.length - 1; i >= 0 && movements[i]!.transaction.date > from; i--) {
    const { kind, amount, after } = movements[i]!;
    const before = movements[i - 1]?.after.quantity ?? ZERO;
    if (kind === 'dividend') {
      received = add(received, amount);
      if (after.quantity.n > 0n) perShare = add(perShare, div(amount, mul(after.quantity, factor)));
    } else if ((kind === 'free' || kind === 'merge') && before.n > 0n && after.quantity.n > 0n) {
      factor = mul(factor, div(after.quantity, before));
    }
  }
  const price = value && quantity.n > 0n ? div(value, quantity) : undefined;
  const cost = averagePrice(position);
  const compare = (base: Fraction | undefined) => (base && base.n > 0n ? div(perShare, base) : undefined);
  return { received, onPrice: compare(price), onCost: compare(cost) };
}

/** Dividends received on this account by accounting period, the latest first. Periods without any are left out. */
export function dividendsByYear(ledger: Ledger, { movements }: Position, asOf: Day): { period: Period; total: Fraction }[] {
  const dividends = movements.filter((m) => m.kind === 'dividend');
  return ledger.calendar.allPeriods(asOf, 'year')
    .map((period) => dividends.filter(({ transaction: { date } }) => period.start <= date && date <= period.end).map((m) => ({ period, amount: m.amount })))
    .flatMap((list) => (list[0] ? [{ period: list[0].period, total: sum(list.map((x) => x.amount)) }] : []))
    .reverse();
}
