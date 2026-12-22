// Reading vector series: a length and a direction at each point, drawn as arrows, spikes or wind barbs.
import { atan2 } from '@borrowdale/core/math';
import { anyValue, readerOn, readNumberFormat, type CheckedFormat, type CheckedLinearAxis } from './check-axis.js';
import { roundingTo } from './decimals.js';
import type { ReachOption } from './frame.js';
import { onCircle, RADIANS } from './geometry.js';
import { coordinates, fail, list, MAX_POINTS, MAX_VALUE, number, oneOf, readEach, type Fields } from './read.js';
import { formatValue } from './scale.js';
import { displayKeys, keyOf, type Choices } from './statistics/types.js';
import type { ChartValue, NumberFormat, SeriesBase } from './types.js';
import type { SeriesOf } from './validate.js';

/** How many knots one of each unit of speed is: a knot is 1.852 km/h. */
const KNOTS = { knots: 1, 'm/s': 3.6 / 1.852, 'km/h': 1 / 1.852, mph: 1.609344 / 1.852 } as const;
export type SpeedUnit = keyof typeof KNOTS;
const SPEED_UNITS = Object.keys(KNOTS) as SpeedUnit[];

/** The fastest wind a barb shows, in knots: six pennants. */
const MAX_KNOTS = 300;
/** The least and the most units the longest arrow or spike may be drawn. */
export const MAX_LENGTHS = [1, 1_000] as const;

/** Drops the rounding error of a sum or a product of speeds or degrees, far below a billionth. */
const withoutError = roundingTo(1e-9);

interface VectorOptions {
  /** Which part of an arrow stands on the vector's place: its `middle` (the default), its `start` or its `end`, the tip. */
  anchor?: 'start' | 'middle' | 'end' | undefined;
  /**
   * How long the longest arrow or spike of the chart is drawn, 1 to 1,000 units. By default about the space
   * between arrows, 10 to 40, or for spikes a quarter of the plot's shorter side, at most 80. Every arrow series of
   * a chart has one scale, and every spike series another, so series of one scale that give it give the same.
   */
  maxLength?: number | undefined;
  /** The unit of a barb's lengths. Defaults to `m/s`. At most 300 knots, about 154 m/s. */
  unit?: SpeedUnit | undefined;
  /**
   * The hemisphere of the wind. Facing downwind, barbs stand on the left of the shaft in the `northern` (the
   * default) and on the right in the `southern`: the side of lower pressure.
   */
  hemisphere?: 'northern' | 'southern' | undefined;
}

/** The displays and the options each takes beyond those of all three. */
const VECTOR_DISPLAYS = {
  arrow: ['anchor', 'maxLength'],
  spike: ['maxLength'],
  barb: ['unit', 'hemisphere'],
} as const satisfies Record<string, readonly (keyof VectorOptions)[]>;
export type VectorDisplay = keyof typeof VECTOR_DISPLAYS;
export const VECTOR_KEYS = ['given', 'format', ...displayKeys(VECTOR_DISPLAYS)];

/**
 * A length and a direction at each point. `display` picks the drawing: an `arrow` (the default), its length in
 * proportion to the vector's; a `spike`, a narrow triangle with its foot on the vector's place, as tall as it is long; or
 * a `barb`, as on weather maps: a shaft toward where the wind comes from, with a half barb for 5 knots, a full one
 * for 10 and a pennant for 50, to the nearest 5 knots, and a circle for no wind. For a value alone, give a spike
 * `[x, y, 0, value]`: it stands up, or down for a value below 0. Directions are those on the page, whatever the
 * scales of the axes. Needs both axes continuous: linear, log, square-root or time.
 */
export type VectorSeries = SeriesBase & {
  type: 'vector';
  /**
   * How `data` gives each vector: by default `[x, y, u, v]`, with `u` to the right and `v` up. With `to` or
   * `from`, `[x, y, length, degrees]`, the direction it points to or comes from, clockwise from straight up
   * (north), 0 to 360.
   */
  given?: 'to' | 'from' | undefined;
  data: readonly (readonly [x: ChartValue, y: ChartValue, uOrLength: number, vOrDegrees: number])[];
  /**
   * How tooltips write the lengths. A barb's `suffix` defaults to a space and its `unit`. A length worked out from
   * `u` and `v` is written to a thousandth of the longest in its series, or finer.
   */
  format?: NumberFormat | undefined;
} & (
  | ({ display?: 'arrow' | undefined } & Pick<VectorOptions, (typeof VECTOR_DISPLAYS)['arrow'][number]>)
  | Choices<'display', VectorOptions, Omit<typeof VECTOR_DISPLAYS, 'arrow'>>
);

/**
 * A vector at its place: its length, and its direction on the page as a unit vector, right and up, which nothing
 * reads for a length of 0.
 */
export interface CheckedVector {
  at: [x: number, y: number];
  length: number;
  direction: readonly [right: number, up: number];
  /** Its length and direction as a tooltip writes them. */
  written: string;
}

/** What every arrow series of a chart, or every spike series, shares, so that equal lengths draw equal. */
interface VectorScale {
  /** How many vectors they have. */
  count: number;
  /** The longest of them. */
  longest: number;
  /** How long it is drawn, where the spec says. */
  drawn: ReachOption | undefined;
}

/** A vector as `data` gives it, by its components or by its length and direction. */
const COMPONENTS = coordinates(['x', 'y', 'u', 'v'], { u: anyValue, v: anyValue });
const DIRECTED = coordinates(['x', 'y', 'length', 'degrees'], { length: number(0, MAX_VALUE), degrees: number(0, 360) });
/** One of these, its place carried until the axes are known. */
type Entry = readonly [x: number, y: number, uOrLength: number, vOrDegrees: number];

/** The displays that take an option. */
const takersOf = (option: keyof VectorOptions) =>
  (Object.keys(VECTOR_DISPLAYS) as VectorDisplay[]).filter((display) => (VECTOR_DISPLAYS[display] as readonly string[]).includes(option));

export function readVector(r: Fields, path: string, reserve: (count: number) => void) {
  const display = r.optional('display', keyOf(VECTOR_DISPLAYS)) ?? 'arrow';
  const extra = Object.values(VECTOR_DISPLAYS).flat().find((key) => r.has(key) && !takersOf(key).includes(display));
  if (extra !== undefined) fail(`${path}.${extra}`, `is for ${takersOf(extra).map((taker) => `${taker}s`).join(' and ')}, but the display is ${display}`);
  const given = r.optional('given', oneOf(['to', 'from'] as const));
  const unit = r.optional('unit', oneOf(SPEED_UNITS)) ?? 'm/s';
  const format = readNumberFormat(r, display === 'barb' ? ` ${unit}` : '');
  const entries = r.required('data', list(0, MAX_POINTS, given === undefined ? COMPONENTS : DIRECTED, reserve));
  const data = given === undefined ? composed(entries, display, format) : directed(entries, given, display, format);
  if (display === 'barb') {
    data.forEach(({ length }, i) => {
      if (knotsOf(length, unit) > MAX_KNOTS) fail(`${path}.data[${i}]`, `is ${formatValue(length)} ${unit}, more than the ${MAX_KNOTS} knots a barb shows`);
    });
  }
  // Shared with the chart's other series of this display once all are read (shareVectorScales).
  const units = r.optional('maxLength', number(...MAX_LENGTHS));
  const drawn = units === undefined ? undefined : { path: `${path}.maxLength`, units };
  const scale: VectorScale = { count: data.length, longest: longestOf(data), drawn };
  return {
    display,
    anchor: r.optional('anchor', oneOf(['start', 'middle', 'end'] as const)) ?? 'middle',
    unit,
    hemisphere: r.optional('hemisphere', oneOf(['northern', 'southern'] as const)) ?? 'northern',
    scale,
    data,
  };
}

const longestOf = (data: readonly { length: number }[]): number => data.reduce((longest, { length }) => Math.max(longest, length), 0);

/** Vectors given by their components. */
function composed(entries: readonly Entry[], display: VectorDisplay, format: CheckedFormat): CheckedVector[] {
  const vectors = entries.map(([x, y, u, v]) => ({ at: [x, y] as [number, number], u, v, ...lengthAndDirection(u, v) }));
  // A length worked out from its components is stated to a thousandth of the longest of its series, or finer.
  const stated = roundingTo(longestOf(vectors) / 1000);
  // A barb is named by where its wind comes from.
  const [way, turn] = display === 'barb' ? ['from', -1] as const : ['towards', 1] as const;
  return vectors.map(({ at, u, v, length, direction }) => {
    const [right, up] = direction;
    // A spike straight up stands for a value, not a direction, and one straight down for a value below 0.
    const written = display === 'spike' && u === 0 ? formatValue(v, format)
      : tooltipOf(length, way, bearingOf(turn * right, turn * up), format, stated(length));
    return { at, length, direction, written };
  });
}

/** Vectors given by their length and where they point `to` or come `from`. */
function directed(entries: readonly Entry[], given: 'to' | 'from', display: VectorDisplay, format: CheckedFormat): CheckedVector[] {
  // Barbs, as winds are, and vectors given so are named by where they come from.
  const way = display === 'barb' || given === 'from' ? 'from' : 'towards';
  const asGiven = (way === 'from') === (given === 'from');
  return entries.map(([x, y, length, degrees]) => {
    const [right, down] = onCircle(degrees);
    const direction = given === 'to' ? [right, -down] as const : [-right, down] as const;
    return { at: [x, y], length, direction, written: tooltipOf(length, way, asGiven ? degrees : opposite(degrees), format) };
  });
}

/**
 * A vector's length, as `stated`, and its direction as its tooltip writes them. A length of 0 has no direction; one
 * stated as 0 has.
 */
function tooltipOf(length: number, way: 'from' | 'towards', degrees: number, format: CheckedFormat, stated = length): string {
  const text = formatValue(stated, format);
  // Degrees take the separators of the series' format, and none of what it says of lengths.
  return length === 0 ? text : `${text} ${way} ${formatValue(degrees, { ...format, decimals: undefined, prefix: '', suffix: '' })}°`;
}

/**
 * The length of a vector and its direction, worked out from its components over the larger of them, so that
 * squaring them neither overflows nor vanishes.
 */
function lengthAndDirection(u: number, v: number): Pick<CheckedVector, 'length' | 'direction'> {
  const larger = Math.max(Math.abs(u), Math.abs(v));
  if (larger === 0) return { length: 0, direction: [0, 0] };
  const [a, b] = [u / larger, v / larger];
  const size = Math.sqrt(a * a + b * b);
  return { length: larger * size, direction: [a / size, b / size] };
}

/** A direction in whole degrees clockwise from straight up, 0 to 359. */
function bearingOf(right: number, up: number): number {
  return (Math.round(atan2(right, up) / RADIANS) + 360) % 360;
}

/** The direction the other way about: 10.1 for 190.1. */
const opposite = (degrees: number): number => withoutError((degrees + 180) % 360);

/** Reads the vectors' points by the axes they are on. */
export function resolveVectors(data: readonly CheckedVector[], path: string, axes: { x: CheckedLinearAxis; y: CheckedLinearAxis }): void {
  readEach(data.map(({ at }) => at), path, [readerOn(axes.x), readerOn(axes.y)]);
}

/**
 * Gives every arrow series of a chart one scale, and every spike series another, so that equal lengths draw
 * equal in each. Two that say how long the longest is drawn must agree.
 */
export function shareVectorScales(series: readonly Extract<SeriesOf<'cartesian'>, { type: 'vector' }>[]): void {
  for (const display of ['arrow', 'spike'] as const) {
    const sharing = series.filter((entry) => entry.display === display);
    const [first, ...others] = sharing.flatMap(({ scale }) => scale.drawn ?? []);
    const other = others.find(({ units }) => units !== first!.units);
    if (other) fail(other.path, `is ${other.units}, but ${first!.path} is ${first!.units}: the chart's ${display}s have one scale`);
    const data = sharing.flatMap((entry) => entry.data);
    const shared: VectorScale = { count: data.length, longest: longestOf(data), drawn: first };
    for (const entry of sharing) entry.scale = shared;
  }
}

/** A speed in knots: 2.5 for 4.63 km/h. */
const knotsOf = (length: number, unit: SpeedUnit): number => withoutError(length * KNOTS[unit]);

/** A speed as a barb shows it: in fives of knots. */
export function fivesOfKnots(length: number, unit: SpeedUnit): number {
  return Math.round(knotsOf(length, unit) / 5);
}
