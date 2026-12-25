<script lang="ts">
  import { t } from '../i18n/index.ts';
  import type { Range } from '../reports/periods.ts';
  import { RANGES } from '../reports/periods.ts';
  import Segmented from './Segmented.svelte';

  let { range = $bindable() }: { range: Range } = $props();
</script>

<Segmented label={t('range.label')} options={RANGES.map((r) => ({ value: r, label: t(`range.${r}`) }))} bind:value={range} />
