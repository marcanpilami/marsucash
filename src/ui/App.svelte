<script lang="ts">
  import { onMount } from 'svelte';
  import type { Day } from '../core/dates.ts';
  import { toDay } from '../core/dates.ts';
  import { Ledger } from '../core/ledger.ts';
  import { GnucashError } from '../gnucash/model.ts';
  import { readInWorker } from '../gnucash/read-in-worker.ts';
  import { formatDay, formatInstant, t } from '../i18n/index.ts';
  import UpdateNotice from './UpdateNotice.svelte';
  import { reports } from '../reports/index.ts';
  import type { Library } from '../storage/library.ts';
  import { isOlder, load, save } from '../storage/library.ts';

  let current = $state.raw<Library>();
  /** An older file, waiting for a decision. */
  let pending = $state.raw<Library>();
  let status = $state<'loading' | 'idle' | 'reading'>('loading');
  let error = $state('');
  let today = $state(toDay(new Date()));

  const ledger = $derived(current && new Ledger(current.book));

  /** An end of accounting period, or '' for now. Not remembered: the app always opens on the present. */
  let chosenDay = $state<Day | ''>('');
  const yearEnds = $derived(ledger?.calendar.pastYearEnds(today) ?? []);
  // Another file may not have the chosen day
  const pastDay = $derived(yearEnds.find((d) => d === chosenDay));
  const asOf = $derived(pastDay ?? today);

  const explain = (e: unknown) =>
    e instanceof GnucashError
      ? t(`error.${e.code}`)
      : t('error.unexpected', { message: e instanceof Error ? e.message : String(e) });

  /** Ignores transactions entered in advance. */
  function lastOperation({ book }: Library): string {
    const last = book.transactions.findLast((x) => x.date <= today);
    return last ? formatDay(last.date) : '–';
  }
  const dates = (library: Library) => ({ file: formatInstant(library.file.modified), last: lastOperation(library) });

  onMount(async () => {
    try {
      current = await load(readInWorker);
    } catch (e) {
      error = explain(e);
    }
    status = 'idle';
  });

  async function choose(event: Event & { currentTarget: HTMLInputElement }) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    error = '';
    pending = undefined;
    status = 'reading';
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const book = await readInWorker(bytes);
      const library = { file: { name: file.name, modified: file.lastModified, bytes }, book };
      if (current && isOlder(library, current)) pending = library;
      else await accept(library);
    } catch (e) {
      error = explain(e);
    }
    status = 'idle';
    input.value = ''; // so that the same file can be chosen again
  }

  async function accept(library: Library) {
    current = library;
    pending = undefined;
    try {
      await save(library);
      // Asks the browser not to evict the data. Missing on plain http, hence the "?".
      await navigator.storage?.persist?.();
    } catch {
      error = t('error.storage');
    }
  }

  /** Only iOS has this property. It is true once opened from the home screen. */
  const inSafari = (navigator as { standalone?: boolean }).standalone === false;

  // Addresses such as "#/treasury" need nothing from the server.
  let hash = $state(location.hash);
  const report = $derived(reports.find((r) => hash === `#/${r.id}`) ?? reports[0]!);
  let nav = $state<HTMLElement>();
  function navigate() {
    hash = location.hash;
    scrollTo(0, 0);
  }
  $effect(() => {
    nav?.querySelector(`[href="#/${report.id}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
  });

  // A home-screen app can stay open for days
  const refreshDay = () => (today = toDay(new Date()));
</script>

<svelte:window onhashchange={navigate} />
<svelte:document onvisibilitychange={refreshDay} />

{#snippet picker(text: string)}
  <!-- No "accept": iOS would grey out .gnucash files, whose type it does not know. -->
  <label class={['button primary', { busy: status === 'reading' }]}>
    {status === 'reading' ? t('import.reading') : text}
    <input type="file" onchange={choose} disabled={status === 'reading'} />
  </label>
{/snippet}

<header>
  <h1>{t('app.title')}</h1>
  {#if current}{@render picker(t('import.update'))}{/if}
</header>

{#if current}
  <nav bind:this={nav} aria-label={t('nav.label')}>
    {#each reports as { id, title } (id)}
      <a href="#/{id}" aria-current={id === report.id ? 'page' : undefined}>{t(title)}</a>
    {/each}
  </nav>
{/if}

<main>
  <UpdateNotice />
  {#if error}
    <div class="card notice" role="alert">
      <p>⚠ {error}</p>
      <button onclick={() => (error = '')}>{t('error.dismiss')}</button>
    </div>
  {/if}

  {#if pending}
    <div class="card notice" role="alert">
      <h2>⚠ {t('import.older.title')}</h2>
      <p>{t('import.older.text', { name: pending.file.name, ...dates(pending) })}</p>
      <div class="actions">
        <button class="primary" onclick={() => (pending = undefined)}>{t('import.older.keep')}</button>
        <button onclick={() => pending && accept(pending)}>{t('import.older.replace')}</button>
      </div>
    </div>
  {/if}

  {#if status === 'loading'}
    <p class="soft">{t('app.loading')}</p>
  {:else if current && ledger}
    <p class="soft status">{t('import.status', dates(current))}</p>
    <label class={['card date', { past: pastDay }]}>
      <span>{t('date.label')}</span>
      <select bind:value={() => pastDay ?? '', (d) => (chosenDay = d)}>
        <option value="">{t('date.now')}</option>
        {#each yearEnds as day (day)}<option value={day}>{formatDay(day)}</option>{/each}
      </select>
    </label>
    {#if pastDay}
      <div class="notice" role="status">
        <p>⚠ {t('date.past')}</p>
        <button onclick={() => (chosenDay = '')}>{t('date.back')}</button>
      </div>
    {/if}
    <report.View {ledger} {asOf} />
  {:else}
    <section class="card notice">
      <h2>{t('import.empty.title')}</h2>
      <p>{t('import.empty.text')}</p>
      {#if inSafari}<p class="soft">{t('import.empty.install')}</p>{/if}
      {@render picker(t('import.choose'))}
    </section>
  {/if}
</main>

<style>
  header, main { max-width: 42rem; margin: 0 auto; }
  header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: calc(0.75rem + env(safe-area-inset-top)) var(--side) 0;
  }
  /* Scrolls sideways, so that reports can be added without running out of room */
  nav { display: flex; gap: 0.5rem; max-width: 42rem; margin: 0 auto; padding: 0.75rem var(--side) 0; overflow-x: auto; scrollbar-width: none; }
  nav a {
    display: flex;
    align-items: center;
    min-height: 44px;
    padding: 0 0.875rem;
    border: 1px solid var(--border);
    border-radius: 22px;
    background: var(--surface);
    color: var(--ink);
    text-decoration: none;
    white-space: nowrap;
  }
  nav a[aria-current] { background: var(--ink); color: var(--surface); font-weight: 600; }
  h1 { font-size: 1.25rem; }
  main { display: grid; grid-template-columns: minmax(0, 1fr); gap: 0.75rem; padding: 0.75rem var(--side) calc(1rem + env(safe-area-inset-bottom)); }
  .status { font-size: 0.8125rem; }
  .notice { display: grid; gap: 0.75rem; justify-items: start; }
  .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  .button { position: relative; display: inline-flex; align-items: center; }
  .button:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .date { display: flex; align-items: center; justify-content: space-between; gap: 0.5rem; padding: 0.25rem 0.25rem 0.25rem 1rem; }
  .past { border: 2px solid var(--accent); }
  /* 16px at least, or iOS zooms in when the list opens */
  select { min-height: 44px; padding: 0 0.75rem; border: 0; border-radius: 10px; background: var(--surface); color: var(--ink); font: inherit; font-weight: 600; }
  .busy { opacity: 0.6; }
  input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
</style>
