import { addDays, addMonths } from '../../core/dates.ts';
import type { Fraction } from '../../core/fraction.ts';
import { toNumber } from '../../core/fraction.ts';
import type { Ledger } from '../../core/ledger.ts';
import { formatDay, formatMonth, formatMonthInitial, t } from '../../i18n/index.ts';
import type { BudgetLine, BudgetPeriod, Section } from './compute.ts';

const isMonth = ({ start, end }: BudgetPeriod) => start.endsWith('-01') && addDays(addMonths(start, 1), -1) === end;

/** Budgets are usually monthly, but GnuCash allows any length. */
export const periodTitle = (p: BudgetPeriod): string =>
  isMonth(p) ? formatMonth(p.start.slice(0, 7)) : `${formatDay(p.start)} – ${formatDay(p.end)}`;
export const periodInitial = (p: BudgetPeriod, index: number): string =>
  isMonth(p) ? formatMonthInitial(p.start.slice(0, 7)) : String(index + 1);

/** Without the top-level account, which only repeats the section. */
export function lineName(ledger: Ledger, { account, remainder }: BudgetLine): string {
  const path = ledger.path(account);
  const name = (path.length > 1 ? path.slice(1) : path).map((a) => a.name).join(' › ');
  return remainder ? t('budget.remainder', { name }) : name;
}

/** Whether a gap is welcome. Loans and savings are only estimates: their gaps are neither good nor bad. */
export function verdict(section: Section, gap: Fraction): 'good' | 'bad' | 'neutral' {
  if (gap.n === 0n || section === 'loan' || section === 'saving') return 'neutral';
  return gap.n > 0n === (section === 'income') ? 'good' : 'bad';
}
export const textClass = { good: 'up', bad: 'down', neutral: 'soft' } as const;
export const fill = { good: 'var(--positive)', bad: 'var(--negative)', neutral: 'var(--ink-soft)' } as const;

export const ratio = (part: Fraction, total: Fraction): number => toNumber(part) / toNumber(total);
