<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import Expenses from './Expenses.svelte';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();
</script>

<Expenses {ledger} period={ledger.calendar.lastComplete(asOf, 'month')} granularity="month" />
