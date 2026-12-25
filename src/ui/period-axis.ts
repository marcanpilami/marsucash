import type { Granularity, Period } from '../core/calendar.ts';
import { formatCompact, formatMonthInitial, formatPeriod, t } from '../i18n/index.ts';
import type { Colors } from './colors.ts';

export const periodName = (p: Period, granularity: Granularity): string =>
  p.running ? t('overview.running', { month: formatPeriod(p, granularity) }) : formatPeriod(p, granularity);

function axisLabel(periods: readonly Period[], granularity: Granularity, index: number): string {
  const { label } = periods[index]!;
  if (granularity === 'year') return label.replace('-', '\n');
  const january = label.endsWith('-01');
  // With too many months for their initials, only the years are written.
  if (periods.length > 12) return january ? label.slice(0, 4) : '';
  return formatMonthInitial(label) + (index === 0 || january ? `\n${label.slice(0, 4)}` : '');
}

/** Everything but the series, for a graph with one position per period and a selected one. */
export const periodFrame = (colors: Colors, periods: readonly Period[], granularity: Granularity) => ({
  grid: { left: 0, right: 0, top: 12, bottom: 0, outerBoundsMode: 'same' },
  tooltip: { trigger: 'axis', showContent: false, axisPointer: { type: 'shadow' } },
  xAxis: {
    type: 'category',
    data: periods.map((p) => p.key),
    axisTick: { show: false },
    axisLine: { onZero: true, lineStyle: { color: colors.axis } },
    axisLabel: {
      interval: granularity === 'year' ? 'auto' : 0,
      color: colors['ink-soft'],
      formatter: (_: string, i: number) => axisLabel(periods, granularity, i),
    },
  },
  yAxis: {
    type: 'value',
    splitNumber: 4,
    axisLabel: { color: colors['ink-soft'], formatter: formatCompact },
    splitLine: { lineStyle: { color: colors.grid } },
  },
});

export const barStyle = (colors: Colors, color: keyof Colors, periodCount: number) => ({
  type: 'bar',
  stack: 'total',
  barMaxWidth: 24,
  itemStyle: { color: colors[color], borderColor: colors.surface, borderWidth: periodCount > 12 ? 0.5 : 1 },
  emphasis: { focus: 'series' },
  blur: { itemStyle: { opacity: 0.25 } },
});

/** Dots without a line: a change belongs to its period only. */
export const netDots = (colors: Colors, data: readonly (number | null)[]) => ({
  id: 'net',
  type: 'line',
  silent: true,
  symbol: 'circle',
  symbolSize: data.length > 12 ? 6 : 10,
  showAllSymbol: true,
  data,
  lineStyle: { width: 0 },
  itemStyle: { color: colors.ink, borderColor: colors.surface, borderWidth: data.length > 12 ? 1 : 2 },
  blur: { itemStyle: { opacity: 1 } },
});
