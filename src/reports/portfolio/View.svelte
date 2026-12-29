<script lang="ts">
  import { tick } from 'svelte';
  import type { Day } from '../../core/dates.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { sum } from '../../core/fraction.ts';
  import { formatBalance, formatChange, formatMoney, formatPrice, formatQuantity, t } from '../../i18n/index.ts';
  import MissingPrices from '../../ui/MissingPrices.svelte';
  import { tone } from '../../ui/tone.ts';
  import type { Position } from './compute.ts';
  import { averagePrice, computePortfolio, unrealizedGain } from './compute.ts';
  import Detail from './Detail.svelte';
  import Gain from './Gain.svelte';

  const { ledger, asOf }: { ledger: Ledger; asOf: Day } = $props();

  const portfolio = $derived(computePortfolio(ledger, asOf));
  const all = $derived([...portfolio.groups.flatMap((g) => g.positions), ...portfolio.closed]);

  // Kept as an account: positions are computed again when the file or the date changes.
  let opened = $state<string>();
  const detail = $derived(all.find((p) => p.account.id === opened));
  let scrolled = 0;
  /** Kept while a position is shown, to come back to the same place. */
  let showClosed = $state(false);
  function open({ account }: Position) {
    scrolled = scrollY;
    opened = account.id;
    scrollTo(0, 0);
  }
  async function back() {
    opened = undefined;
    await tick();
    scrollTo(0, scrolled);
  }
</script>

{#snippet mark(shown: boolean)}
  {#if shown}&nbsp;<span role="img" aria-label={t('portfolio.unrecorded')} title={t('portfolio.unrecorded')}>⚠</span>{/if}
{/snippet}

{#snippet row(position: Position)}
  {const average = $derived(position.inShares ? averagePrice(position) : undefined)}
  {const gain = $derived(position.inShares ? unrealizedGain(position) : undefined)}
  <button onclick={() => open(position)}>
    <span class="line">
      <span class="name">{position.account.name}{@render mark(position.unrecorded.size > 0)}</span>
      <strong class="amount">{position.value ? formatMoney(position.value) : '–'}</strong>
    </span>
    {#if average}
      <span class="line small">
        <span class="name soft">{t('portfolio.averageOf', { quantity: formatQuantity(position.quantity), price: formatPrice(average) })}</span>
        {#if gain}<span class="amount"><Gain {gain} cost={position.cost} /></span>{/if}
      </span>
    {:else if position.account.commodity !== ledger.prices.base}
      <span class="small soft">{formatBalance(position.quantity, position.account.commodity!)}</span>
    {/if}
  </button>
{/snippet}

{#if detail}
  <Detail {ledger} position={detail} {asOf} onback={back} />
{:else if all.length === 0}
  <p class="card">{t('portfolio.none')}</p>
{:else}
  <section class="card">
    <h2 class="soft">{t('portfolio.total')}</h2>
    <p class="hero">{formatMoney(portfolio.total)}</p>
    {#if portfolio.cost.n > 0n}<p>{t('portfolio.latent')} : <Gain gain={portfolio.unrealized} cost={portfolio.cost} /></p>{/if}
    <p class="soft small">{t('portfolio.scope')}</p>
  </section>

  <MissingPrices missing={portfolio.missing} />

  {#each portfolio.groups as { category, account, total, positions } (`${category}:${account?.id}`)}
    <section class="card">
      <h2 class="line">
        <span class="name">{account?.name ?? t(`category.${category}`)}</span>
        <span class="amount">{formatMoney(total)}</span>
      </h2>
      {#each positions as position (position.account.id)}{@render row(position)}{/each}
    </section>
  {/each}

  {#if portfolio.closed.length > 0}
    {const realized = $derived(sum(portfolio.closed.map((p) => p.realized)))}
    <details class="card" bind:open={showClosed}>
      <summary>
        <strong class="name">{t('portfolio.closed')} <span class="soft count">{portfolio.closed.length}</span>{@render mark(portfolio.closed.some((p) => p.unrecorded.size > 0))}</strong>
        <strong class={['amount', tone(realized)]}>{formatChange(realized)}</strong>
      </summary>
      <p class="soft small">{t('portfolio.realized')}</p>
      {#each portfolio.closed as position (position.account.id)}
        <button onclick={() => open(position)}>
          <span class="line">
            <span class="name">{position.account.name}{@render mark(position.unrecorded.size > 0)}</span>
            {#if position.inShares}<span class={['amount', tone(position.realized)]}>{formatChange(position.realized)}</span>{/if}
          </span>
        </button>
      {/each}
    </details>
  {/if}

  <footer class="soft small">
    {#if all.some((p) => p.unrecorded.size > 0)}<p>⚠ {t('portfolio.unrecordedHint')}</p>{/if}
    {#if all.some((p) => p.inShares)}<p>{t('portfolio.fees')}</p>{/if}
  </footer>
{/if}

<style>
  button { display: block; width: 100%; padding: 0.6rem 0; border: 0; border-top: 1px solid var(--grid); border-radius: 0; background: none; font-weight: 400; text-align: left; }
  h2.line { margin-bottom: 0.6rem; }
  .line { display: flex; gap: 0.5rem; }
  .small { font-size: 0.8125rem; }
  .card > p :global(span) { white-space: nowrap; }
  footer { display: grid; gap: 0.5rem; }
  .count { font-weight: 400; }
  details.card { padding: 0.25rem 1rem; }
  details .small { margin-bottom: 0.5rem; }
</style>
