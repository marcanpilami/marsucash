<script lang="ts">
  import type { EChartsCoreOption } from 'echarts/core';
  import type { Colors } from './colors.ts';
  import { readColors } from './colors.ts';
  import { echarts } from './echarts.ts';

  interface Props {
    /** Describes the chart to screen readers. */
    label: string;
    option: (colors: Colors) => EChartsCoreOption;
    height?: number;
  }
  const { label, option, height = 240 }: Props = $props();

  let host: HTMLDivElement;
  let chart = $state.raw<ReturnType<typeof echarts.init>>();
  let colors = $state.raw<Colors>();

  $effect(() => {
    const instance = echarts.init(host);
    chart = instance;
    colors = readColors(host);

    const dark = matchMedia('(prefers-color-scheme: dark)');
    const onTheme = () => (colors = readColors(host));
    dark.addEventListener('change', onTheme);
    const resize = new ResizeObserver(() => instance.resize());
    resize.observe(host);
    // On a phone nothing "leaves" the chart: a tap elsewhere closes the popup.
    const onOutside = (e: PointerEvent) => {
      if (host.contains(e.target as Node)) return;
      instance.dispatchAction({ type: 'hideTip' });
      instance.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' });
    };
    document.addEventListener('pointerdown', onOutside);
    return () => {
      dark.removeEventListener('change', onTheme);
      document.removeEventListener('pointerdown', onOutside);
      resize.disconnect();
      instance.dispose();
    };
  });

  $effect(() => {
    if (!chart || !colors) return;
    const { surface, ink, border } = colors;
    const { tooltip, ...rest } = option(colors);
    chart.setOption({
      animation: false,
      // The real font: ECharts measures labels with it, and would clip them with "inherit".
      textStyle: { fontFamily: getComputedStyle(host).fontFamily },
      tooltip: {
        // Above the chart, so that neither the popup nor a finger hides the data.
        position: ([x]: [number, number], _p: unknown, _e: unknown, _r: unknown, size: { contentSize: [number, number]; viewSize: [number, number] }) => {
          const [width, popupHeight] = size.contentSize;
          return [Math.max(0, Math.min(x - width / 2, size.viewSize[0] - width)), -popupHeight];
        },
        transitionDuration: 0,
        backgroundColor: surface,
        borderColor: border,
        textStyle: { color: ink, fontSize: 14 },
        ...(tooltip as object),
      },
      ...rest,
    }, { notMerge: true });
  });
</script>

<div bind:this={host} role="img" aria-label={label} style:height="{height}px"></div>

<style>
  div {
    width: 100%;
    /* Dragging sideways explores the chart, dragging up or down still scrolls the page. */
    touch-action: pan-y;
    user-select: none;
    -webkit-user-select: none;
  }
</style>
