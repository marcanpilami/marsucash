<script lang="ts">
  import type { Fraction } from '../../core/fraction.ts';
  import { toNumber } from '../../core/fraction.ts';
  import { formatMoney, formatPercent, t } from '../../i18n/index.ts';
  import Chart from '../../ui/Chart.svelte';
  import type { Colors } from '../../ui/colors.ts';

  export interface PieItem {
    readonly id: string;
    readonly name: string;
    readonly color: keyof Colors;
    readonly total: Fraction;
  }
  interface Props {
    label: string;
    items: readonly PieItem[];
    active: string | null;
  }
  let { label, items, active = $bindable() }: Props = $props();

  const total = $derived(items.reduce((x, i) => x + toNumber(i.total), 0));
  const current = $derived(items.find((i) => i.id === active));

  const option = $derived((colors: Colors) => ({
    tooltip: { show: false },
    series: [{
      type: 'pie',
      radius: ['58%', '92%'],
      label: { show: false },
      labelLine: { show: false },
      itemStyle: { borderColor: colors.surface, borderWidth: 2 },
      emphasis: { focus: 'self', scaleSize: 6 },
      blur: { itemStyle: { opacity: 0.25 } },
      data: items.map((i) => ({ name: i.id, value: toNumber(i.total), itemStyle: { color: colors[i.color] } })),
    }],
  }));
</script>

<div class="pie">
  <Chart {label} {option} height={260} activeIs="item" {active} onactive={(id) => (active = id)} />
  <p>
    {#if current}
      {current.name}<br />
      <strong>{formatMoney(current.total)}</strong><br />
      <span class="soft">{formatPercent(toNumber(current.total) / total)}</span>
    {:else}
      <span class="soft">{t('operations.pieHint')}</span>
    {/if}
  </p>
</div>

<style>
  .pie { position: relative; }
  p {
    position: absolute;
    top: 50%;
    left: 50%;
    width: 130px;
    transform: translate(-50%, -50%);
    text-align: center;
    overflow-wrap: anywhere;
    pointer-events: none;
  }
</style>
