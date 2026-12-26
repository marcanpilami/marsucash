<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatMonth, t } from '../../i18n/index.ts';
  import Stepper from '../../ui/Stepper.svelte';
  import { periodName } from '../../ui/period-axis.ts';
  import type { Kind } from './compute.ts';
  import Operations from './Operations.svelte';

  const { ledger, asOf, kind }: { ledger: Ledger; asOf: Day; kind: Kind } = $props();

  /** Latest first, up to the report date. */
  const months = $derived(ledger.calendar.allPeriods(asOf, 'month').reverse());

  // The choice only holds for the report date it was made with: another date starts from its own last month.
  let chosen = $state.raw<{ asOf: Day; key: string }>();
  const wanted = $derived(chosen?.asOf === asOf ? chosen.key : ledger.calendar.lastComplete(asOf, 'month').key);
  const month = $derived(months.find((m) => m.key === wanted) ?? months[0]!);
</script>

<Stepper
  label={t('operations.month')}
  previous={t('operations.previousMonth')}
  next={t('operations.nextMonth')}
  options={months.map((m) => ({ key: m.key, group: m.key.slice(0, 4), label: m.running ? periodName(m, 'month') : formatMonth(m.key) }))}
  value={month.key}
  onchoose={(key) => (chosen = { asOf, key })}
/>

<Operations {ledger} {kind} period={month} title={formatMonth(month.key)} />
