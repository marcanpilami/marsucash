import type { Component } from 'svelte';
import type { Day } from '../core/dates.ts';
import type { Ledger } from '../core/ledger.ts';
import type { MessageKey } from '../i18n/index.ts';
import Budget from './budget/View.svelte';
import MonthExpenses from './expenses/MonthView.svelte';
import YearExpenses from './expenses/YearView.svelte';
import Overview from './overview/View.svelte';
import Treasury from './treasury/View.svelte';
import Valuation from './valuation/View.svelte';

export interface Report {
  /** Used in the address: "#/treasury". */
  readonly id: string;
  readonly title: MessageKey;
  readonly View: Component<{ ledger: Ledger; asOf: Day }>;
}

/** In the order of the navigation. The app opens on the first one. */
export const reports: readonly Report[] = [
  { id: 'overview', title: 'report.overview', View: Overview },
  { id: 'treasury', title: 'report.treasury', View: Treasury },
  { id: 'valuation', title: 'report.valuation', View: Valuation },
  { id: 'budget', title: 'report.budget', View: Budget },
  { id: 'month-expenses', title: 'report.monthExpenses', View: MonthExpenses },
  { id: 'year-expenses', title: 'report.yearExpenses', View: YearExpenses },
];
