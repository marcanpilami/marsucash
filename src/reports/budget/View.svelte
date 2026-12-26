<script lang="ts">
  import { tick } from 'svelte';
  import type { Day } from '../../core/dates.ts';
  import type { Fraction } from '../../core/fraction.ts';
  import { sub, toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatDay, formatWhole, formatWholeChange, t } from '../../i18n/index.ts';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import Stepper from '../../ui/Stepper.svelte';
  import type { BudgetLine, LineFigures, Section } from './compute.ts';
  import { SECTIONS, computeBudget, figures, findOverruns, progress, startedPeriods, totalGap, withFigures } from './compute.ts';
  import Detail from './Detail.svelte';
  import { fill, periodTitle, textClass, verdict } from './labels.ts';
  import Progress from './Progress.svelte';
  import Rows from './Rows.svelte';
  import YearRows from './YearRows.svelte';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  let scope = $state<'month' | 'year'>('month');
  const started = $derived(startedPeriods(ledger, asOf));

  // As for the expenses: the choice only holds for the report date it was made with.
  let chosen = $state.raw<{ asOf: Day; key: string }>();
  const current = $derived(
    started.find(({ period }) => chosen?.asOf === asOf && period.key === chosen.key)
      ?? started.find(({ period }) => !period.running) ?? started[0],
  );
  const choose = (key: string) => (chosen = { asOf, key });

  const budget = $derived(current?.budget);
  const report = $derived(budget && computeBudget(ledger, budget, asOf));
  const index = $derived(report ? report.periods.findIndex((p) => p.key === current!.period.key) : 0);
  const from = $derived(scope === 'month' ? index : 0);
  const last = $derived(report ? report.periods.findLastIndex((p) => p.start <= asOf) : 0);

  const sections = $derived(SECTIONS
    .map((id) => ({ id, lines: report?.lines.filter((l) => l.section === id) ?? [] }))
    .filter((s) => s.lines.length > 0)
    .map((s) => ({ ...s, items: withFigures(s.lines, from, index), total: figures(s.lines, from, index) })));
  const others = $derived(sections.filter((s) => s.id !== 'expense'));
  const overruns = $derived(findOverruns(report?.lines ?? [], from, index));
  const scale = $derived(Math.max(0, ...[...overruns.over, ...overruns.unplanned].flatMap((f) => [toNumber(f.actual), toNumber(f.planned)])));
  const scaleOf = (items: readonly LineFigures[]) => Math.max(0, ...items.flatMap((f) => [toNumber(f.actual), toNumber(f.planned)]));

  /** Income minus expenses. */
  const balance = $derived.by(() => {
    const [income, expense] = (['income', 'expense'] as const).map((id) => figures(report?.lines.filter((l) => l.section === id) ?? [], from, index));
    const difference = (key: 'planned' | 'actual' | 'gap') => sub(income![key], expense![key]);
    return { planned: difference('planned'), actual: difference('actual'), gap: difference('gap') };
  });

  // Kept as an account: the lines are computed again when the file or the date changes.
  let opened = $state<string>();
  /** Period shown in the detail. The list keeps its own. */
  let viewed = $state(0);
  const detail = $derived(report?.lines.find((l) => l.account.id === opened));
  let scrolled = 0;
  function open(line: BudgetLine) {
    scrolled = scrollY;
    opened = line.account.id;
    viewed = index;
    scrollTo(0, 0);
  }
  async function back() {
    opened = undefined;
    await tick();
    scrollTo(0, scrolled);
  }
</script>

{#snippet row(name: string, section: Section, { planned, actual, gap }: { planned: Fraction; actual: Fraction; gap: Fraction }, strong = false)}
  <tr class={{ strong }}>
    <th scope="row">{name}</th>
    <td class="amount">{formatWhole(planned)}</td>
    <td class="amount">{formatWhole(actual)}</td>
    <td class={['amount', textClass[verdict(section, gap)]]}>{formatWholeChange(gap)}</td>
  </tr>
{/snippet}

{#snippet fold(name: string, items: readonly LineFigures[], section: Section)}
  {#if items.length > 0}
    <details class="card">
      <summary>
        <strong class="name">{name} <span class="soft count">{items.length}</span></strong>
        <strong class={['amount', textClass[verdict(section, totalGap(items))]]}>{formatWholeChange(totalGap(items))}</strong>
      </summary>
      <Rows {ledger} {items} to={index} scale={scaleOf(items)} onopen={open} />
    </details>
  {/if}
{/snippet}

{#snippet list(name: string, items: readonly LineFigures[])}
  <h2 class="head">
    <span class="name">{name} <span class="soft count">{items.length}</span></span>
    <span class="down">{formatWholeChange(totalGap(items))}</span>
  </h2>
  <Rows {ledger} {items} to={index} {scale} onopen={open} />
{/snippet}

{#if !report || !current}
  <p class="card">{t('budget.none')}</p>
{:else if detail}
  <Detail {ledger} {report} line={detail} selected={Math.min(viewed, last)} {last} onselect={(i) => (viewed = i)} onback={back} />
{:else}
  <Segmented
    label={t('budget.scope')}
    options={[{ value: 'month', label: t('budget.month') }, { value: 'year', label: t('budget.year') }]}
    bind:value={scope}
  />
  <Stepper
    label={t('budget.period')}
    previous={t('budget.previous')}
    next={t('budget.next')}
    options={started.map(({ budget: b, period: p }) => ({
      key: p.key, group: b.name, label: p.running ? t('overview.running', { month: periodTitle(p) }) : periodTitle(p),
    }))}
    value={current.period.key}
    onchoose={choose}
  />
  <MissingPrices missing={report.missing} />

  <div class="columns">
    <section class="card">
      {#if scope === 'year'}<h2>{t('budget.yearSoFar', { start: formatDay(report.budget.start), end: formatDay(current.period.end) })}</h2>{/if}
      <table>
        <thead>
          <tr>
            <td></td>
            <th scope="col" class="amount">{t('budget.planned')}</th>
            <th scope="col" class="amount">{t('budget.actual')}</th>
            <th scope="col" class="amount">{t('budget.gap')}</th>
          </tr>
        </thead>
        <tbody>
          {#each sections.filter((s) => s.id === 'income' || s.id === 'expense') as s (s.id)}{@render row(t(`budget.${s.id}`), s.id, s.total)}{/each}
          {@render row(t('budget.balance'), 'income', balance, true)}
          {#each sections.filter((s) => s.id === 'loan' || s.id === 'saving') as s (s.id)}{@render row(t(`budget.${s.id}`), s.id, s.total)}{/each}
        </tbody>
      </table>
      {#if current.period.running}<p class="soft note">{t('budget.runningHint')}</p>{/if}
    </section>

    {#if sections.some((s) => progress(s.lines, index))}
      <section class="card">
        <h2>{t('budget.progress')}</h2>
        <p class="soft note">{t('budget.progressAt', { period: periodTitle(current.period) })}</p>
        {#each sections as s (s.id)}<Progress name={t(`budget.${s.id}`)} lines={s.lines} to={index} compact={scope === 'month'} />{/each}
      </section>
    {/if}
  </div>

  {#if scope === 'month'}
    <section class="card">
      {#if overruns.over.length > 0}{@render list(t('budget.over'), overruns.over)}{:else}<p>{t('budget.noOver')}</p>{/if}
    </section>
    {#if overruns.unplanned.length > 0}<section class="card">{@render list(t('budget.unplanned'), overruns.unplanned)}</section>{/if}
    {@render fold(t('budget.small'), overruns.small, 'expense')}
    {@render fold(t('budget.within'), overruns.within, 'expense')}
    {#each others as s (s.id)}{@render fold(t(`budget.${s.id}`), s.items, s.id)}{/each}
  {:else}
    {#each [...sections.filter((s) => s.id === 'expense'), ...others] as s (s.id)}
      <section class="card">
        <h2 class="head">
          <span class="name">{t(`budget.${s.id}`)}</span>
          <span class={textClass[verdict(s.id, s.total.gap)]}>{formatWholeChange(s.total.gap)}</span>
        </h2>
        {#if s.id === 'expense'}
          <p class="soft note">
            <i style:background={fill.bad}></i>{t('budget.legendOver')} &nbsp; <i style:background={fill.good}></i>{t('budget.legendUnder')}<br />
            {t('budget.legend')}
          </p>
        {/if}
        <YearRows {ledger} periods={report.periods} items={s.items} to={index} onopen={open} />
      </section>
    {/each}
  {/if}
{/if}

<style>
  .head { display: flex; gap: 0.5rem; margin-bottom: 0.6rem; }
  .count { font-weight: 400; }
  .note { font-size: 0.8125rem; }
  .note i { display: inline-block; width: 10px; height: 10px; margin-right: 0.35rem; border-radius: 2px; }
  section > .note { margin: 0.25rem 0 0.75rem; }
  .strong > * { font-weight: 700; }
  tbody tr:last-child > * { border-bottom: 0; }
  details.card { padding: 0.25rem 1rem; }
  .columns { display: grid; gap: 0.75rem; }
  @media (min-width: 700px) {
    .columns { grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
  }
</style>
