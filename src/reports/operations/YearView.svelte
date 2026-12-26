<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import type { Kind } from './compute.ts';
  import { monthsOfYear } from './compute.ts';
  import Operations from './Operations.svelte';

  const { ledger, asOf, kind }: { ledger: Ledger; asOf: Day; kind: Kind } = $props();
</script>

<Operations
  {ledger} {kind} period={ledger.calendar.current(asOf, 'year')} granularity="year"
  months={monthsOfYear(ledger, asOf)} firstMonth={ledger.calendar.lastComplete(asOf, 'month').key}
/>
