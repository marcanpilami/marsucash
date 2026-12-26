<script lang="ts">
  import { ZERO, sub, toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatPercent, formatWholeChange, t } from '../../i18n/index.ts';
  import type { BudgetLine, BudgetPeriod, LineFigures } from './compute.ts';
  import { progress } from './compute.ts';
  import { fill, lineName, periodInitial, ratio, textClass, verdict } from './labels.ts';

  interface Props {
    ledger: Ledger;
    periods: readonly BudgetPeriod[];
    items: readonly LineFigures[];
    to: number;
    onopen: (line: BudgetLine) => void;
  }
  const { ledger, periods, items, to, onopen }: Props = $props();

  const rows = $derived(items.map((item) => {
    const p = progress([item.line], to);
    return {
      ...item,
      year: p && ratio(p.actual, p.total),
      gaps: periods.map((p, i) => {
        const gap = i <= to ? sub(item.line.actual[i]!, item.line.planned[i]!) : ZERO;
        return { key: p.key, value: toNumber(gap, 0), color: fill[verdict(item.line.section, gap)] };
      }),
    };
  }));
  /** The full height is not the largest gap: a single exceptional one would flatten all the others. */
  const full = $derived.by(() => {
    const sizes = rows.flatMap((r) => r.gaps.map((g) => Math.abs(g.value))).filter((v) => v > 0).sort((a, b) => a - b);
    return sizes[Math.floor((sizes.length - 1) * 0.9)] ?? 1;
  });
  const height = (gap: number) => `${Math.min(1, Math.sqrt(Math.abs(gap) / full)) * 100}%`;
</script>

<div class="row initials soft" aria-hidden="true">
  <span class="bars">{#each periods as p, i (p.key)}<span>{periodInitial(p, i)}</span>{/each}</span>
  <span class="share">{t('budget.year')}</span>
</div>
{#each rows as { line, gap, year, gaps } (line)}
  <button onclick={() => onopen(line)}>
    <span class="row">
      <span class="name">{lineName(ledger, line)}</span>
      <strong class={['amount', textClass[verdict(line.section, gap)]]}>{formatWholeChange(gap)}</strong>
    </span>
    <span class="row">
      <span class="bars" aria-hidden="true">
        {#each gaps as { key, value, color } (key)}
          <span class="slot">
            <span class="half up">{#if value > 0}<span class="bar" style:height={height(value)} style:background={color}></span>{/if}</span>
            <span class="half">{#if value < 0}<span class="bar" style:height={height(value)} style:background={color}></span>{/if}</span>
          </span>
        {/each}
      </span>
      <span class={['share', year !== undefined && year > 1 && line.section === 'expense' ? 'down' : 'soft']}>{year === undefined ? '–' : formatPercent(year)}</span>
    </span>
  </button>
{/each}

<style>
  button { display: block; width: 100%; padding: 0.5rem 0; border: 0; border-top: 1px solid var(--grid); border-radius: 0; background: none; font-weight: 400; text-align: left; }
  .row { display: flex; align-items: center; gap: 0.75rem; }
  .bars { display: flex; flex: 1; min-width: 0; }
  .bars > span { flex: 1; min-width: 0; text-align: center; }
  .initials { margin-top: 0.75rem; font-size: 0.75rem; }
  .share { flex: none; width: 3.75rem; font-size: 0.8125rem; text-align: right; }
  .half { display: flex; justify-content: center; height: 18px; }
  .half.up { align-items: flex-end; border-bottom: 1px solid var(--axis); }
  .bar { width: 65%; max-width: 24px; min-height: 2px; border-radius: 2px; }
</style>
