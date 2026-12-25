<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import { isZero } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { t } from '../../i18n/index.ts';
  import type { EvolutionSeries } from '../../ui/Evolution.svelte';
  import Evolution from '../../ui/Evolution.svelte';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import RangePicker from '../../ui/RangePicker.svelte';
  import type { Range } from '../periods.ts';
  import { granularityOf, periodsIn, withBaseline } from '../periods.ts';
  import type { Category } from './compute.ts';
  import { CATEGORIES, computeValuation } from './compute.ts';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  /** In stacking order, these colors were checked for color-blind readers. */
  const COLORS: Record<Category, number> = { bank: 1, investments: 2, property: 3, otherAssets: 4, liabilities: 8 };

  let range = $state<Range>('year');
  const shown = $derived(withBaseline(ledger, periodsIn(ledger, range, asOf), range));
  const valuation = $derived(computeValuation(ledger, shown.periods));
  const series = $derived(
    CATEGORIES.map((c): EvolutionSeries => ({
      id: c, name: t(`category.${c}`), color: COLORS[c], values: valuation.categories[c].totals,
    })).filter((s) => !s.values.every(isZero)),
  );
  const missing = $derived(CATEGORIES.flatMap((c) => valuation.categories[c].missing));
</script>

<RangePicker bind:range />
<MissingPrices {missing} />
<Evolution
  title={t('overview.net')} periods={shown.periods} baseline={shown.baseline} granularity={granularityOf(range)}
  {series} totalLine showChanges
/>
