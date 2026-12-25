const NAMES = [
  'surface', 'ink', 'ink-soft', 'grid', 'axis', 'border', 'positive', 'negative',
  'series-1', 'series-2', 'series-3', 'series-4', 'series-5', 'series-6', 'series-7', 'series-8',
] as const;
export type Colors = Record<(typeof NAMES)[number], string>;

/** ECharts needs actual colors, so theme.css is read through a real element. */
export function readColors(host: HTMLElement): Colors {
  const probe = host.appendChild(document.createElement('span'));
  const colors = Object.fromEntries(NAMES.map((name) => {
    probe.style.color = `var(--${name})`;
    return [name, getComputedStyle(probe).color];
  })) as Colors;
  probe.remove();
  return colors;
}
