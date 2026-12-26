<script lang="ts">
  import type { Granularity } from '../core/calendar.ts';
  import { toNumber } from '../core/fraction.ts';
  import { formatChange, t } from '../i18n/index.ts';
  import Chart from './Chart.svelte';
  import type { Colors } from './colors.ts';
  import { barStyle, netDots, periodFrame, periodName } from './period-axis.ts';
  import { tone } from './tone.ts';
  import type { PeriodFlows } from '../reports/treasury/flows.ts';

  interface Props {
    title: string;
    hint: string;
    /** Shows the net flow in large. */
    hero?: boolean;
    flows: readonly PeriodFlows[];
    granularity: Granularity;
    /** May be shared with another graph. */
    selectedKey: string;
  }
  let { title, hint, hero = false, flows, granularity, selectedKey = $bindable() }: Props = $props();

  let active = $state<string | null>(null);
  const periods = $derived(flows.map((f) => f.period));
  // A finger never "leaves" a bar: forget it when the periods change.
  $effect(() => {
    void periods;
    active = null;
  });
  const selected = $derived.by(() => {
    const index = periods.findIndex((p) => p.key === selectedKey);
    return index < 0 ? periods.length - 1 : index;
  });
  const current = $derived(flows[selected]!);
  /** Less than a cent is only rounding. */
  const visible = (f: PeriodFlows) => toNumber(f.other) !== 0;
  const anyOther = $derived(flows.some(visible));

  const option = $derived((colors: Colors) => ({
    ...periodFrame(colors, periods, granularity),
    series: [
      { id: 'in', ...barStyle(colors, 'positive', periods.length), data: flows.map((f) => toNumber(f.inflow)) },
      { id: 'out', ...barStyle(colors, 'negative', periods.length), data: flows.map((f) => toNumber(f.outflow)) },
      netDots(colors, flows.map((f) => toNumber(f.net))),
    ],
  }));
</script>

<section class="card">
  {#if hero}
    <h2 class="soft">{title}</h2>
    <p class={['hero', tone(current.net)]}>{formatChange(current.net)}</p>
    <p>{periodName(current.period, granularity)}</p>
  {:else}
    <h2>{title} · {periodName(current.period, granularity)}</h2>
  {/if}
  <Chart
    label={title} {option} {selected} {active}
    onselect={(i) => (selectedKey = periods[i]?.key ?? '')}
    onactive={(id) => (active = id)}
  />
  <ul>
    <li class={{ active: active === 'in' }}>
      <span class="swatch" style:background="var(--positive)"></span>
      <span class="name">{t('flows.in')}</span><span class="amount">{formatChange(current.inflow)}</span>
    </li>
    <li class={{ active: active === 'out' }}>
      <span class="swatch" style:background="var(--negative)"></span>
      <span class="name">{t('flows.out')}</span><span class="amount">{formatChange(current.outflow)}</span>
    </li>
    <li class="net">
      <span class="swatch dot"></span>
      <span class="name">{t('flows.net')}</span><span class={['amount', tone(current.net)]}>{formatChange(current.net)}</span>
    </li>
    {#if visible(current)}
      <li class="soft">
        <span class="swatch"></span>
        <span class="name">{t('flows.other')}</span><span class="amount">{formatChange(current.other)}</span>
      </li>
    {/if}
  </ul>
  <p class="soft hint">{hint}</p>

  <details>
    <summary>{t('chart.table')}</summary>
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label={title} tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">{t('evolution.period')}</th>
            <th scope="col" class="amount">{t('flows.in')}</th>
            <th scope="col" class="amount">{t('flows.out')}</th>
            <th scope="col" class="amount">{t('flows.net')}</th>
            {#if anyOther}<th scope="col" class="amount">{t('flows.other')}</th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each flows.toReversed() as f (f.period.key)}
            <tr>
              <th scope="row">{periodName(f.period, granularity)}</th>
              <td class="amount">{formatChange(f.inflow)}</td>
              <td class="amount">{formatChange(f.outflow)}</td>
              <td class="amount"><strong>{formatChange(f.net)}</strong></td>
              {#if anyOther}<td class="amount">{formatChange(f.other)}</td>{/if}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</section>

<style>
  ul { margin: 0.5rem 0 0; padding: 0; }
  li { align-items: center; min-height: 40px; padding: 0 0.5rem; border-radius: 10px; }
  .active { background: var(--grid); font-weight: 600; }
  .net { border-top: 1px solid var(--ink); border-radius: 0; font-weight: 600; }
  .swatch { flex: none; width: 12px; height: 12px; border-radius: 3px; }
  .dot { width: 10px; height: 10px; margin: 1px; border-radius: 50%; background: var(--ink); }
  .hint { font-size: 0.8125rem; }
  .scroll { overflow-x: auto; }
  table { white-space: nowrap; }
</style>
