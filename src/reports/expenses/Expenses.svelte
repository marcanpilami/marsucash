<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import type { Account } from '../../gnucash/model.ts';
  import type { Colors } from '../../ui/colors.ts';
  import type { Granularity, Period } from '../../core/calendar.ts';
  import type { Fraction } from '../../core/fraction.ts';
  import { toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatDay, formatMoney, formatPercent, formatPeriod, t } from '../../i18n/index.ts';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import type { AccountExpenses } from './compute.ts';
  import { computeExpenses } from './compute.ts';
  import { mainGroups, toPie } from './pie.ts';
  import type { PieItem } from './PieChart.svelte';
  import PieChart from './PieChart.svelte';

  const { ledger, period, granularity }: { ledger: Ledger; period: Period; granularity: Granularity } = $props();

  const expenses = $derived(computeExpenses(ledger, period));
  const total = $derived(toNumber(expenses.total));
  /** Groups are sorted: the first one is the largest. */
  const largest = $derived(expenses.groups[0] ? toNumber(expenses.groups[0].total) : 0);

  const DISPLAY_KEY = 'expenses.display';
  let display = $state<'bars' | 'pie'>(localStorage.getItem(DISPLAY_KEY) === 'pie' ? 'pie' : 'bars');
  $effect(() => localStorage.setItem(DISPLAY_KEY, display));

  const OTHERS = 'others';
  const preferred = $derived(mainGroups(ledger));
  const pie = $derived(toPie(expenses.groups, preferred));
  const colorOf = (group: Account | null) => {
    const color = group && pie.colors.get(group);
    return color ? (`series-${color}` as keyof Colors) : 'axis';
  };
  /** Null when the group is not drawn at all. */
  const sliceOf = ({ account, total }: { account: Account; total: Fraction }) =>
    total.n <= 0n ? null : pie.colors.has(account) ? account.id : OTHERS;
  const rows = $derived(expenses.groups.map((g) => ({ ...g, slice: sliceOf(g) })));
  const items = $derived(pie.slices.map(({ account, total }): PieItem => ({
    id: account?.id ?? OTHERS, name: account?.name ?? t('expenses.others'), color: colorOf(account), total,
  })));
  let active = $state<string | null>(null);

  /** Transactions are only written once opened: there may be thousands of them in a year. */
  const opened = new SvelteSet<string>();

  const width = (amount: Fraction) => (largest > 0 ? Math.max(0, (toNumber(amount) / largest) * 100) : 0);
</script>

{#snippet transactions({ lines }: AccountExpenses)}
  <ul>
    {#each lines.toReversed() as { transaction, split, amount } (split)}
      <li>
        <span class="name">
          {transaction.description || split.memo || t('expenses.noDescription')}<br />
          <small class="soft">{formatDay(transaction.date)}{transaction.description && split.memo ? ` · ${split.memo}` : ''}</small>
        </span>
        <span class="amount">{formatMoney(amount)}</span>
      </li>
    {/each}
  </ul>
{/snippet}

<section class="card">
  <h2 class="soft">{formatPeriod(period, granularity)}</h2>
  <p class="hero">{formatMoney(expenses.total)}</p>
  <p class="soft">{t('expenses.between', { start: formatDay(period.start), end: formatDay(period.end) })}</p>
</section>

<MissingPrices missing={expenses.missing} />

{#if expenses.groups.length > 0}
  <Segmented
    label={t('expenses.display')}
    options={[{ value: 'bars', label: t('expenses.bars') }, { value: 'pie', label: t('expenses.pie') }]}
    bind:value={display}
  />
{/if}

<section class={['card', { beside: display === 'pie' && items.length > 0 }]}>
  {#if display === 'pie' && items.length > 0}
    <div>
    <PieChart label={formatPeriod(period, granularity)} {items} bind:active />
    {#if pie.excluded.length > 0}
      <p class="soft note">{t('expenses.pieExcluded', { names: pie.excluded.map((g) => g.account.name).join(', ') })}</p>
    {/if}
    </div>
  {/if}
  <div>
  {#each rows as { account: group, total: amount, accounts, slice } (group.id)}
    <details ontoggle={(e) => e.currentTarget.open && opened.add(group.id)}>
      <summary
        class={{ active: display === 'pie' && slice !== null && active === slice }}
        onpointerenter={(e) => { if (e.pointerType === 'mouse') active = slice; }}
        onpointerleave={(e) => { if (e.pointerType === 'mouse') active = null; }}
      >
        <span class="name">
          <span class="head">
            {#if display === 'pie'}<span class="swatch" style:background={slice === null ? 'none' : `var(--${colorOf(group)})`}></span>{/if}
            <span class="name">{group.name}</span>
            <span class="amount">
              <strong>{formatMoney(amount)}</strong>
              {#if total > 0}<small class="soft share">{formatPercent(toNumber(amount) / total)}</small>{/if}
            </span>
          </span>
          {#if display === 'bars'}<span class="track"><span class="bar" style:width="{width(amount)}%"></span></span>{/if}
        </span>
      </summary>
      {#if opened.has(group.id)}
        {#if accounts.length === 1 && accounts[0]!.account === group}
          {@render transactions(accounts[0]!)}
        {:else}
          <div class="accounts">
            {#each accounts as item (item.account.id)}
              <details ontoggle={(e) => e.currentTarget.open && opened.add(`account:${item.account.id}`)}>
                <summary>
                  <!-- Without the group, already written above -->
                  <span class="name">{ledger.path(item.account).slice(ledger.path(group).length).map((a) => a.name).join(' › ') || group.name}</span>
                  <span class="amount">{formatMoney(item.total)}</span>
                </summary>
                {#if opened.has(`account:${item.account.id}`)}{@render transactions(item)}{/if}
              </details>
            {/each}
          </div>
        {/if}
      {/if}
    </details>
  {:else}
    <p>{t('expenses.none')}</p>
  {/each}
  </div>
</section>

<style>
  details + details { border-top: 1px solid var(--grid); }
  .head { display: flex; align-items: center; gap: 0.5rem; }
  .swatch { flex: none; width: 12px; height: 12px; border-radius: 3px; }
  .active { border-radius: 8px; background: var(--grid); }
  .note { font-size: 0.8125rem; }
  .share { display: inline-block; min-width: 2.5rem; }
  @media (max-width: 360px) {
    summary, .head { gap: 0.25rem; }
    .share { min-width: 0; }
  }
  .track { display: block; margin-top: 0.35rem; }
  .bar { display: block; height: 8px; border-radius: 0 4px 4px 0; background: var(--positive); }
  @media (min-width: 700px) {
    .beside { display: grid; grid-template-columns: 300px minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  }
  .accounts { padding-left: 1.25rem; }
</style>
