import type { Fraction } from '../core/fraction.ts';

/** Classes for an amount where up is good. */
export const tone = (change: Fraction) => ({ up: change.n > 0n, down: change.n < 0n });
