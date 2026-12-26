<script lang="ts">
  interface Props {
    label: string;
    previous: string;
    next: string;
    /** Latest first. */
    options: readonly { readonly key: string; readonly label: string; readonly group: string }[];
    value: string;
    onchoose: (key: string) => void;
  }
  const { label, previous, next, options, value, onchoose }: Props = $props();

  const index = $derived(options.findIndex((o) => o.key === value));
  const groups = $derived([...new Set(options.map((o) => o.group))]);
</script>

<div role="group" aria-label={label}>
  <button aria-label={previous} disabled={index === options.length - 1} onclick={() => onchoose(options[index + 1]!.key)}>‹</button>
  <select aria-label={label} bind:value={() => value, onchoose}>
    {#each groups as group (group)}
      <optgroup label={group}>
        {#each options.filter((o) => o.group === group) as o (o.key)}<option value={o.key}>{o.label}</option>{/each}
      </optgroup>
    {/each}
  </select>
  <button aria-label={next} disabled={index <= 0} onclick={() => onchoose(options[index - 1]!.key)}>›</button>
</div>

<style>
  div { display: flex; gap: 0.5rem; }
  button { flex: none; width: 52px; padding: 0; font-size: 1.5rem; line-height: 1; }
  button:disabled { opacity: 0.35; cursor: default; }
  select { flex: 1; min-width: 0; padding: 0 0.25rem; border: 1px solid var(--border); text-align: center; text-align-last: center; }
</style>
