// Where the series of a cartesian chart lie before any is drawn: the values each spans on its axis, and
// how those that share a band stand or stack in it.
import { bumpSpans } from './bump.js';
import type { AxisKey } from './cartesian-axes.js';
import type { CheckedLinearAxis } from './check-axis.js';
import { stackGroup, stackSpans, type Span } from './stack.js';
import { unhandled } from './statistics/types.js';
import { isStacking, type SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;

/** The axis a series' values are on: none on two band axes, where only cells are drawn. */
export type AxisOf = (entry: CartesianSeries) => CheckedLinearAxis | undefined;

/** What placing a series needs to know of its type. */
export interface SeriesFacts<S extends CartesianSeries> {
  /** Stands on zero, so its value axis always shows zero. */
  zero: boolean;
  /** Takes a slot of its own beside other series in each band, as bars do. */
  slot: boolean;
  /**
   * The data coordinates it spans, for series whose points sit on both continuous axes; others span
   * their categories and value spans.
   */
  points?: (entry: S) => readonly (readonly [number, number, ...number[]])[];
  /** The values it spans on axis `key`, for series whose cells may sit on either axis. */
  values?: (entry: S, key: AxisKey) => readonly number[];
}

type FactsOf = (entry: CartesianSeries) => SeriesFacts<CartesianSeries>;

/** Where a series stands among those that share its bands. */
export interface BandPlace {
  /** Its slot beside other series in each band, as bars stand; -1 for a series without one. */
  slot: number;
  /** Where a stacked monotone area splits its runs (`areaCutsOf`); undefined for every other series. */
  cuts: ReadonlySet<number> | undefined;
  /**
   * Whether it outlines the lower edge of its areas at a category, which no axis or layer below draws
   * there: a range area and a bump band everywhere, and a stream's layer where no layer before it in
   * its stack has a value. `drawArea` draws each stretch of lower edge that touches such a category.
   */
  low: (category: number) => boolean;
}

/** Where each series along a band axis stands in its bands, and how many slots each band is split into. */
export function placeInBands(
  series: readonly CartesianSeries[],
  axisOf: AxisOf,
  factsOf: FactsOf,
): { slotCount: number; placeOf: (entry: CartesianSeries) => BandPlace } {
  const cuts = areaCutsOf(series, axisOf);
  const lowEdges = lowEdgesOf(series, axisOf);
  const slots = slotsOf(series, axisOf, factsOf);
  return {
    slotCount: slots.count,
    placeOf: (entry) => ({
      slot: slots.slotOf(entry),
      cuts: entry.type === 'area' ? cuts.get(stackOf(entry, axisOf)) : undefined,
      low: lowEdges.get(entry) ?? (() => false),
    }),
  };
}

/**
 * Where each bar and area of each category starts and ends on its value axis: stacked by stack name
 * (stacked areas have no negative values), as shares of each stack's total on a percent axis, and
 * from the axis' baseline where it has one. Lines span one value and range areas their pair; bump
 * series span their rank, or the band about it.
 */
export function spansOf(series: readonly CartesianSeries[], axisOf: AxisOf): Map<CartesianSeries, Span[]> {
  const stacking = series.filter(isStacking);
  const spans = new Map<CartesianSeries, Span[]>([
    ...stackSpans(
      stacking,
      (entry) => stackOf(entry, axisOf),
      (entry) => axisOf(entry)?.percent ?? false,
      (entry) => axisOf(entry)?.baseline ?? 'zero',
    ),
    ...bumpSpans(series.filter((entry) => entry.type === 'bump')),
  ]);
  for (const entry of series) {
    switch (entry.type) {
      case 'line':
        spans.set(entry, entry.data.map((value) => (value === null ? null : [value, value])));
        break;
      case 'rangeArea':
      case 'interval':
        spans.set(entry, entry.data.map((pair) => pair && [pair[0], pair[1]]));
        break;
      // Stacked or ranked above.
      case 'bar':
      case 'area':
      case 'histogram':
      case 'bump':
        break;
      // Placed by their own points, values or geometry, not by spans.
      case 'xRange':
      case 'distribution':
      case 'relationship':
      case 'market':
      case 'xyLine':
      case 'xyArea':
      case 'scatter':
      case 'voronoi':
      case 'contour':
      case 'raster':
      case 'vector':
      case 'polygon':
      case 'bubble':
      case 'heatmap':
      case 'horizon':
        break;
      default:
        unhandled(entry);
    }
  }
  return spans;
}

/**
 * Where each series that draws lower edges owns one (`BandPlace.low`): a range area and a bump band at
 * every category, and an area on a baseline other than 0 where it stands on the baseline, at the
 * categories where no area listed before it in its stack has a value.
 */
function lowEdgesOf(series: readonly CartesianSeries[], axisOf: AxisOf): Map<CartesianSeries, (category: number) => boolean> {
  const lowEdges = new Map<CartesianSeries, (category: number) => boolean>();
  // For each stack on a baseline, the categories where an area listed so far has a value.
  const taken = new Map<string, boolean[]>();
  for (const entry of series) {
    if (entry.type === 'rangeArea' || (entry.type === 'bump' && entry.display === 'area')) {
      lowEdges.set(entry, () => true);
    } else if (entry.type === 'area' && (axisOf(entry)?.baseline ?? 'zero') !== 'zero') {
      const stack = stackOf(entry, axisOf);
      const below = taken.get(stack) ?? [];
      const owns = entry.data.map((value, i) => value !== null && !below[i]);
      lowEdges.set(entry, (i) => owns[i] ?? false);
      taken.set(stack, entry.data.map((value, i) => value !== null || (below[i] ?? false)));
    }
  }
  return lowEdges;
}

/**
 * The categories where each monotone area stack splits its runs, by stack: where a layer's run starts
 * or ends, and where a layer's gap starts or ends between layers drawn below and above it. Two layers
 * then curve every edge they share over the same run, so a gap cannot give that edge a different
 * tangent in each; and where the layer under another changes to a different layer from one category
 * to the next, both sides of that step are straight, so the layers cannot cross there. `runsOf`
 * repeats the point at a cut in the runs on both sides of it, and ignores a cut at a run's first or
 * last point.
 */
function areaCutsOf(series: readonly CartesianSeries[], axisOf: AxisOf): Map<string, Set<number>> {
  // Each stack's layers, in the order they stack.
  const stacks = new Map<string, (readonly (number | null)[])[]>();
  for (const entry of series) {
    if (entry.type !== 'area' || entry.stack === undefined || entry.curve !== 'monotone') {
      continue;
    }
    const key = stackOf(entry, axisOf);
    stacks.set(key, [...(stacks.get(key) ?? []), entry.data]);
  }
  const groups = new Map<string, Set<number>>();
  for (const [key, layers] of stacks) {
    const cuts = new Set<number>();
    layers.forEach((data, k) => {
      const below = (i: number): boolean => layers.slice(0, k).some((layer) => layer[i] !== null);
      const above = (i: number): boolean => layers.slice(k + 1).some((layer) => layer[i] !== null);
      data.forEach((value, i) => {
        // Past either end, `data[i - 1]` and `data[i + 1]` are undefined: neither a gap nor a value.
        const bordersValue = (i > 0 && data[i - 1] !== null) || (i + 1 < data.length && data[i + 1] !== null);
        if (value !== null && (data[i - 1] === null || data[i + 1] === null)) {
          cuts.add(i);
        } else if (value === null && bordersValue && below(i) && above(i)) {
          cuts.add(i);
        }
      });
    });
    groups.set(key, cuts);
  }
  return groups;
}

/** The series a bar or area stacks with: its own, or every one of its type on its axis with its stack name. */
function stackOf(entry: Extract<CartesianSeries, { stack: unknown }>, axisOf: AxisOf): string {
  return stackGroup(entry, axisOf(entry)?.path ?? '');
}

/**
 * The lowest and highest value drawn on the axis, counting zero where a series stands on it. A stream
 * graph's areas take in zero too: a silhouette is centred on it, and a wiggle starts from it.
 */
export function extent(
  key: AxisKey,
  axis: CheckedLinearAxis,
  series: readonly CartesianSeries[],
  spans: ReadonlyMap<CartesianSeries, Span[]>,
  axisOf: AxisOf,
  factsOf: FactsOf,
): [number, number] | undefined {
  let low = Infinity;
  let high = -Infinity;
  const take = (value: number): void => {
    low = Math.min(low, value);
    high = Math.max(high, value);
  };
  for (const entry of series) {
    const facts = factsOf(entry);
    if (facts.values) {
      for (const value of facts.values(entry, key)) take(value);
      continue;
    }
    const points = facts.points?.(entry);
    if (points) {
      for (const point of key === 'y2' ? [] : points) take(key === 'x' ? point[0] : point[1]);
      continue;
    }
    // Bins span their outer edges on their own axis; their heights stand on zero on the other, as bars do.
    if (entry.type === 'histogram' && axisOf(entry) !== axis) {
      take(entry.edges[0]!);
      take(entry.edges.at(-1)!);
      continue;
    }
    if (entry.type === 'xRange') {
      for (const item of axisOf(entry) === axis ? entry.data : []) {
        take(item.from);
        take(item.to ?? item.from);
      }
      continue;
    }
    if (axisOf(entry) !== axis) {
      continue;
    }
    if (facts.zero) {
      take(0);
    }
    for (const span of spans.get(entry)!) {
      if (span) {
        take(span[0]);
        take(span[1]);
      }
    }
  }
  return low > high ? undefined : [low, high];
}

/** Series that take a slot of their own stand side by side in a band: the slot of each, and how many. */
function slotsOf(
  series: readonly CartesianSeries[],
  axisOf: AxisOf,
  factsOf: FactsOf,
): { slotOf: (entry: CartesianSeries) => number; count: number } {
  const keyOf = (entry: CartesianSeries): string =>
    'stack' in entry ? stackOf(entry, axisOf) : `#${entry.index}`;
  const keys = [...new Set(series.filter((entry) => factsOf(entry).slot &&
    !((entry.type === 'interval' || entry.type === 'xRange') && entry.overlay)).map(keyOf))];
  return { slotOf: (entry) => keys.indexOf(keyOf(entry)), count: keys.length };
}
