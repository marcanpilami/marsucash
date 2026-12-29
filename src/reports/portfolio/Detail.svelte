<script lang="ts">
  import type { Day } from '../../core/dates.ts';
  import type { Fraction } from '../../core/fraction.ts';
  import { div, isZero, neg, toNumber } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import {
    formatBalance, formatChange, formatDay, formatMoney, formatPercentChange, formatPeriod, formatPrice, formatQuantity, formatRate, t,
  } from '../../i18n/index.ts';
  import { tone } from '../../ui/tone.ts';
  import type { Movement, Position } from './compute.ts';
  import { averagePrice, unrealizedGain } from './compute.ts';
  import Gain from './Gain.svelte';
  import type { Rate } from './performance.ts';
  import { computePerformance, computeYield, dividendsByYear } from './performance.ts';

  const { ledger, position, asOf, onback }: { ledger: Ledger; position: Position; asOf: Day; onback: () => void } = $props();

  const commodity = $derived(position.account.commodity!);
  const foreign = $derived(!position.inShares && commodity !== ledger.prices.base);
  const average = $derived(averagePrice(position));
  const gain = $derived(unrealizedGain(position));
  const performance = $derived(computePerformance(position, asOf));
  const years = $derived(dividendsByYear(ledger, position, asOf));
  const yields = $derived(computeYield(position, asOf));
  function rateNote({ yearly, start, end }: Rate): string {
    const key = !yearly ? 'short' : end === asOf ? 'yearly' : 'yearlyUntil';
    return t(`portfolio.rate.${key}`, { start: formatDay(start), end: formatDay(end) });
  }
  /** Where the account is, to tell apart two accounts holding the same security. */
  const container = $derived(ledger.path(position.account).slice(1, -1).map((a) => a.name).join(' › '));

  const abs = (f: Fraction) => (f.n < 0n ? neg(f) : f);
  function title({ kind, split, amount, transaction }: Movement): string {
    if (kind === 'money' || !position.inShares) return transaction.description || split.memo || t('operations.noDescription');
    const quantity = abs(split.quantity);
    return t(`portfolio.kind.${kind}`, {
      quantity: formatQuantity(quantity), price: quantity.n === 0n ? '' : formatPrice(abs(div(amount, quantity))),
    });
  }
  const note = ({ transaction, split }: Movement) =>
    [formatDay(transaction.date), position.inShares && (transaction.description || split.memo)].filter(Boolean).join(' · ');
</script>

{#snippet figure(name: string, value: string)}
  <div><dt class="soft">{name}</dt><dd>{value}</dd></div>
{/snippet}

<button class="back" onclick={onback}>‹ {t('portfolio.back')}</button>

<section class="card">
  <h2>{position.account.name}</h2>
  {#if container}<p class="soft small">{container}</p>{/if}
  <p class="hero">{position.value ? formatMoney(position.value) : '–'}</p>
  {#if foreign}<p class="soft">{formatBalance(position.quantity, commodity)}</p>{/if}
  {#if position.inShares}
    {#if average && gain}<p>{t('portfolio.latent')} : <Gain {gain} cost={position.cost} /></p>{/if}
    <dl>
      {@render figure(t('portfolio.quantity'), formatQuantity(position.quantity))}
      {#if average}
        {@render figure(t('portfolio.average'), formatPrice(average))}
        {@render figure(t('portfolio.price'), position.value ? formatPrice(div(position.value, position.quantity)) : '–')}
        {@render figure(t('portfolio.cost'), formatMoney(position.cost))}
      {/if}
    </dl>
  {/if}
</section>

{#snippet part(key: 'unrealized' | 'realized' | 'dividends' | 'total', amount: Fraction)}
  <tr class={key}>
    <th scope="row">{t(`portfolio.performance.${key}`)}</th>
    <td class={['amount', tone(amount)]}>{formatChange(amount)}</td>
  </tr>
{/snippet}

{#if performance}
  {const { rate, unrealized, realized, dividends, total } = $derived(performance)}
  <section class="card">
    <h2>{t('portfolio.performance')}</h2>
    {#if rate}<p><strong class={['rate', { up: rate.value > 0, down: rate.value < 0 }]}>{formatPercentChange(rate.value)}</strong> {rateNote(rate)}</p>{/if}
    <table>
      <tbody>
        {#if !isZero(position.quantity)}{@render part('unrealized', unrealized)}{/if}
        {#if !isZero(realized)}{@render part('realized', realized)}{/if}
        {#if !isZero(dividends)}{@render part('dividends', dividends)}{/if}
        {@render part('total', total)}
      </tbody>
    </table>
    <p class="soft small">{t('portfolio.performance.hint')}{position.history.transferred ? ` ${t('portfolio.performance.transferred')}` : ''}</p>
  </section>
{/if}

{#if years.length > 0}
  <section class="card">
    <h2>{t('portfolio.dividends')}</h2>
    {#if !isZero(position.quantity)}
      <dl class="yields">
        {@render figure(t('portfolio.dividends.received'), formatMoney(yields.received))}
        {#if yields.onPrice}{@render figure(t('portfolio.dividends.onPrice'), formatRate(toNumber(yields.onPrice, 6)))}{/if}
        {#if yields.onCost}{@render figure(t('portfolio.dividends.onCost'), formatRate(toNumber(yields.onCost, 6)))}{/if}
      </dl>
    {/if}
    <table>
      <tbody>
        {#each years as { period, total } (period.key)}
          {const name = $derived(formatPeriod(period, 'year'))}
          <tr>
            <th scope="row">{period.running ? t('overview.running', { month: name }) : name}</th>
            <td class="amount">{formatMoney(total)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </section>
{/if}

<section class="card">
  <h2>{t('portfolio.movements')}</h2>
  {#if position.inShares}<p class="soft small">{t('portfolio.hint')}</p>{/if}
  <ul>
    {#each position.movements.toReversed() as movement (movement.split)}
      {const { split, amount, gain: realized, after } = $derived(movement)}
      {const price = $derived(averagePrice(after))}
      {const latent = $derived(unrealizedGain(after))}
      <li>
        <div class="line">
          <span class="name">{title(movement)}<br /><small class="soft">{note(movement)}</small></span>
          <span class="amount">
            {#if !position.inShares}
              {foreign ? formatBalance(split.quantity, commodity) : formatChange(split.quantity)}<br />
              <small class="soft">{t('portfolio.balance', { amount: formatBalance(after.quantity, commodity) })}</small>
            {:else if amount.n !== 0n}
              {movement.kind === 'cost' || movement.kind === 'gain' || movement.kind === 'dividend' ? formatChange(amount) : formatMoney(abs(amount))}
            {/if}
          </span>
        </div>
        {#if realized}
          <p class="line small"><span class={['name', { soft: !position.unrecorded.has(movement) }]}>{position.unrecorded.has(movement) ? `⚠ ${t('portfolio.gain.unrecorded')}` : t('portfolio.gain.computed')}</span><span class={['amount', tone(realized)]}>{formatChange(realized)}</span></p>
        {/if}
        {#if position.inShares && !['gain', 'dividend', 'link'].includes(movement.kind)}
          <dl>
            {@render figure(t('portfolio.held'), formatQuantity(after.quantity))}
            {#if price}
              {@render figure(t('portfolio.average'), formatPrice(price))}
              <div>
                <dt class="soft">{t('portfolio.value')}</dt>
                <dd>{after.value ? formatMoney(after.value) : '–'}{#if latent}<br /><small><Gain gain={latent} cost={after.cost} /></small>{/if}</dd>
              </div>
            {/if}
          </dl>
        {/if}
      </li>
    {/each}
  </ul>
</section>

{#if position.inShares}<p class="soft small">{t('portfolio.fees')}</p>{/if}

<style>
  .back { justify-self: start; }
  .rate { font-size: 1.5rem; }
  table { margin: 0.5rem 0; }
  tr.total > * { border-bottom: 0; font-weight: 700; }
  section > .yields { grid-template-columns: repeat(auto-fit, minmax(6rem, 1fr)); align-items: end; }
  .small { font-size: 0.8125rem; }
  .line { display: flex; gap: 0.5rem; }
  ul { margin-top: 0.5rem; padding: 0; }
  li { display: block; padding: 0.75rem 0; }
  li + li { border-top: 1px solid var(--grid); }
  dl { display: grid; gap: 0.5rem 0.75rem; margin: 0.75rem 0 0; font-variant-numeric: tabular-nums; }
  dt { font-size: 0.75rem; }
  dd { margin: 0; overflow-wrap: anywhere; }
  section > dl { grid-template-columns: repeat(auto-fit, minmax(7rem, 1fr)); }
  /* Same columns in every movement, to compare them from one to the next */
  li dl { grid-template-columns: 2fr 3fr 4fr; margin-top: 0.4rem; padding: 0.5rem 0.75rem; border-radius: 8px; background: var(--page); font-size: 0.875rem; }
  .card > p :global(span) { white-space: nowrap; }
  @media (max-width: 360px) {
    li dl { grid-template-columns: 5fr 9fr 10fr; gap: 0.5rem; padding: 0.5rem; font-size: 0.8125rem; }
  }
</style>
