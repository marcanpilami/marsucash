<script lang="ts">
  import { toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatPercent, formatWhole, formatWholeChange, t } from '../../i18n/index.ts';
  import type { BudgetLine, LineFigures } from './compute.ts';
  import { progress } from './compute.ts';
  import { fill, lineName, ratio, textClass, verdict } from './labels.ts';

  interface Props {
    ledger: Ledger;
    items: readonly LineFigures[];
    /** Index of the last period counted. */
    to: number;
    /** Amount drawn over the full width, so that lists can be compared. */
    scale: number;
    onopen: (line: BudgetLine) => void;
  }
  const { ledger, items, to, scale, onopen }: Props = $props();

  const rows = $derived(items.map((item) => {
    const p = progress([item.line], to);
    const planned = Math.max(0, toNumber(item.planned));
    const actual = Math.max(0, toNumber(item.actual));
    const share = (amount: number) => `${scale > 0 ? Math.min(100, (amount / scale) * 100) : 0}%`;
    return {
      ...item,
      judged: verdict(item.line.section, item.gap),
      year: p && ratio(p.actual, p.total),
      base: share(Math.min(planned, actual)),
      beyond: actual > planned ? share(actual - planned) : undefined,
      mark: share(planned),
    };
  }));
</script>

{#each rows as { line, gap, planned, actual, judged, year, base, beyond, mark } (line)}
  <button onclick={() => onopen(line)}>
    <span class="line">
      <span class="name">{lineName(ledger, line)}</span>
      <strong class={['amount', textClass[judged]]}>{formatWholeChange(gap)}</strong>
    </span>
    <span class="track" aria-hidden="true">
      <span class="base" style:width={base}></span>
      {#if beyond}<span class="beyond" style:left={base} style:width={beyond} style:background={fill[judged]}></span>{/if}
      {#if planned.n > 0n}<span class="tick" style:left={mark}></span>{/if}
    </span>
    <span class="line soft">
      <span class="name">{planned.n === 0n
        ? t('budget.notPlanned', { actual: formatWhole(actual) })
        : t('budget.ofPlanned', { actual: formatWhole(actual), planned: formatWhole(planned) })}</span>
      {#if year !== undefined}<span class={{ down: year > 1 && line.section === 'expense' }}>{t('budget.lineYear', { percent: formatPercent(year) })}</span>{/if}
    </span>
  </button>
{/each}

<style>
  button { display: block; width: 100%; padding: 0.6rem 0; border: 0; border-top: 1px solid var(--grid); border-radius: 0; background: none; font-weight: 400; text-align: left; }
  .line { display: flex; gap: 0.5rem; }
  .soft { font-size: 0.8125rem; }
  .track { position: relative; display: block; height: 8px; margin: 0.45rem 0 0.4rem; }
  .track span { position: absolute; top: 0; height: 100%; }
  .base { background: var(--axis); }
  .beyond { border-left: 2px solid var(--surface); border-radius: 0 4px 4px 0; }
  .track .tick { top: -4px; width: 2px; height: 16px; margin-left: -1px; background: var(--ink); }
</style>
