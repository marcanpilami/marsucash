import type { Day } from '../core/dates.ts';

/**
 * GnuCash stores days as instants. Depending on its version, that is 10:59 UTC, or midnight local
 * time written either with its offset or in UTC (so 22:00 or 23:00 the day before). Reading the
 * instant in the timezone of the books gives the right day in every case.
 */
const BOOK_TIMEZONE = 'Europe/Paris';

const format = new Intl.DateTimeFormat('en-CA', {
  timeZone: BOOK_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

export function timestampToDay(text: string): Day {
  const m = /^\s*(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:\s*([+-]\d{2}):?(\d{2}))?)?\s*$/.exec(text);
  if (!m) throw new SyntaxError(`Invalid date: "${text}"`);
  const [, day, hh, mm, ss, offsetH, offsetM] = m;
  if (hh === undefined || offsetH === undefined) return day!;
  // Fast path: Paris is one or two hours ahead of UTC, so the day cannot change before 22:00.
  if (offsetH === '+00' && Number(hh) < 22) return day!;
  const parts = format.formatToParts(new Date(`${day}T${hh}:${mm}:${ss}${offsetH}:${offsetM}`));
  const get = (type: string) => parts.find((p) => p.type === type)!.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** The instant itself, in ms since 1970, or 0 if there is none. */
export function timestampToTime(text: string): number {
  const m = /^\s*(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2})(?:\.\d+)?\s*([+-]\d{2}):?(\d{2})\s*$/.exec(text);
  return m ? Date.parse(`${m[1]}T${m[2]}${m[3]}:${m[4]}`) : 0;
}
