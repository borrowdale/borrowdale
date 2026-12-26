// Adding up values as one does by hand: adding decimals in binary leaves digits that none of them has.
import { decimalsOf } from '@borrowdale/charts/internal';
import { Sum } from './sum.js';

// The most that `toFixed` writes.
const MOST_DECIMALS = 100;

/** The sum of `values`, with as many decimals as the one of them with the most. */
export const totalOf = (values: readonly number[]): number => rounded(added(values), decimalsIn(values));

// More digits than this come from binary arithmetic.
const DIGITS = 15;

/** The mean of `values`. */
export const meanOf = (values: readonly number[]): number => Number((totalOf(values) / values.length).toPrecision(DIGITS));

/** The mean of `values` as it is written: with two decimals more than they have, or with three digits where that says more. */
export function inShort(mean: number, values: readonly number[]): number {
  const [toDecimals, toDigits] = [rounded(mean, decimalsIn(values) + 2), Number(mean.toPrecision(3))];
  return Math.abs(toDigits - mean) < Math.abs(toDecimals - mean) ? toDigits : toDecimals;
}

function added(values: readonly number[]): number {
  const sum = new Sum();
  for (const value of values) sum.add(value);
  return sum.value();
}

const decimalsIn = (values: readonly number[]): number => values.reduce((most, value) => Math.max(most, decimalsOf(value)), 0);

const rounded = (value: number, decimals: number): number => (decimals > MOST_DECIMALS ? value : Number(value.toFixed(decimals)));
