<script lang="ts" generics="T extends string">
  interface Props {
    label: string;
    options: readonly { readonly value: T; readonly label: string }[];
    value: T;
  }
  let { label, options, value = $bindable() }: Props = $props();
</script>

<div role="group" aria-label={label}>
  {#each options as option (option.value)}
    <button aria-pressed={option.value === value} onclick={() => (value = option.value)}>{option.label}</button>
  {/each}
</div>

<style>
  div { display: flex; gap: 2px; padding: 2px; border-radius: 12px; background: var(--grid); }
  button { flex: 1; padding: 0 0.25rem; border: 0; background: none; font-weight: 400; }
  button[aria-pressed='true'] { background: var(--surface); font-weight: 600; }
</style>
