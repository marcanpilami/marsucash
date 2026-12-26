<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { t } from '../../i18n/index.ts';
  import Flows from '../../ui/Flows.svelte';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import RangePicker from '../../ui/RangePicker.svelte';
  import type { Range } from '../periods.ts';
  import { granularityOf, periodsIn } from '../periods.ts';
  import { computeGlobalFlows } from './compute.ts';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  let range = $state<Range>('year');
  let selectedKey = $state('');
  const result = $derived(computeGlobalFlows(ledger, periodsIn(ledger, range, asOf)));
</script>

<RangePicker bind:range />
<MissingPrices missing={result.missing} />
<Flows
  title={t('globalFlows.title')} hint={t('globalFlows.hint')} hero
  flows={result.flows} granularity={granularityOf(range)} bind:selectedKey
/>
