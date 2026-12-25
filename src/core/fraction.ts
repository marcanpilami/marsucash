/** Exact rational number. The denominator is always positive. Plain data, so it can be cached as is. */
export interface Fraction {
  readonly n: bigint;
  readonly d: bigint;
}

export const ZERO: Fraction = { n: 0n, d: 1n };
export const ONE: Fraction = { n: 1n, d: 1n };

function gcd(a: bigint, b: bigint): bigint {
  if (a < 0n) a = -a;
  while (b !== 0n) [a, b] = [b, a % b];
  return a;
}

export function fraction(n: bigint, d: bigint = 1n): Fraction {
  if (d === 0n) throw new RangeError('Zero denominator');
  if (d < 0n) [n, d] = [-n, -d];
  const g = gcd(n, d);
  return g === 1n ? { n, d } : { n: n / g, d: d / g };
}

/** Parses the GnuCash notation: "12345/100", or a bare integer. */
export function parseFraction(text: string): Fraction {
  const m = /^\s*(-?\d+)(?:\/(\d+))?\s*$/.exec(text);
  if (!m) throw new SyntaxError(`Invalid number: "${text}"`);
  return fraction(BigInt(m[1]!), BigInt(m[2] ?? 1));
}

export function add(a: Fraction, b: Fraction): Fraction {
  return a.d === b.d ? fraction(a.n + b.n, a.d) : fraction(a.n * b.d + b.n * a.d, a.d * b.d);
}
export const neg = (a: Fraction): Fraction => ({ n: -a.n, d: a.d });
export const sub = (a: Fraction, b: Fraction): Fraction => add(a, neg(b));
export const mul = (a: Fraction, b: Fraction): Fraction => fraction(a.n * b.n, a.d * b.d);
export const div = (a: Fraction, b: Fraction): Fraction => fraction(a.n * b.d, a.d * b.n);
export const isZero = (a: Fraction): boolean => a.n === 0n;
export const compare = (a: Fraction, b: Fraction): number => {
  const x = a.n * b.d - b.n * a.d;
  return x < 0n ? -1 : x > 0n ? 1 : 0;
};
export const sum = (items: Iterable<Fraction>): Fraction => {
  let total = ZERO;
  for (const f of items) total = add(total, f);
  return total;
};

/** Rounds half away from zero to a number of decimals. For display and charts only. */
export function toNumber(a: Fraction, decimals = 2): number {
  const scale = 10n ** BigInt(decimals);
  const abs = a.n < 0n ? -a.n : a.n;
  const rounded = (abs * scale * 2n + a.d) / (a.d * 2n);
  return Number(a.n < 0n ? -rounded : rounded) / Number(scale);
}
