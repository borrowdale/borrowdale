import type { StackBaseline } from './types.js';

/** From a series' value at the start of its bar or band to the value at its end, per category. */
export type Span = [from: number, to: number] | null;

/**
 * Where each value of series that stack starts and ends. Series of one group stack positive values
 * up and negative values down (as ECharts does); with `percentOf`, each stack's values become shares
 * of its total. A series alone in its group stands on zero, or, with `baselineOf`, the group stands
 * on a silhouette or wiggle baseline, each series, none of whose values is negative, adding to it in
 * order.
 */
export function stackSpans<E extends { data: readonly (number | null)[] }>(
  entries: readonly E[],
  groupOf: (entry: E) => string,
  percentOf: (entry: E) => boolean,
  baselineOf: (entry: E) => StackBaseline,
): Map<E, Span[]> {
  const spans = new Map<E, Span[]>();
  const groups = new Map<string, E[]>();
  for (const entry of entries) {
    const members = groups.get(groupOf(entry)) ?? [];
    members.push(entry);
    groups.set(groupOf(entry), members);
  }
  const totals = new Map([...groups].map(([group, members]) => [group, stackTotal(members)]));
  // Each group's running sums: up from its baseline, and down from 0.
  const sums = new Map(
    [...groups].map(([group, members]): [string, [up: number[], down: number[]]] => [
      group,
      [BASELINES[baselineOf(members[0]!)](members.map((entry) => entry.data)), members[0]!.data.map(() => 0)],
    ]),
  );
  for (const entry of entries) {
    const group = groupOf(entry);
    const total = totals.get(group)!;
    const percent = percentOf(entry);
    const [up, down] = sums.get(group)!;
    const share = (part: number, i: number): number => (total[i]! === 0 ? 0 : (part / total[i]!) * 100);
    spans.set(
      entry,
      entry.data.map((value, i) => {
        if (value === null) {
          return null;
        }
        const side = value < 0 ? down : up;
        const from = side[i]!;
        side[i] = from + value;
        return percent ? [share(from, i), share(from + value, i)] : [from, from + value];
      }),
    );
  }
  return spans;
}

/**
 * The baselines a stack can stand on, by category, ported from d3-shape 3.2.1's
 * `stackOffsetSilhouette` and `stackOffsetWiggle` (Copyright 2010-2026 Mike Bostock, ISC; see
 * THIRD_PARTY_NOTICES.md) in d3's order of operations, with the series in the order given. A missing
 * value counts as 0, as d3's does; the layers then add up from the baseline, a missing one passing it
 * through, as d3's `stackOffsetNone` adds them, so every edge equals d3's to the last bit, save the
 * sign of a zero: d3 adds a missing value as 0, which turns -0 into 0.
 */
const BASELINES: Record<StackBaseline, (layers: readonly (readonly (number | null)[])[]) => number[]> = {
  // Every category's stack on 0: d3's `stackOffsetNone`.
  zero: (layers) => layers[0]!.map(() => 0),
  // Each category's stack centred on 0.
  silhouette: (layers) =>
    layers[0]!.map((_, j) => {
      let y = 0;
      for (const layer of layers) y += layer[j] ?? 0;
      return -y / 2;
    }),
  // The baseline that minimises the weighted squared slope of the layers' middles, from 0 at the first
  // category (Byron and Wattenberg's streamgraph).
  wiggle: (layers) => {
    const m = layers[0]!.length;
    const base: number[] = [];
    let y = 0;
    for (let j = 1; j < m; ++j) {
      let s1 = 0;
      let s2 = 0;
      for (let i = 0; i < layers.length; ++i) {
        const sij0 = layers[i]![j] ?? 0;
        const sij1 = layers[i]![j - 1] ?? 0;
        let s3 = (sij0 - sij1) / 2;
        for (let k = 0; k < i; ++k) {
          s3 += (layers[k]![j] ?? 0) - (layers[k]![j - 1] ?? 0);
        }
        s1 += sij0;
        s2 += s3 * sij0;
      }
      base[j - 1] = y;
      if (s1) y -= s2 / s1;
    }
    if (m > 0) base[m - 1] = y;
    return base;
  },
};

/** The group a series stacks in: its own, or every one of its type with its stack name in `scope`. */
export function stackGroup(entry: { type: string; index: number; stack: string | undefined }, scope: string): string {
  return `${entry.type}|${scope}|${entry.stack === undefined ? `#${entry.index}` : `@${entry.stack}`}`;
}

/** The total of series stacked together at each category: the sizes of their parts, whatever their signs. */
export function stackTotal(entries: readonly { data: readonly (number | null)[] }[]): number[] {
  return entries[0]?.data.map((_, i) => entries.reduce((sum, entry) => sum + Math.abs(entry.data[i] ?? 0), 0)) ?? [];
}
