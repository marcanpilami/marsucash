<script lang="ts">
  import { SvelteSet } from 'svelte/reactivity';
  import type { Account } from '../../gnucash/model.ts';
  import type { Colors } from '../../ui/colors.ts';
  import type { Period } from '../../core/calendar.ts';
  import type { Fraction } from '../../core/fraction.ts';
  import { toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatDay, formatMoney, formatPercent, t } from '../../i18n/index.ts';
  import type { EvolutionSeries } from '../../ui/Evolution.svelte';
  import Evolution from '../../ui/Evolution.svelte';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import Segmented from '../../ui/Segmented.svelte';
  import type { AccountOperations, Kind, Parts } from './compute.ts';
  import { computeOperations, totalsByPeriod } from './compute.ts';
  import { mainGroups, toPie } from './pie.ts';
  import type { PieItem } from './PieChart.svelte';
  import PieChart from './PieChart.svelte';

  interface Props {
    ledger: Ledger;
    kind: Kind;
    period: Period;
    title: string;
    /** Divides the period, for a graph over time. */
    parts?: Parts;
  }
  const { ledger, kind, period, title, parts }: Props = $props();

  const operations = $derived(computeOperations(ledger, kind, period));
  const total = $derived(toNumber(operations.total));
  /** Groups are sorted: the first one is the largest. */
  const largest = $derived(operations.groups[0] ? toNumber(operations.groups[0].total) : 0);

  const DISPLAY_KEY = 'expenses.display';
  type Display = 'bars' | 'pie' | 'overTime';
  const displays = $derived<Display[]>(parts ? ['bars', 'pie', 'overTime'] : ['bars', 'pie']);
  /** Remembered for all these reports. One without parts falls back on the bars. */
  let preferredDisplay = $state(localStorage.getItem(DISPLAY_KEY));
  const display = $derived(displays.find((d) => d === preferredDisplay) ?? 'bars');
  function show(value: Display) {
    preferredDisplay = value;
    localStorage.setItem(DISPLAY_KEY, value);
  }

  const OTHERS = 'others';
  const preferred = $derived(mainGroups(ledger, kind));
  const pie = $derived(toPie(operations.groups, preferred));
  const colorOf = (group: Account | null) => {
    const color = group && pie.colors.get(group);
    return color ? (`series-${color}` as keyof Colors) : 'axis';
  };
  /** Null when the group is not drawn at all. */
  const sliceOf = ({ account, total }: { account: Account; total: Fraction }) =>
    total.n <= 0n ? null : pie.colors.has(account) ? account.id : OTHERS;
  const rows = $derived(operations.groups.map((g) => ({ ...g, slice: sliceOf(g) })));
  const items = $derived(pie.slices.map(({ account, total }): PieItem => ({
    id: account?.id ?? OTHERS, name: account?.name ?? t('operations.others'), color: colorOf(account), total,
  })));
  let active = $state<string | null>(null);

  /** The groups of the pie, in the same colors. Those that it cannot draw are with the others. */
  const series = $derived.by((): EvolutionSeries[] => {
    if (!parts) return [];
    const { periods } = parts;
    const others = operations.groups.filter((g) => !pie.colors.has(g.account));
    return [
      ...pie.slices.flatMap(({ account }) => (account ? [{
        id: account.id, name: account.name, color: pie.colors.get(account)!,
        values: totalsByPeriod(operations.groups.filter((g) => g.account === account), periods),
      }] : [])),
      ...(others.length > 0 ? [{ id: OTHERS, name: t('operations.others'), color: null, values: totalsByPeriod(others, periods) }] : []),
    ];
  });
  let chosenPart = $state<string>();
  const part = $derived(parts?.periods.some((p) => p.key === chosenPart) ? chosenPart! : (parts?.first ?? ''));
  const labelOf = (value: Display) =>
    value === 'overTime' ? t(`operations.overTime.${parts?.granularity ?? 'month'}`) : t(`operations.${value}`);

  /** Transactions are only written once opened: there may be thousands of them in a year. */
  const opened = new SvelteSet<string>();

  const width = (amount: Fraction) => (largest > 0 ? Math.max(0, (toNumber(amount) / largest) * 100) : 0);
</script>

{#snippet transactions({ lines }: AccountOperations)}
  <ul>
    {#each lines.toReversed() as { transaction, split, amount } (split)}
      <li>
        <span class="name">
          {transaction.description || split.memo || t('operations.noDescription')}<br />
          <small class="soft">{formatDay(transaction.date)}{transaction.description && split.memo ? ` · ${split.memo}` : ''}</small>
        </span>
        <span class="amount">{formatMoney(amount)}</span>
      </li>
    {/each}
  </ul>
{/snippet}

<section class="card">
  <h2 class="soft">{title}</h2>
  <p class="hero">{formatMoney(operations.total)}</p>
  <p class="soft">{t('operations.between', { start: formatDay(period.start), end: formatDay(period.end) })}</p>
</section>

<MissingPrices missing={operations.missing} />

{#if operations.groups.length > 0}
  <Segmented
    label={t('operations.display')}
    options={displays.map((value) => ({ value, label: labelOf(value) }))}
    bind:value={() => display, show}
  />
{/if}

{#if display === 'overTime' && parts && operations.groups.length > 0}
<Evolution
  title={labelOf('overTime')} periods={parts.periods} granularity={parts.granularity} {series} flow
  bind:selectedKey={() => part, (key) => (chosenPart = key)}
/>
{:else}
<section class={['card', { beside: display === 'pie' && items.length > 0 }]}>
  {#if display === 'pie' && items.length > 0}
    <div>
    <PieChart label={title} {items} bind:active />
    {#if pie.excluded.length > 0}
      <p class="soft note">{t('operations.pieExcluded', { names: pie.excluded.map((g) => g.account.name).join(', ') })}</p>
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
    <p>{t(`operations.none.${kind}`)}</p>
  {/each}
  </div>
</section>
{/if}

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
