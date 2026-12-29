import type { Granularity, Period } from '../core/calendar.ts';
import type { Day } from '../core/dates.ts';
import type { Fraction } from '../core/fraction.ts';
import { toNumber } from '../core/fraction.ts';
import { fr } from './fr.ts';

export type MessageKey = keyof typeof fr;
export type Messages = Record<MessageKey, string>;

/** To add English: create en.ts exporting `en: Messages`, and list it here. */
const languages: Record<string, Messages> = { fr };

const locale = 'fr';
const messages = languages[locale]!;

export function t(key: MessageKey, values: Record<string, string> = {}): string {
  return messages[key].replace(/\{(\w+)\}/g, (all, name: string) => values[name] ?? all);
}

const euros = { style: 'currency', currency: 'EUR' } as const;
const moneyFormat = new Intl.NumberFormat(locale, euros);
const changeFormat = new Intl.NumberFormat(locale, { ...euros, signDisplay: 'exceptZero' });
const wholeFormat = new Intl.NumberFormat(locale, { ...euros, maximumFractionDigits: 0 });
const wholeChangeFormat = new Intl.NumberFormat(locale, { ...euros, maximumFractionDigits: 0, signDisplay: 'exceptZero' });
const compactFormat = new Intl.NumberFormat(locale, { ...euros, notation: 'compact', maximumFractionDigits: 1 });
const percentFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 });
const rateFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 });
const percentChangeFormat = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1, signDisplay: 'exceptZero' });
/** Shares of funds are often quoted with four decimals. */
const priceFormat = new Intl.NumberFormat(locale, { ...euros, maximumFractionDigits: 4 });
const quantityFormat = new Intl.NumberFormat(locale, { maximumFractionDigits: 6 });

export const formatMoney = (amount: Fraction): string => moneyFormat.format(toNumber(amount));
/** With an explicit sign. */
export const formatChange = (amount: Fraction): string => changeFormat.format(toNumber(amount));
/** Without cents, to compare amounts at a glance. */
export const formatWhole = (amount: Fraction): string => wholeFormat.format(toNumber(amount, 0));
export const formatWholeChange = (amount: Fraction): string => wholeChangeFormat.format(toNumber(amount, 0));
export const formatPercent = (ratio: number): string => percentFormat.format(ratio);
export const formatPercentChange = (ratio: number): string => percentChangeFormat.format(ratio);
/** With decimals, for small rates. */
export const formatRate = (ratio: number): string => rateFormat.format(ratio);
/** Price of one share. */
export const formatPrice = (amount: Fraction): string => priceFormat.format(toNumber(amount, 4));
export const formatQuantity = (quantity: Fraction): string => quantityFormat.format(toNumber(quantity, 6));
/** For chart axes. */
export const formatCompact = (amount: number): string => compactFormat.format(amount);

/** A balance in the commodity of its account: "860,00 £GB" or "10 AIR". */
export function formatBalance(balance: Fraction, commodity: string): string {
  const [space, code = ''] = commodity.split('::');
  return space === 'CURRENCY'
    ? new Intl.NumberFormat(locale, { style: 'currency', currency: code }).format(toNumber(balance))
    : `${quantityFormat.format(toNumber(balance, 6))} ${code}`;
}

const utc = (day: string) => new Date(`${day}T00:00:00Z`);
const dayFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' });
const monthFormat = new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const initialFormat = new Intl.DateTimeFormat(locale, { month: 'narrow', timeZone: 'UTC' });
const instantFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' });

/** Intl writes "1 janv.", where French wants "1er janv.". */
export const formatDay = (day: Day): string => {
  const text = dayFormat.format(utc(day));
  return locale === 'fr' ? text.replace(/^1 /, '1er ') : text;
};
/** From a period key: "2026-03" gives "mars 2026". */
export const formatMonth = (key: string): string => monthFormat.format(utc(`${key}-01`));
export const formatPeriod = ({ label }: Period, granularity: Granularity): string =>
  granularity === 'month' ? formatMonth(label) : t('period.year', { label });
export const formatMonthInitial = (key: string): string => initialFormat.format(utc(`${key}-01`));
export const formatInstant = (time: number): string => instantFormat.format(time);
