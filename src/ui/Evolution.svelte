<script lang="ts" module>
  import type { Fraction } from '../core/fraction.ts';

  export interface EvolutionSeries {
    readonly id: string;
    readonly name: string;
    /** 1 to 8, or null for "others". Always the same for a given series. */
    readonly color: number | null;
    /** One per period. */
    readonly values: readonly Fraction[];
  }
</script>

<script lang="ts">
  import type { Granularity, Period } from '../core/calendar.ts';
  import { sum, toNumber } from '../core/fraction.ts';
  import {
    formatChange, formatDay, formatMoney, t,
  } from '../i18n/index.ts';
  import { changesOf } from '../reports/changes.ts';
  import Chart from './Chart.svelte';
  import type { Colors } from './colors.ts';
  import { barStyle, netDots, periodFrame, periodName } from './period-axis.ts';
  import { tone } from './tone.ts';

  interface Props {
    title: string;
    periods: readonly Period[];
    granularity: Granularity;
    series: readonly EvolutionSeries[];
    /** Draws the total as a line. Useful when some series are negative. */
    totalLine?: boolean;
    /** The first period is not shown: it is only the starting point of the changes. */
    baseline?: boolean;
    /** Amounts belong to their period, such as expenses, instead of being balances at its end. */
    flow?: boolean;
    /** Adds a second graph with the change of each series. */
    showChanges?: boolean;
    /** For a parent showing something else about the same series and period. */
    hidden?: ReadonlySet<string>;
    selectedKey?: string;
  }
  let {
    title, periods: allPeriods, granularity, series: allSeries, totalLine = false, baseline = false, flow = false, showChanges = false,
    hidden = $bindable(new Set()), selectedKey = $bindable(''),
  }: Props = $props();

  const skipped = $derived(baseline ? 1 : 0);
  const periods = $derived(allPeriods.slice(skipped));
  const series = $derived(allSeries.map((s) => ({ ...s, values: s.values.slice(skipped) })));

  let active = $state<string | null>(null);

  const visible = $derived(series.filter((s) => !hidden.has(s.id)));
  const totals = $derived(periods.map((_, i) => sum(visible.map((s) => s.values[i]!))));
  // A finger never "leaves" a bar: forget it when the periods change.
  $effect(() => {
    void periods;
    active = null;
  });
  /** The latest period, unless another one is chosen. */
  const selected = $derived.by(() => {
    const index = periods.findIndex((p) => p.key === selectedKey);
    return index < 0 ? periods.length - 1 : index;
  });
  const changes = $derived(
    changesOf(allSeries.filter((s) => !hidden.has(s.id)).map((s) => s.values), allPeriods.length).slice(skipped),
  );
  const change = $derived(changes[selected]);
  const totalLabel = $derived(visible.length < series.length ? t('evolution.totalShown') : t('evolution.total'));

  const colorName = (s: EvolutionSeries) => (s.color === null ? 'axis' : (`series-${s.color}` as keyof Colors));

  function toggle(id: string) {
    const next = new Set(hidden);
    if (!next.delete(id)) next.add(id);
    hidden = next;
    active = null;
  }

  /** Change of a series over the selected period. Hidden series are not in `changes`. */
  function changeOf(index: number): string {
    const position = visible.indexOf(series[index]!);
    const value = change?.each[position];
    return value ? formatChange(value) : '–';
  }

  const bars = $derived((s: EvolutionSeries, data: number[], colors: Colors) => ({
    id: s.id, ...barStyle(colors, colorName(s), periods.length), data,
  }));

  const option = $derived((colors: Colors) => ({
    ...periodFrame(colors, periods, granularity),
    series: [
      ...visible.map((s) => bars(s, s.values.map((v) => toNumber(v)), colors)),
      ...(totalLine || visible.length === 0 ? [{
        id: 'total',
        type: 'line',
        silent: true,
        symbol: 'circle',
        symbolSize: 8,
        showSymbol: periods.length <= 12,
        data: totals.map((v) => toNumber(v)),
        lineStyle: { color: colors.ink, width: 2 },
        itemStyle: { color: colors.ink, borderColor: colors.surface, borderWidth: 2 },
        blur: { lineStyle: { opacity: 1 }, itemStyle: { opacity: 1 } },
      }] : []),
    ],
  }));

  const changeOption = $derived((colors: Colors) => ({
    ...periodFrame(colors, periods, granularity),
    series: [
      ...visible.map((s, k) => bars(s, changes.map((c) => (c ? toNumber(c.each[k]!) : 0)), colors)),
      netDots(colors, changes.map((c) => (c ? toNumber(c.net) : null))),
    ],
  }));
</script>

{#snippet legend(amountOf: (index: number) => string, total: string, name: string, dot: boolean)}
  <ul class="legend">
    {#each series as s, k (s.id)}
      <li>
        <button
          class={{ active: active === s.id, off: hidden.has(s.id) }}
          aria-pressed={!hidden.has(s.id)}
          onclick={() => toggle(s.id)}
          onpointerenter={(e) => { if (e.pointerType === 'mouse' && !hidden.has(s.id)) active = s.id; }}
          onpointerleave={(e) => { if (e.pointerType === 'mouse') active = null; }}
        >
          <span class="swatch" style:background="var(--{colorName(s)})"></span>
          <span class="name">{s.name}</span>
          <span class="amount">{amountOf(k)}</span>
        </button>
      </li>
    {/each}
    <li class="total">
      <span class={['swatch', { line: totalLine && !dot, dot }]}></span>
      <span class="name">{name}</span>
      <span class="amount">{total}</span>
    </li>
  </ul>
{/snippet}

<section class="card">
  <h2 class="soft">{title}</h2>
  <p class="hero">{formatMoney(totals[selected]!)}</p>
  <p>
    {flow ? periodName(periods[selected]!, granularity) : t('evolution.at', { day: formatDay(periods[selected]!.end) })}
    {#if !flow}
      {#if change}<br /><span class={tone(change.net)}>{t('evolution.change', { change: formatChange(change.net) })}</span>{:else}<br />&nbsp;{/if}
    {/if}
  </p>

  <Chart
    label={title} {option} {selected} {active}
    onselect={(i) => (selectedKey = periods[i]?.key ?? '')}
    onactive={(id) => (active = id)}
  />

  {@render legend((k) => formatMoney(series[k]!.values[selected]!), formatMoney(totals[selected]!), totalLabel, false)}
  <p class="soft hint">{t('evolution.hint')}</p>

  <details>
    <summary>{t('chart.table')}</summary>
    <!-- Focusable, so that it can be scrolled with a keyboard -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div class="scroll" role="region" aria-label={title} tabindex="0">
      <table>
        <thead>
          <tr>
            <th scope="col">{t('evolution.period')}</th>
            <th scope="col" class="amount">{totalLabel}</th>
            {#each visible as s (s.id)}<th scope="col" class="amount">{s.name}</th>{/each}
          </tr>
        </thead>
        <tbody>
          {#each periods.map((p, i) => ({ p, i })).reverse() as { p, i } (p.key)}
            <tr>
              <th scope="row">{periodName(p, granularity)}</th>
              <td class="amount"><strong>{formatMoney(totals[i]!)}</strong></td>
              {#each visible as s (s.id)}<td class="amount">{formatMoney(s.values[i]!)}</td>{/each}
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  </details>
</section>

{#if showChanges}
  <section class="card">
    <h2>{t('evolution.changes')} · {periodName(periods[selected]!, granularity)}</h2>
    {#if change}
      <dl>
        <div><dt>{t('evolution.up')}</dt><dd class={tone(change.up)}>{formatChange(change.up)}</dd></div>
        <div><dt>{t('evolution.down')}</dt><dd class={tone(change.down)}>{formatChange(change.down)}</dd></div>
        <div><dt>{t('evolution.net')}</dt><dd class={tone(change.net)}>{formatChange(change.net)}</dd></div>
      </dl>
    {:else}
      <p class="soft">{t('evolution.noChange')}</p>
    {/if}

    <Chart
      label={t('evolution.changes')} option={changeOption} {selected} {active}
      onselect={(i) => (selectedKey = periods[i]?.key ?? '')}
      onactive={(id) => (active = id)}
    />
    {@render legend(changeOf, change ? formatChange(change.net) : '–', t('evolution.net'), true)}

    <details>
      <summary>{t('chart.table')}</summary>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div class="scroll" role="region" aria-label={t('evolution.changes')} tabindex="0">
        <table>
          <thead>
            <tr>
              <th scope="col">{t('evolution.period')}</th>
              <th scope="col" class="amount">{t('evolution.up')}</th>
              <th scope="col" class="amount">{t('evolution.down')}</th>
              <th scope="col" class="amount">{t('evolution.net')}</th>
            </tr>
          </thead>
          <tbody>
            {#each periods.map((p, i) => ({ p, c: changes[i] })).reverse() as { p, c } (p.key)}
              <tr>
                <th scope="row">{periodName(p, granularity)}</th>
                <td class="amount">{c ? formatChange(c.up) : '–'}</td>
                <td class="amount">{c ? formatChange(c.down) : '–'}</td>
                <td class="amount"><strong>{c ? formatChange(c.net) : '–'}</strong></td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </details>
  </section>
{/if}

<style>
  .legend { margin: 0.5rem 0 0; padding: 0; }
  li { padding: 0; }
  li.total { align-items: center; min-height: 44px; padding: 0 0.5rem; border-top: 1px solid var(--ink); font-weight: 600; }
  button {
    display: flex;
    flex: 1;
    align-items: center;
    gap: 0.5rem;
    min-width: 0;
    padding: 0 0.5rem;
    border: 0;
    background: none;
    font-weight: 400;
    text-align: left;
  }
  .active { background: var(--grid); font-weight: 600; }
  .off { color: var(--ink-soft); text-decoration: line-through; }
  .off .swatch { opacity: 0.25; }
  .swatch { flex: none; width: 12px; height: 12px; border-radius: 3px; }
  .line { height: 2px; background: var(--ink); }
  .dot { width: 10px; height: 10px; margin: 1px; border-radius: 50%; background: var(--ink); }
  dl { display: flex; flex-wrap: wrap; gap: 0.25rem 1.25rem; margin: 0.5rem 0; }
  dt { color: var(--ink-soft); font-size: 0.8125rem; }
  dd { margin: 0; font-weight: 600; white-space: nowrap; }
  .hint { font-size: 0.8125rem; }
  .scroll { overflow-x: auto; }
  table { white-space: nowrap; }
</style>
