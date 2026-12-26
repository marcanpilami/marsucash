<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatMonth, t } from '../../i18n/index.ts';
  import { periodName } from '../../ui/period-axis.ts';
  import Expenses from './Expenses.svelte';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  /** Latest first, up to the report date. */
  const months = $derived(ledger.calendar.allPeriods(asOf, 'month').reverse());
  const years = $derived([...new Set(months.map((m) => m.key.slice(0, 4)))]);

  // The choice only holds for the report date it was made with: another date starts from its own last month.
  let chosen = $state.raw<{ asOf: Day; key: string }>();
  const wanted = $derived(chosen?.asOf === asOf ? chosen.key : ledger.calendar.lastComplete(asOf, 'month').key);
  const index = $derived(Math.max(0, months.findIndex((m) => m.key === wanted)));
  const month = $derived(months[index]!);

  const choose = (key: string) => (chosen = { asOf, key });
</script>

<div role="group" aria-label={t('expenses.month')}>
  <button aria-label={t('expenses.previousMonth')} disabled={index === months.length - 1} onclick={() => choose(months[index + 1]!.key)}>‹</button>
  <select aria-label={t('expenses.month')} bind:value={() => month.key, choose}>
    {#each years as year (year)}
      <optgroup label={year}>
        {#each months.filter((m) => m.key.startsWith(year)) as m (m.key)}
          <option value={m.key}>{m.running ? periodName(m, 'month') : formatMonth(m.key)}</option>
        {/each}
      </optgroup>
    {/each}
  </select>
  <button aria-label={t('expenses.nextMonth')} disabled={index === 0} onclick={() => choose(months[index - 1]!.key)}>›</button>
</div>

<Expenses {ledger} period={month} granularity="month" />

<style>
  div { display: flex; gap: 0.5rem; }
  button { flex: none; width: 52px; padding: 0; font-size: 1.5rem; line-height: 1; }
  button:disabled { opacity: 0.35; cursor: default; }
  select { flex: 1; min-width: 0; border: 1px solid var(--border); text-align: center; text-align-last: center; }
</style>
