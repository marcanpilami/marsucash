<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import { isZero, neg, sum, toNumber } from '../../core/fraction.ts';
  import type { Fraction } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import {
    formatBalance, formatChange, formatCompact, formatDay, formatMoney, formatMonth, formatMonthInitial, t,
  } from '../../i18n/index.ts';
  import Chart from '../../ui/Chart.svelte';
  import type { Colors } from '../../ui/colors.ts';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import { tone } from '../../ui/tone.ts';
  import { tooltip } from '../../ui/tooltip.ts';
  import type { Category } from '../valuation/compute.ts';
  import { ASSET_CATEGORIES, CATEGORIES } from '../valuation/compute.ts';
  import { computeOverview } from './compute.ts';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  const overview = $derived(computeOverview(ledger, asOf, 12));
  const net = $derived(overview.valuation.net);
  const rows = $derived(overview.months.map((month, i) => ({
    key: month.key,
    label: month.running ? t('overview.running', { month: formatMonth(month.key) }) : formatMonth(month.key),
    change: overview.changes[i]!,
    net: net[i + 1]!,
  })));
  /** One line of the balance sheet. Debts are shown as positive amounts, as usual on the liabilities side. */
  function line(category: Category) {
    const table = overview.valuation.categories[category];
    const debt = category === 'liabilities';
    const sign = (f: Fraction) => (debt ? neg(f) : f);
    return {
      category,
      debt,
      total: sign(table.totals.at(-1)!),
      change: sign(overview.categoryChanges[category]),
      accounts: table.series
        .map((s) => ({ account: s.account, balance: sign(s.balances.at(-1)!), value: sign(s.values.at(-1)!) }))
        .filter((a) => !isZero(a.balance)),
    };
  }
  type Line = ReturnType<typeof line>;
  const assets = $derived(ASSET_CATEGORIES.map(line).filter((l) => l.accounts.length > 0));
  const debts = $derived([line('liabilities')].filter((l) => l.accounts.length > 0));
  // Only the current totals matter here, not the past months of the chart
  const missing = $derived(CATEGORIES.flatMap((c) => overview.valuation.categories[c].missing).filter((m) => m.day === asOf));

  const option = $derived((colors: Colors) => ({
    grid: { left: 0, right: 0, top: 12, bottom: 0, outerBoundsMode: 'same' },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: ([point]: { dataIndex: number }[]) => {
        const row = rows[point!.dataIndex]!;
        return tooltip(row.label, [
          { value: formatChange(row.change), label: '' },
          { value: formatMoney(row.net), label: t('overview.netAtEnd').toLowerCase() },
        ]);
      },
    },
    xAxis: {
      type: 'category',
      data: rows.map((r) => r.key),
      axisTick: { show: false },
      axisLine: { onZero: true, lineStyle: { color: colors.axis } },
      axisLabel: {
        interval: 0,
        color: colors['ink-soft'],
        formatter: (key: string, i: number) =>
          formatMonthInitial(key) + (i === 0 || key.endsWith('-01') ? `\n${key.slice(0, 4)}` : ''),
      },
    },
    yAxis: {
      type: 'value',
      splitNumber: 4,
      axisLabel: { color: colors['ink-soft'], formatter: formatCompact },
      splitLine: { lineStyle: { color: colors.grid } },
    },
    series: [{
      type: 'bar',
      barMaxWidth: 24,
      data: rows.map((r) => {
        const value = toNumber(r.change);
        return {
          value,
          itemStyle: {
            color: value < 0 ? colors.negative : colors.positive,
            borderRadius: value < 0 ? [0, 0, 4, 4] : [4, 4, 0, 0],
          },
        };
      }),
    }],
  }));
</script>

<section class="card">
  <h2 class="soft">{t('overview.net')}</h2>
  <p class="hero">{formatMoney(net.at(-1)!)}</p>
  <p class={tone(rows.at(-1)!.change)}>
    {t('overview.thisMonth', { change: formatChange(rows.at(-1)!.change), month: formatMonth(rows.at(-1)!.key) })}
  </p>
</section>

<MissingPrices {missing} />

{#snippet amounts(total: Fraction, change: Fraction, debt = false)}
  <span class="amount">
    <strong>{formatMoney(total)}</strong><br />
    <!-- A shrinking debt is good news -->
    <small class={tone(debt ? neg(change) : change)}>{formatChange(change)}</small>
  </span>
{/snippet}

{#snippet categoryLine({ category, debt, total, change, accounts }: Line)}
  <details>
    <summary>
      <span class="name">{t(`category.${category}`)}</span>
      {@render amounts(total, change, debt)}
    </summary>
    <ul>
      {#each accounts as { account, balance, value } (account.id)}
        <li>
          <span class="name">{account.name}</span>
          <span class="amount">
            {formatMoney(value)}
            {#if account.commodity && account.commodity !== ledger.prices.base}
              <br /><small class="soft">{formatBalance(balance, account.commodity)}</small>
            {/if}
          </span>
        </li>
      {/each}
    </ul>
  </details>
{/snippet}

<section class="card">
  <h2>{t('overview.balanceSheet', { day: formatDay(asOf) })}</h2>

  <div class="sheet">
    <div class="side">
      <h3>{t('overview.assets')}</h3>
      {#each assets as item (item.category)}{@render categoryLine(item)}{/each}
      <p class="line total">
        <span class="name">{t('overview.totalAssets')}</span>
        <strong class="amount">{formatMoney(overview.assets.total)}</strong>
      </p>
    </div>
    <div class="side">
      <h3>{t('overview.liabilities')}</h3>
      <div class="line equity">
        <span class="name">{t('overview.equity')}<br /><small class="soft">{t('overview.equityHint')}</small></span>
        {@render amounts(net.at(-1)!, rows.at(-1)!.change)}
      </div>
      {#each debts as item (item.category)}{@render categoryLine(item)}{/each}
      <p class="line total">
        <span class="name">{t('overview.totalLiabilities')}</span>
        <strong class="amount">{formatMoney(sum([net.at(-1)!, ...debts.map((d) => d.total)]))}</strong>
      </p>
    </div>
  </div>
</section>

<section class="card">
  <h2>{t('overview.changes')}</h2>
  <Chart label={t('overview.changes')} {option} />
  <details class="figures">
    <summary>{t('chart.table')}</summary>
    <table>
      <thead>
        <tr>
          <th scope="col">{t('overview.month')}</th>
          <th scope="col" class="amount">{t('overview.change')}</th>
          <th scope="col" class="amount">{t('overview.netAtEnd')}</th>
        </tr>
      </thead>
      <tbody>
        {#each rows.toReversed() as row (row.key)}
          <tr>
            <th scope="row">{row.label}</th>
            <td class={['amount', tone(row.change)]}>{formatChange(row.change)}</td>
            <td class="amount">{formatMoney(row.net)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </details>
</section>

<style>
  .side { display: flex; flex-direction: column; }
  @media (min-width: 700px) {
    .sheet { display: grid; grid-template-columns: 1fr 1fr; gap: 2rem; }
    /* Both totals on the same line */
    .side > .total { margin: auto 0 0; }
  }
  h3 {
    margin: 1rem 0 0;
    padding-bottom: 0.25rem;
    border-bottom: 2px solid var(--ink);
    font-size: 0.875rem;
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  details + details, .equity + details { border-top: 1px solid var(--grid); }
  .line { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; padding: 0.5rem 0; }
  .equity { padding-left: 1.25rem; }
  .total { border-top: 1px solid var(--ink); font-weight: 600; }
</style>
