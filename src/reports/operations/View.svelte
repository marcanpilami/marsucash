<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatPeriod, t } from '../../i18n/index.ts';
  import Segmented from '../../ui/Segmented.svelte';
  import type { Kind } from './compute.ts';
  import { historyByYear, yearByMonth } from './compute.ts';
  import MonthView from './MonthView.svelte';
  import Operations from './Operations.svelte';

  const { ledger, asOf, kind = 'expense' }: { ledger: Ledger; asOf: Day; kind?: Kind } = $props();

  const SCOPES = ['month', 'year', 'history'] as const;
  /** Remembered, and shared by income and expenses. */
  const SCOPE_KEY = 'operations.scope';
  let scope = $state(SCOPES.find((s) => s === localStorage.getItem(SCOPE_KEY)) ?? 'month');
  $effect(() => localStorage.setItem(SCOPE_KEY, scope));

  const year = $derived(yearByMonth(ledger, asOf));
</script>

<Segmented
  label={t('operations.scope')}
  options={SCOPES.map((value) => ({ value, label: t(`operations.scope.${value}`) }))}
  bind:value={scope}
/>
{#if scope === 'month'}
  <MonthView {ledger} {asOf} {kind} />
{:else if scope === 'year'}
  <Operations {ledger} {kind} {...year} title={formatPeriod(year.period, 'year')} />
{:else}
  <Operations {ledger} {kind} {...historyByYear(ledger, asOf)} title={t('operations.history')} />
{/if}
