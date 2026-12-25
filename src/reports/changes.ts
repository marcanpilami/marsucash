import type { Fraction } from '../core/fraction.ts';
import { sub, sum } from '../core/fraction.ts';

export interface PeriodChange {
  /** One per series, in the same order. */
  readonly each: readonly Fraction[];
  /** Sum of the series that went up. */
  readonly up: Fraction;
  /** Sum of the series that went down: zero or negative. */
  readonly down: Fraction;
  readonly net: Fraction;
}

/** Change of several series between each period and the one before. The first period has none. */
export function changesOf(series: readonly (readonly Fraction[])[], periodCount: number): (PeriodChange | undefined)[] {
  return Array.from({ length: periodCount }, (_, i) => {
    if (i === 0) return undefined;
    const each = series.map((values) => sub(values[i]!, values[i - 1]!));
    return { each, up: sum(each.filter((c) => c.n > 0n)), down: sum(each.filter((c) => c.n < 0n)), net: sum(each) };
  });
}
