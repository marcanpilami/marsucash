/** A calendar day, "YYYY-MM-DD". Sorts and compares as a plain string. */
export type Day = string;

const pad = (n: number, width = 2) => String(n).padStart(width, '0');
const make = (year: number, month: number, day: number): Day => `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
const split = (day: Day) => day.split('-').map(Number) as [number, number, number];

export function toDay(date: Date): Day {
  return make(date.getFullYear(), date.getMonth() + 1, date.getDate());
}

function endOfMonth(year: number, month: number): Day {
  return make(year, month, new Date(Date.UTC(year, month, 0)).getUTCDate());
}

export function monthOf(day: Day): { start: Day; end: Day } {
  const [year, month] = split(day);
  return { start: make(year, month, 1), end: endOfMonth(year, month) };
}

export function addDays(day: Day, count: number): Day {
  const [year, month, d] = split(day);
  return new Date(Date.UTC(year, month - 1, d + count)).toISOString().slice(0, 10);
}

/** The last day of a month gives the last day of a month: 28 February 2025 plus 36 months is 29 February 2028. */
export function addMonths(day: Day, count: number): Day {
  const [year, month, d] = split(day);
  const index = year * 12 + month - 1 + count;
  const last = endOfMonth(Math.floor(index / 12), (index % 12) + 1);
  return day === endOfMonth(year, month) || d > split(last)[2] ? last : `${last.slice(0, 8)}${pad(d)}`;
}
