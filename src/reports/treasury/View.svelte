<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { t } from '../../i18n/index.ts';
  import type { EvolutionSeries } from '../../ui/Evolution.svelte';
  import Evolution from '../../ui/Evolution.svelte';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import RangePicker from '../../ui/RangePicker.svelte';
  import type { Range } from '../periods.ts';
  import { granularityOf, periodsIn, withBaseline } from '../periods.ts';
  import Flows from '../../ui/Flows.svelte';
  import { computeFlows } from './flows.ts';
  import { breakDown, computeTreasury, mainAccounts } from './compute.ts';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  let range = $state<Range>('year');
  const shown = $derived(withBaseline(ledger, periodsIn(ledger, range, asOf), range));
  const table = $derived(computeTreasury(ledger, shown.periods));
  const preferred = $derived(mainAccounts(ledger));
  const breakdown = $derived(breakDown(table, preferred));

  // Shared by both graphs
  let hidden = $state.raw<ReadonlySet<string>>(new Set());
  let selectedKey = $state('');
  const flows = $derived(computeFlows(
    ledger,
    ledger.accountsOfType('BANK').filter((a) => !hidden.has(breakdown.colors.has(a) ? a.id : 'others')),
    shown.periods.slice(shown.baseline ? 1 : 0),
  ));
  const series = $derived.by((): EvolutionSeries[] => {
    const { main, others, colors } = breakdown;
    return [
      ...main.map(({ account, values }) => ({
        id: account.id, name: account.name, color: colors.get(account)!, values,
      })),
      ...(others ? [{ id: 'others', name: t('evolution.others'), color: null, values: others }] : []),
    ];
  });
</script>

<RangePicker bind:range />
<MissingPrices missing={table.missing} />
<Evolution
  title={t('report.treasury')} periods={shown.periods} baseline={shown.baseline} granularity={granularityOf(range)} {series}
  bind:hidden bind:selectedKey
/>
<Flows
  title={t('flows.title')} hint={t('flows.hint')}
  {flows} granularity={granularityOf(range)} bind:selectedKey
/>
