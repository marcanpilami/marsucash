<script lang="ts">
  import type { Fraction } from '../../core/fraction.ts';
  import { toNumber } from '../../core/fraction.ts';
  import { formatChange, formatPercentChange } from '../../i18n/index.ts';
  import { tone } from '../../ui/tone.ts';

  /** An unrealized gain, compared with the purchase cost. */
  const { gain, cost }: { gain: Fraction; cost: Fraction } = $props();
</script>

<span class={tone(gain)}>{formatChange(gain)}{cost.n > 0n ? ` (${formatPercentChange(toNumber(gain) / toNumber(cost))})` : ''}</span>
