/** A calendar day, "YYYY-MM-DD". Sorts and compares as a plain string. */
export type Day = string;
export type Granularity = 'month' | 'year';

export interface Period {
  /** "2026-03" or "2026" */
  readonly key: string;
  readonly start: Day;
  /** Last day of the period, or the "as of" day if the period is still running. */
  readonly end: Day;
}

const pad = (n: number, width = 2) => String(n).padStart(width, '0');

export function toDay(date: Date): Day {
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function endOfMonth(year: number, month: number): Day {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${pad(year, 4)}-${pad(month)}-${pad(last)}`;
}

export function periodOf(day: Day, granularity: Granularity): Period {
  const year = Number(day.slice(0, 4));
  if (granularity === 'year') {
    return { key: day.slice(0, 4), start: `${pad(year, 4)}-01-01`, end: `${pad(year, 4)}-12-31` };
  }
  const key = day.slice(0, 7);
  return { key, start: `${key}-01`, end: endOfMonth(year, Number(day.slice(5, 7))) };
}

export function previousPeriod(period: Period): Period {
  const year = Number(period.key.slice(0, 4));
  if (period.key.length === 4) return periodOf(`${pad(year - 1, 4)}-01-01`, 'year');
  const month = Number(period.key.slice(5, 7));
  return periodOf(month === 1 ? `${pad(year - 1, 4)}-12-01` : `${pad(year, 4)}-${pad(month - 1)}-01`, 'month');
}

/** The last `count` periods, oldest first. The last one contains `asOf` and stops there. */
export function lastPeriods(asOf: Day, granularity: Granularity, count: number): Period[] {
  const current = periodOf(asOf, granularity);
  const result: Period[] = [{ ...current, end: asOf }];
  for (let p = previousPeriod(current); result.length < count; p = previousPeriod(p)) result.unshift(p);
  return result;
}

/** All periods from the one containing `first` to the one containing `asOf`. */
export function periodsSince(first: Day, asOf: Day, granularity: Granularity): Period[] {
  const current = periodOf(asOf, granularity);
  const result: Period[] = [{ ...current, end: asOf }];
  for (let p = previousPeriod(current); p.end >= first; p = previousPeriod(p)) result.unshift(p);
  return result;
}
