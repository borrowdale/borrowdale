/** Whether `value` written with `decimals` decimals reads back as itself: 0.5 to 1 decimal does, to 0 does not. */
export function writesExactly(value: number, decimals: number): boolean {
  return Number(value.toFixed(decimals)) === value;
}

/** How many decimals `value` has when written out in full: 3 for 0.125, 7 for 1.5e-6. */
export function decimalsOf(value: number): number {
  const [mantissa = '', exponent] = String(Math.abs(value)).split('e');
  return Math.max(0, (mantissa.split('.')[1]?.length ?? 0) - Number(exponent ?? 0));
}

/**
 * Rounds to the first decimal place no coarser than `coarsest`, to drop the rounding errors of arithmetic far
 * below it. Finer than 100 decimals, the most `toFixed` writes, a value is left as it is.
 */
export function roundingTo(coarsest: number): (value: number) => number {
  if (!(coarsest >= 1e-100)) return (value) => value;
  let decimals = 0;
  while (Number(`1e-${decimals}`) > coarsest) decimals++;
  return (value) => Number(value.toFixed(decimals));
}
