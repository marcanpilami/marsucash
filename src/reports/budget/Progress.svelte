<script lang="ts">
  import { formatPercent, formatWhole, t } from '../../i18n/index.ts';
  import type { BudgetLine } from './compute.ts';
  import { progress } from './compute.ts';
  import { ratio } from './labels.ts';

  interface Props {
    name?: string;
    lines: readonly BudgetLine[];
    /** Index of the last period counted. */
    to: number;
    /** On a single line, without amounts. */
    compact?: boolean;
  }
  const { name, lines, to, compact = false }: Props = $props();

  const p = $derived(progress(lines, to));
  const actual = $derived(p ? ratio(p.actual, p.total) : 0);
  const planned = $derived(p ? ratio(p.planned, p.total) : 0);
  /** Leaves room for what exceeds the budget of the year. */
  const scale = $derived(100 / Math.max(1, actual, planned));
  const width = (share: number) => `${Math.max(0, share) * scale}%`;
</script>

{#if p}
  <div class={['progress', { compact }]}>
    <div class="line">
      <span class="name">{name ?? t('budget.progress')}</span>
      <strong>{formatPercent(actual)}</strong>
    </div>
    <div class="track">
      <span class="whole" style:width={width(1)}></span>
      <span class="bar" style:width={width(Math.min(1, actual))}></span>
      {#if actual > 1}<span class="beyond" style:left={width(1)} style:width={width(actual - 1)}></span>{/if}
      <span class="tick" style:left={width(planned)}></span>
    </div>
    {#if !compact}<div class="line soft">
      <span class="name">{t('budget.progressOf', { actual: formatWhole(p.actual), total: formatWhole(p.total) })}</span>
      <span>{t('budget.progressPlanned', { percent: formatPercent(planned) })}</span>
    </div>{/if}
  </div>
{/if}

<style>
  .progress + :global(.progress) { margin-top: 0.875rem; }
  .compact { display: grid; grid-template-columns: 5.5rem minmax(0, 1fr) 3rem; align-items: center; gap: 0.5rem; }
  .compact .line { display: contents; }
  .compact .track { grid-row: 1; grid-column: 2; }
  .compact strong { grid-column: 3; text-align: right; }
  .progress.compact + :global(.progress) { margin-top: 0; }
  .line { display: flex; gap: 0.5rem; }
  .soft { font-size: 0.8125rem; }
  .track { position: relative; height: 10px; margin: 0.4rem 0; }
  .track span { position: absolute; top: 0; height: 100%; }
  .whole { border-radius: 4px; background: var(--grid); }
  .bar { border-radius: 4px 0 0 4px; background: var(--accent); }
  .beyond { border-left: 2px solid var(--surface); border-radius: 0 4px 4px 0; background: var(--ink-soft); }
  .track .tick { top: -3px; width: 2px; height: 16px; margin-left: -1px; background: var(--ink); }
</style>
