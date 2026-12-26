<script lang="ts">
  import type { Granularity } from '../../core/calendar.ts';
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { t } from '../../i18n/index.ts';
  import Segmented from '../../ui/Segmented.svelte';
  import type { Kind } from './compute.ts';
  import MonthView from './MonthView.svelte';
  import YearView from './YearView.svelte';

  const { ledger, asOf, kind = 'expense' }: { ledger: Ledger; asOf: Day; kind?: Kind } = $props();

  /** Remembered, and shared by income and expenses. */
  const SCOPE_KEY = 'operations.scope';
  let scope = $state<Granularity>(localStorage.getItem(SCOPE_KEY) === 'year' ? 'year' : 'month');
  $effect(() => localStorage.setItem(SCOPE_KEY, scope));
</script>

<Segmented
  label={t('operations.scope')}
  options={[{ value: 'month', label: t('operations.scope.month') }, { value: 'year', label: t('operations.scope.year') }]}
  bind:value={scope}
/>
{#if scope === 'month'}<MonthView {ledger} {asOf} {kind} />{:else}<YearView {ledger} {asOf} {kind} />{/if}
