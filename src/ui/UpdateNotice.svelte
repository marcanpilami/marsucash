<script lang="ts">
  import { registerSW } from 'virtual:pwa-register';
  import { t } from '../i18n/index.ts';

  let ready = $state(false);
  let registration: ServiceWorkerRegistration | undefined;

  // The new version waits for a tap, rather than reloading the page while it is being read.
  const update = registerSW({
    onNeedRefresh: () => (ready = true),
    onRegisteredSW: (_url, r) => (registration = r),
  });

  /** A home-screen app is rarely restarted: look for a new version each time it is opened again. */
  function check() {
    if (document.visibilityState === 'visible') registration?.update().catch(() => {}); // offline
  }
</script>

<svelte:document onvisibilitychange={check} />

{#if ready}
  <div class="card" role="status">
    <span>{t('update.ready')}</span>
    <button class="primary" onclick={() => update()}>{t('update.reload')}</button>
  </div>
{/if}

<style>
  div { display: flex; align-items: center; justify-content: space-between; gap: 0.75rem; }
</style>
