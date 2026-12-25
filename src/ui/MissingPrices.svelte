<script lang="ts">
  import { t } from '../i18n/index.ts';
  import type { MissingPrice } from '../reports/balances.ts';

  const { missing }: { missing: readonly MissingPrice[] } = $props();
  const names = $derived([...new Set(missing.map((m) => m.account.name))]);
</script>

{#if names.length > 0}
  <p class="card" role="status"><strong>⚠ {t('missing.title')}</strong> {names.join(', ')}</p>
{/if}
