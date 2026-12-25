<script lang="ts">
  import type { EChartsCoreOption } from 'echarts/core';
  import { untrack } from 'svelte';
  import type { Colors } from './colors.ts';
  import { readColors } from './colors.ts';
  import { echarts } from './echarts.ts';

  interface Props {
    /** Describes the chart to screen readers. */
    label: string;
    option: (colors: Colors) => EChartsCoreOption;
    height?: number;
    /**
     * Position to keep highlighted. The parent then shows its figures itself, instead of a popup, and
     * `onselect` tells which position is touched.
     */
    selected?: number;
    onselect?: (index: number) => void;
    /** What to bring forward, and what is touched: the id of a series or, in a pie, the name of an item. */
    activeIs?: 'series' | 'item';
    active?: string | null;
    onactive?: (id: string | null) => void;
  }
  const { label, option, height = 240, selected, onselect, activeIs = 'series', active = null, onactive }: Props = $props();

  let host: HTMLDivElement;
  let chart = $state.raw<ReturnType<typeof echarts.init>>();
  let colors = $state.raw<Colors>();

  function showActive() {
    chart?.dispatchAction({ type: 'downplay' });
    if (active) {
      chart?.dispatchAction({ type: 'highlight', ...(activeIs === 'item' ? { seriesIndex: 0, name: active } : { seriesId: active }) });
    }
  }

  function showSelected() {
    if (selected !== undefined && chart && !chart.isDisposed()) {
      chart.dispatchAction({ type: 'showTip', seriesIndex: 0, dataIndex: selected });
    }
  }

  $effect(() => {
    const instance = echarts.init(host);
    chart = instance;
    colors = readColors(host);

    const dark = matchMedia('(prefers-color-scheme: dark)');
    const onTheme = () => (colors = readColors(host));
    dark.addEventListener('change', onTheme);
    const resize = new ResizeObserver(() => {
      instance.resize();
      showSelected();
    });
    resize.observe(host);
    // On a phone nothing "leaves" the chart: a tap elsewhere closes the popup.
    const onOutside = (e: PointerEvent) => {
      if (selected !== undefined || host.contains(e.target as Node)) return;
      instance.dispatchAction({ type: 'hideTip' });
      onactive?.(null);
      instance.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' });
    };
    document.addEventListener('pointerdown', onOutside);

    instance.on('updateAxisPointer', (e) => {
      const index = (e as { axesInfo?: { value: number }[] }).axesInfo?.[0]?.value;
      if (index !== undefined) onselect?.(index);
    });
    for (const event of ['mouseover', 'click'] as const) {
      instance.on(event, (e) => onactive?.((activeIs === 'item' ? e.name : (e as { seriesId?: string }).seriesId) ?? null));
    }
    instance.on('mouseout', () => onactive?.(null));
    // ECharts hides the highlight when the mouse leaves: put it back.
    instance.getZr().on('globalout', () => { setTimeout(showSelected); });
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
    // Otherwise reused bars stay faded or brought forward as they were.
    chart.clear();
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
    untrack(() => {
      showSelected();
      showActive();
    });
  });

  $effect(showSelected);

  $effect(showActive);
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
