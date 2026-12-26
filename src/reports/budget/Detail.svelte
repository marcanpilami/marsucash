<script lang="ts">
  import { toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatCompact, formatDay, formatMoney, formatWhole, formatWholeChange, t } from '../../i18n/index.ts';
  import type { BudgetLine, BudgetReport } from './compute.ts';
  import { figures, progress } from './compute.ts';
  import { fill, lineName, periodInitial, periodTitle, textClass, verdict } from './labels.ts';
  import Progress from './Progress.svelte';

  interface Props {
    ledger: Ledger;
    report: BudgetReport;
    line: BudgetLine;
    /** Index of the period shown. */
    selected: number;
    /** Index of the last period started. */
    last: number;
    onselect: (index: number) => void;
    onback: () => void;
  }
  const { ledger, report, line, selected, last, onselect, onback }: Props = $props();

  const soFar = $derived(figures([line], 0, selected));
  const now = $derived(figures([line], selected, selected));
  const year = $derived(progress([line], selected));
  const period = $derived(report.periods[selected]!);
  const classOf = (gap: typeof now.gap) => textClass[verdict(line.section, gap)];

  const columns = $derived(report.periods.map((p, i) => {
    const { planned, actual, gap } = figures([line], i, i);
    const within = Math.max(0, toNumber(planned));
    return { p, planned: toNumber(planned), actual: toNumber(actual), within, gap, text: [planned, actual].map(formatWhole) };
  }));
  const top = $derived(Math.max(1, ...columns.flatMap((c) => [c.planned, c.actual])) * 1.05);
  const bottom = $derived(Math.min(0, ...columns.flatMap((c) => [c.planned, c.actual])));
  /** Round amounts, three or so. */
  const ticks = $derived.by(() => {
    const raw = (top - bottom) / 3;
    const power = 10 ** Math.floor(Math.log10(raw));
    const step = [1, 2, 5, 10].find((m) => m * power >= raw)! * power;
    const first = Math.ceil(bottom / step);
    return Array.from({ length: Math.floor(top / step) - first + 1 }, (_, i) => (first + i) * step);
  });
  const at = (amount: number) => ((amount - bottom) / (top - bottom)) * 100;
  const box = (from: number, to: number) => `bottom:${at(Math.min(from, to))}%;height:${Math.abs(at(to) - at(from))}%`;

  const accountName = (id: string) => ledger.book.accounts.find((a) => a.id === id)?.name ?? '';
</script>

<button class="back" onclick={onback}>‹ {t('budget.back')}</button>

<section class="card">
  <h2>{lineName(ledger, line)}</h2>
  <p class={['hero', classOf(soFar.gap)]}>{formatWholeChange(soFar.gap)}</p>
  <p class="soft">{t('budget.gapAt', { period: periodTitle(period), actual: formatWhole(soFar.actual), planned: formatWhole(soFar.planned) })}</p>
  {#if year}
    <div class="year">
      <Progress lines={[line]} to={selected} />
      <p class="soft">{year.remaining.n >= 0n
        ? t('budget.remaining', { amount: formatWhole(year.remaining) })
        : t('budget.exceeded', { amount: formatWhole({ n: -year.remaining.n, d: year.remaining.d }) })}</p>
    </div>
  {/if}
</section>

<section class="card">
  <h2>{t('budget.chart')}</h2>
  <div class="chart">
    {#each ticks as tick (tick)}
      <span class="grid" style:bottom="{at(tick)}%"><small class="soft">{formatCompact(tick)}</small></span>
    {/each}
    <div class="columns">
      {#each columns as { p, planned, actual, within, gap, text }, i (p.key)}
        <button
          class={{ selected: i === selected }}
          disabled={i > last}
          aria-pressed={i === selected}
          aria-label="{periodTitle(p)} : {t('budget.ofPlanned', { actual: text[1]!, planned: text[0]! })}"
          onclick={() => onselect(i)}
        >
          <span class="base" style={box(0, Math.min(within, actual))}></span>
          {#if actual > within}<span class="beyond" style="{box(within, actual)};background:{fill[verdict(line.section, gap)]}"></span>{/if}
          <span class="mark" style:bottom="{at(planned)}%"></span>
        </button>
      {/each}
    </div>
  </div>
  <div class="initials soft" aria-hidden="true">
    {#each report.periods as p, i (p.key)}<span class={{ current: i === selected }}>{periodInitial(p, i)}</span>{/each}
  </div>
  <p class="soft legend">
    <span><i class="dash"></i>{t('budget.planned')}</span>
    <span><i style:background="var(--axis)"></i>{t('budget.actual')}</span>
    <span><i style:background={fill[line.section === 'expense' ? 'bad' : line.section === 'income' ? 'good' : 'neutral']}></i>{t('budget.beyond')}</span>
  </p>
  <p class="soft hint">{t('budget.chartHint')}</p>
</section>

<section class="card">
  <h2 class="head"><span class="name">{periodTitle(period)}</span><span class={classOf(now.gap)}>{formatWholeChange(now.gap)}</span></h2>
  <p class="soft">{t('budget.ofPlanned', { actual: formatWhole(now.actual), planned: formatWhole(now.planned) })}</p>
  <ul>
    {#each line.entries[selected]!.toReversed() as { transaction, split, amount } (split)}
      <li>
        <span class="name">
          {transaction.description || split.memo || t('operations.noDescription')}<br />
          <small class="soft">{formatDay(transaction.date)}{split.accountId === line.account.id ? '' : ` · ${accountName(split.accountId)}`}</small>
        </span>
        <span class="amount">{formatMoney(amount)}</span>
      </li>
    {:else}
      <li class="soft">{t('budget.noEntries')}</li>
    {/each}
  </ul>
</section>

<style>
  .back { justify-self: start; }
  .year { margin-top: 1rem; }
  .year p, .legend, .hint { font-size: 0.8125rem; }
  .chart { position: relative; height: 190px; margin: 1rem 0 0; }
  .grid { position: absolute; right: 0; left: 0; border-top: 1px solid var(--grid); }
  .grid small { position: absolute; bottom: 1px; font-size: 0.6875rem; }
  .columns { position: absolute; inset: 0 0 0 2.75rem; display: flex; }
  .columns button { position: relative; flex: 1; min-width: 0; min-height: 0; padding: 0; border: 0; border-radius: 6px; background: none; }
  .columns button.selected { background: color-mix(in srgb, var(--grid) 65%, transparent); }
  .columns button:disabled { cursor: default; }
  .base, .beyond { position: absolute; right: 17%; left: 17%; }
  .base { background: var(--axis); }
  .beyond { border-bottom: 2px solid var(--surface); border-radius: 3px 3px 0 0; }
  .mark { position: absolute; right: 4%; left: 4%; height: 2px; margin-bottom: -1px; background: var(--ink); }
  .initials { display: flex; margin: 0.25rem 0 0.5rem 2.75rem; font-size: 0.75rem; }
  .initials span { flex: 1; min-width: 0; text-align: center; }
  .initials .current { color: var(--ink); font-weight: 700; }
  .legend { display: flex; flex-wrap: wrap; gap: 0.25rem 1rem; }
  .legend i { display: inline-block; width: 12px; height: 12px; margin-right: 0.35rem; border-radius: 3px; vertical-align: -1px; }
  .legend .dash { height: 2px; border-radius: 0; background: var(--ink); vertical-align: 4px; }
  .head { display: flex; gap: 0.5rem; }
  ul { margin-top: 0.5rem; padding: 0; }
  li + li { border-top: 1px solid var(--grid); }
</style>
