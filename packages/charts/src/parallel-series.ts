// Parallel coordinates and parallel sets: rows of values across a list of dimensions, each drawn as a
// vertical axis of its own. A series' rows are read before the dimensions, and placed on them here
// once the chart's axes are read.
import type { CheckedChartBase } from './chart-base.js';
import { categoryOf, checkAxis, MAX_NAME, valueReader, type CheckedBandAxis, type CheckedLinearAxis } from './check-axis.js';
import { PALETTE_PAIRS } from './palette.js';
import { bound, fail, fields, list, MAX_POINTS, MAX_VALUE, MIN_TOTAL, number, shortText, show, text, unique, type Check, type Fields } from './read.js';
import type { AxisTick, NumberFormat, SeriesBase } from './types.js';
import type { SeriesOf } from './validate.js';

/** The fewest dimensions a parallel chart has: one axis alone joins nothing. */
export const MIN_DIMENSIONS = 2;
/** The most dimensions a parallel chart has. */
export const MAX_DIMENSIONS = 12;

interface DimensionBase {
  /** Unique among the dimensions, at most 100 characters: the axis' title, written above it. */
  name: string;
}

/**
 * Values evenly spaced up the axis. Without `min` and `max` it reaches the values of every series on
 * it, rounded out to ticks, as a linear axis does; it does not reach 0 unless they do, or unless they are
 * all one value, which is shown against 0.
 */
export interface ParallelLinearDimension extends DimensionBase {
  type: 'linear';
  min?: number | undefined;
  max?: number | undefined;
  step?: number | undefined;
  ticks?: readonly (number | AxisTick)[] | undefined;
  format?: NumberFormat | undefined;
}

/** Values spaced by their base-10 logarithm, all above 0, as a log axis spaces them. */
export interface ParallelLogDimension extends DimensionBase {
  type: 'log';
  min?: number | undefined;
  max?: number | undefined;
  ticks?: readonly (number | AxisTick)[] | undefined;
  format?: NumberFormat | undefined;
}

/** Categories from the top of the axis down, in their order: 1 to 1,000 unique names. */
export interface ParallelBandDimension extends DimensionBase {
  type: 'band';
  categories: readonly string[];
}

export type ParallelDimension = ParallelLinearDimension | ParallelLogDimension | ParallelBandDimension;

/**
 * The axes of a parallel chart: 2 to 12 dimensions, drawn as vertical axes evenly spaced from left to
 * right in their order, each titled with its name above it.
 */
export interface ParallelAxes {
  dimensions: readonly ParallelDimension[];
}

/**
 * A row of parallel coordinates: one value per dimension, in their order: a number on a linear or log
 * dimension, a category's name on a band one, or `null` for none, which breaks the row's line.
 */
export interface ParallelCoordinatesRow {
  /** At most 100 characters, named in the row's tooltip. Several rows may share one. */
  name?: string | undefined;
  values: readonly (number | string | null)[];
}

/**
 * Rows drawn as lines across the dimensions, all in the series' colour: a series is a group of rows,
 * such as a species. Any number of these series share a chart.
 */
export interface ParallelCoordinatesSeries extends SeriesBase {
  type: 'parallelCoordinates';
  data: readonly ParallelCoordinatesRow[];
}

/** A row of parallel sets: one category per dimension, in their order, and how many it stands for. */
export interface ParallelSetsRow {
  values: readonly string[];
  /**
   * From 0 to 1e15, fractions allowed, and the counts of a series add up to at most 1e15. Defaults to 1,
   * so a row may be one observation or a count.
   */
  count?: number | undefined;
}

/**
 * Rows counted into each band dimension's categories, as bars as tall as their counts, and joined by
 * ribbons between adjacent dimensions, coloured by their category of the first dimension. One such
 * series makes the chart, and it takes no `color`.
 */
export interface ParallelSetsSeries extends SeriesBase {
  type: 'parallelSets';
  data: readonly ParallelSetsRow[];
}

/** A dimension, read: a band, linear or log axis, with its name. */
export type CheckedDimension = (CheckedBandAxis | CheckedLinearAxis) & { name: string };

/** A band dimension, as every dimension of parallel sets is. */
export type BandDimension = Extract<CheckedDimension, { type: 'band' }>;

/** A row of parallel coordinates, placed: a number, a category's index on a band dimension, or null. */
export interface PlacedLine {
  name: string | undefined;
  values: (number | null)[];
}

/** A row of parallel sets, placed: its category's index on each dimension, and its count. */
export interface PlacedSet {
  categories: number[];
  count: number;
}

/** A category of the first dimension of parallel sets that has rows, and so colours ribbons: a legend entry. */
export interface LegendCategory {
  name: string;
  /** Where its name is in the spec. */
  path: string;
}

export interface CheckedParallelCoordinatesChart extends CheckedChartBase {
  system: 'parallelCoordinates';
  dimensions: CheckedDimension[];
  series: SeriesOf<'parallelCoordinates'>[];
  /** Each series' rows, placed, in the order of `series`. */
  lines: PlacedLine[][];
}

export interface CheckedParallelSetsChart extends CheckedChartBase {
  system: 'parallelSets';
  dimensions: BandDimension[];
  /** One series: parallel sets take no other. */
  series: [SeriesOf<'parallelSets'>];
  sets: PlacedSet[];
}

const DIMENSION_KEYS = {
  band: ['type', 'name', 'categories'],
  linear: ['type', 'name', 'min', 'max', 'step', 'ticks', 'format'],
  log: ['type', 'name', 'min', 'max', 'ticks', 'format'],
};

const readDimension = checkAxis(DIMENSION_KEYS, false, (r) => ({ name: r.required('name', text(MAX_NAME)) }));

// A dimension's title is its name, so the axis key a reader would reach for first is refused with why.
const checkDimension: Check<CheckedDimension> = (path, raw) => {
  if (fields(path, raw).has('title')) fail(`${path}.title`, 'must be left out: a dimension is titled by its name');
  return readDimension(path, raw);
};

/** A parallel chart's dimensions, from `axes`, which holds them alone: 2 to 12, their names unique. */
function readDimensions(r: Fields): CheckedDimension[] {
  const axes = r.required('axes', fields);
  axes.allow(['dimensions']);
  const dimensions = axes.required('dimensions', list(MIN_DIMENSIONS, MAX_DIMENSIONS, checkDimension));
  unique(dimensions.map((dimension) => dimension.name), (i) => `axes.dimensions[${i}].name`);
  return dimensions;
}

// A category's name, matched to a dimension's categories once they are read, so it is never drawn and
// never measured.
const categoryName = shortText(MAX_NAME);

// A value of a row of parallel coordinates, read before the dimensions it is placed on.
const lineValue: Check<number | string | null> = (path, raw) => {
  if (raw === null) return null;
  if (typeof raw === 'string') return categoryName(path, raw);
  if (typeof raw === 'number') return number(-MAX_VALUE, MAX_VALUE, 'or a category name or null')(path, raw);
  return fail(path, `must be a number, a category name or null, got ${show(raw)}`);
};

// A value of a row of parallel sets: always a category, as every dimension of parallel sets is a band.
const setValue: Check<string> = (path, raw) =>
  typeof raw === 'string'
    ? categoryName(path, raw)
    : fail(path, `must be a category name: a row of parallel sets has a category in every dimension, got ${show(raw)}`);

/**
 * Charges a row's values as data points before they are read, and a row of none as one: every row read
 * is charged, so a spec of empty rows is bounded as any other.
 */
const chargeRow = (reserve: (count: number) => void) => (count: number): void => reserve(Math.max(1, count));

/**
 * The rows of a parallel coordinates series. A row's values are read up to the chart's point limit, not
 * the dimensions' count, so a row of the wrong length is refused against the dimensions once they are read.
 */
export function readParallelCoordinates(r: Fields, _path: string, reserve: (count: number) => void) {
  return {
    data: r.required('data', list(0, MAX_POINTS, (path, raw) => {
      const row = fields(path, raw);
      row.allow(['name', 'values']);
      return {
        name: row.optional('name', text(MAX_NAME)),
        values: row.required('values', list(0, MAX_POINTS, lineValue, chargeRow(reserve))),
      };
    })),
  };
}

/**
 * The rows of a parallel sets series, charged as rows of parallel coordinates are; a row's `count` is no
 * data point, and 1 where it is left out.
 */
export function readParallelSets(r: Fields, path: string, reserve: (count: number) => void) {
  if (r.has('color')) fail(`${path}.color`, 'must be left out: parallel sets colour each ribbon by its category of the first dimension');
  return {
    data: r.required('data', list(0, MAX_POINTS, (rowPath, raw) => {
      const row = fields(rowPath, raw);
      row.allow(['values', 'count']);
      return {
        values: row.required('values', list(0, MAX_POINTS, setValue, chargeRow(reserve))),
        count: row.optional('count', number(0, MAX_VALUE)) ?? 1,
      };
    })),
    // Found once the dimensions are read (checkParallelSetsChart).
    legendCategories: [] as LegendCategory[],
  };
}

/**
 * Parallel coordinates: the dimensions, and each series' rows placed on them, one value per dimension, a
 * band dimension's values its categories and a continuous one's numbers its axis can show.
 */
export function checkParallelCoordinatesChart(
  r: Fields, base: CheckedChartBase, series: SeriesOf<'parallelCoordinates'>[],
): CheckedParallelCoordinatesChart {
  const dimensions = readDimensions(r);
  const indices = dimensions.map((dimension) => (dimension.type === 'band' ? categoryIndices(dimension) : undefined));
  const lines = series.map((entry) =>
    entry.data.map((row, index) => ({ name: row.name, values: placeLine(row.values, dimensions, indices, `${entry.path}.data[${index}].values`) })));
  return { ...base, system: 'parallelCoordinates', dimensions, series, lines };
}

/**
 * Parallel sets: one series on band dimensions only, its rows placed on them, whose counts add up to
 * something drawable, and whose first dimension's categories with rows are few enough to colour.
 */
export function checkParallelSetsChart(r: Fields, base: CheckedChartBase, series: SeriesOf<'parallelSets'>[]): CheckedParallelSetsChart {
  const dimensions = readDimensions(r).map((dimension) =>
    dimension.type === 'band'
      ? dimension
      : fail(`${dimension.path}.type`, `is "${dimension.kind}", but parallel sets need band dimensions only: each row has a category in every dimension`));
  if (series.length > 1) fail('series', `of parallel sets must be one parallelSets series, got ${series.length}`);
  const entry = series[0]!;
  const indices = dimensions.map(categoryIndices);
  const sets = entry.data.map((row, index) => {
    const path = `${entry.path}.data[${index}].values`;
    checkLength(row.values, dimensions, path);
    return { categories: row.values.map((value, k) => indices[k]!.get(value) ?? categoryOf(dimensions[k]!, value, `${path}[${k}]`)), count: row.count };
  });
  if (sets.length === 0) fail(`${entry.path}.data`, 'has no rows, so nothing can be drawn: parallel sets need at least one');
  const total = sets.reduce((sum, set) => sum + set.count, 0);
  if (total === 0) fail(`${entry.path}.data`, 'has counts adding up to 0, so nothing can be drawn: at least one must be above 0');
  if (total < MIN_TOTAL) fail(`${entry.path}.data`, `has counts adding up to ${total}, too little to draw: they must add up to at least ${MIN_TOTAL}`);
  if (total > MAX_VALUE) fail(`${entry.path}.data`, `has counts adding up to ${total}, more than ${bound(MAX_VALUE)}`);
  const first = dimensions[0]!;
  entry.legendCategories = countsOn(first.categories.length, sets, 0).flatMap((count, i) =>
    (count > 0 ? [{ name: first.categories[i]!, path: `${first.path}.categories[${i}]` }] : []));
  if (entry.legendCategories.length > PALETTE_PAIRS) {
    fail(
      `${first.path}.categories`,
      `has ${entry.legendCategories.length} categories with rows, but parallel sets colour each by the palette, which tells only ${PALETTE_PAIRS} apart`,
    );
  }
  return { ...base, system: 'parallelSets', dimensions, series: [entry], sets };
}

// Fails at `path` unless the row has one value per dimension.
function checkLength(values: readonly unknown[], dimensions: readonly CheckedDimension[], path: string): void {
  if (values.length !== dimensions.length) {
    const what = values.length === 1 ? '1 value' : `${values.length} values`;
    fail(path, `has ${what}, but there are ${dimensions.length} dimensions: give one per dimension, in their order`);
  }
}

/**
 * Each category's index on a band dimension, looked up once per value; a value that is none of them is
 * refused by `categoryOf`, with its message.
 */
function categoryIndices(dimension: BandDimension): ReadonlyMap<unknown, number> {
  return new Map(dimension.categories.map((category, i) => [category, i]));
}

// A row's values on the dimensions: a band dimension's category as its index, a number as it is.
function placeLine(
  values: readonly (number | string | null)[],
  dimensions: readonly CheckedDimension[],
  indices: readonly (ReadonlyMap<unknown, number> | undefined)[],
  path: string,
): (number | null)[] {
  checkLength(values, dimensions, path);
  return values.map((value, k) => {
    const dimension = dimensions[k]!;
    if (value === null) return null;
    if (dimension.type === 'band') return indices[k]!.get(value) ?? categoryOf(dimension, value, `${path}[${k}]`);
    if (typeof value === 'string') fail(`${path}[${k}]`, `must be a number or null, since ${dimension.path} is a ${dimension.kind} dimension, got ${show(value)}`);
    return valueReader(dimension.kind)(`${path}[${k}]`, value);
  });
}

/** How much the rows add up to in each category of dimension `k`, which has `categoryCount` categories. */
export function countsOn(categoryCount: number, sets: readonly PlacedSet[], k: number): number[] {
  const counts = new Array<number>(categoryCount).fill(0);
  for (const set of sets) {
    const category = set.categories[k]!;
    counts[category] = counts[category]! + set.count;
  }
  return counts;
}
