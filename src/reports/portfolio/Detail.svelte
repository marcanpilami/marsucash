<script lang="ts">
  import type { Fraction } from '../../core/fraction.ts';
  import { div, neg } from '../../core/fraction.ts';
  import type { Ledger } from '../../core/ledger.ts';
  import { formatBalance, formatChange, formatDay, formatMoney, formatPrice, formatQuantity, t } from '../../i18n/index.ts';
  import { tone } from '../../ui/tone.ts';
  import type { Movement, Position } from './compute.ts';
  import { averagePrice, unrealizedGain } from './compute.ts';
  import Gain from './Gain.svelte';

  const { ledger, position, onback }: { ledger: Ledger; position: Position; onback: () => void } = $props();

  const commodity = $derived(position.account.commodity!);
  const foreign = $derived(!position.inShares && commodity !== ledger.prices.base);
  const average = $derived(averagePrice(position));
  const gain = $derived(unrealizedGain(position));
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
      {#if position.movements.some((m) => m.gain)}{@render figure(t('portfolio.realized'), formatChange(position.realized))}{/if}
    </dl>
  {/if}
</section>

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
              {movement.kind === 'cost' || movement.kind === 'gain' ? formatChange(amount) : formatMoney(abs(amount))}
            {/if}
          </span>
        </div>
        {#if realized}
          <p class="line small"><span class={['name', { soft: !position.unrecorded.has(movement) }]}>{position.unrecorded.has(movement) ? `⚠ ${t('portfolio.gain.unrecorded')}` : t('portfolio.gain.computed')}</span><span class={['amount', tone(realized)]}>{formatChange(realized)}</span></p>
        {/if}
        {#if position.inShares && movement.kind !== 'gain' && movement.kind !== 'link'}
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
