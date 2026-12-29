import type { Component } from 'svelte';
import type { Day } from '../core/dates.ts';
import type { Ledger } from '../core/ledger.ts';
import type { MessageKey } from '../i18n/index.ts';
import Budget from './budget/View.svelte';
import Flows from './flows/View.svelte';
import type { Kind } from './operations/compute.ts';
import Operations from './operations/View.svelte';
import Overview from './overview/View.svelte';
import Portfolio from './portfolio/View.svelte';
import Treasury from './treasury/View.svelte';
import Valuation from './valuation/View.svelte';

export interface Report {
  /** Used in the address: "#/treasury". */
  readonly id: string;
  readonly title: MessageKey;
  readonly View: Component<{ ledger: Ledger; asOf: Day; kind?: Kind }>;
  /** For a view shared by income and expenses. */
  readonly kind?: Kind;
}

/** In the order of the navigation. The app opens on the first one. */
export const reports: readonly Report[] = [
  { id: 'overview', title: 'report.overview', View: Overview },
  { id: 'treasury', title: 'report.treasury', View: Treasury },
  { id: 'valuation', title: 'report.valuation', View: Valuation },
  { id: 'portfolio', title: 'report.portfolio', View: Portfolio },
  { id: 'flows', title: 'report.flows', View: Flows },
  { id: 'budget', title: 'report.budget', View: Budget },
  { id: 'expenses', title: 'report.expenses', View: Operations, kind: 'expense' },
  { id: 'income', title: 'report.income', View: Operations, kind: 'income' },
];
