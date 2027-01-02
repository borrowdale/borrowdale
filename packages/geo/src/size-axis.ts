// How sizes become bubbles, spikes, pies or flows: one scale for the whole map.
import {
  aSeries, fail, fields, formatValue, MAX_NAME, number, readNumberFormat, text, writesExactly, type Extent, type Fields,
} from '@borrowdale/charts/internal';
import type { Point, Shape } from '@borrowdale/core';
import { markedSeries, SIZED_TYPES, type CheckedMapSeries, type MarkedSeriesType, type PlaceSeriesType, type SeriesOf } from './map-series.js';
import type { Sizes } from './series-kind.js';

/** How sizes become marks. */
interface Scale {
  /** How wide or how high the mark of the largest size is where the spec does not say, and the most of the drawing's shorter side it takes. */
  largest: number;
  share: number;
  /** How wide or how high the mark of a share of the largest size is, as a share of that one's. */
  grown: (share: number) => number;
  /** How wide or how high the mark of any size is at least. */
  least: number;
  /** The sizes in the legend: each at most this share of the one before it, for marks that are told apart. */
  next: number;
}

/** How a mark stands on its place: round about it, or as a spike on its foot. */
export interface Stand {
  /** How far a mark so wide or so high reaches from its place. */
  reach: (extent: number) => Extent;
  shape: (at: Point, extent: number) => Shape;
}

// Half the width of a spike's foot.
const HALF_FOOT = 3.5;
export const CIRCLE: Stand = {
  reach: (extent) => ({ left: extent / 2, right: extent / 2, up: extent / 2, down: extent / 2 }),
  shape: ([cx, cy], diameter) => ({ kind: 'circle', cx, cy, diameter }),
};
export const TRIANGLE: Stand = {
  reach: (extent) => ({ left: HALF_FOOT, right: HALF_FOOT, up: extent, down: 0 }),
  shape: ([x, y], height) => ({ kind: 'polygon', points: [[x - HALF_FOOT, y], [x, y - height], [x + HALF_FOOT, y]] }),
};
/** How the marks of each type stand on their places. A `Record`, so a type added without it fails to compile. */
export const STANDS: Readonly<Record<PlaceSeriesType, Stand>> = { points: CIRCLE, bubble: CIRCLE, spike: TRIANGLE, pie: CIRCLE };

/** The types that can be on the size axis: those whose marks do not always have an extent of their own. */
export type SizedSeriesType = { [K in MarkedSeriesType]: SeriesOf<K>['extent'] extends number ? never : K }[MarkedSeriesType];

/** Areas follow sizes. */
const ROUND: Scale = { largest: 40, share: 1 / 8, grown: Math.sqrt, least: 0, next: 1 / 4 };
/**
 * The scale of each type: the areas of circles follow sizes, and so do the heights of spikes and the widths of flows. A
 * flow thinner than a unit could hardly be seen.
 */
const SCALES: Readonly<Record<SizedSeriesType, Scale>> = {
  bubble: ROUND,
  pie: ROUND,
  spike: { largest: 80, share: 1 / 4, grown: (share) => share, least: 0, next: 1 / 2 },
  flow: { largest: 16, share: 1 / 25, grown: (share) => share, least: 1, next: 1 / 2 },
};

/** The scale of a map's sizes. */
export interface CheckedSizeAxis extends Sizes {
  type: SizedSeriesType;
  /** The round sizes that the legend shows, the largest first: none where nothing has a size. */
  shown: readonly number[];
  /** The largest size of the map, whether it is in view or not. */
  most: number;
  /** How wide or how high the mark of the largest size is. */
  largest: number;
}

const LARGEST = [4, 400] as const;

/** The scale of the sizes of `series`, or nothing for a map without. */
export function checkSizeAxis(r: Fields, series: readonly CheckedMapSeries[], shorter: number): CheckedSizeAxis | undefined {
  const sized = markedSeries(series).filter((entry): entry is SeriesOf<SizedSeriesType> => entry.extent === undefined);
  const first = sized[0];
  if (first === undefined) return r.optional('sizeAxis', (path) => fail(path, `needs a series with sizes: ${SIZED_TYPES.join(', ')}`));
  const other = sized.find(({ type }) => type !== first.type);
  if (other) {
    fail(other.path, `is ${aSeries(other.type)}, which cannot be on the size axis beside ${first.path}, ${aSeries(first.type)}: the axis serves one type of series at a time`);
  }
  const given = r.optional('sizeAxis', fields);
  given?.allow(['title', 'format', 'largest']);
  // With a value beside it, a tooltip has to say which of the two is the size.
  if (sized.some(({ values, marks }) => values && marks.length > 0)) r.required('sizeAxis', fields).required('title', text(MAX_NAME));
  const format = readNumberFormat(given ?? fields('', {}));
  const scale = SCALES[first.type];
  const most = sized.reduce((above, { marks }) => marks.reduce((high, { size = 0 }) => Math.max(high, size), above), 0);
  return {
    type: first.type,
    shown: roundSizes(most, scale.next, format.decimals),
    title: given?.optional('title', text(MAX_NAME)),
    format: (size) => formatValue(size, format),
    most,
    largest: given?.optional('largest', number(...LARGEST)) ?? Math.min(scale.largest, shorter * scale.share),
  };
}

/** How wide or how high the mark of a size is. */
export const markSize = ({ type, most, largest }: CheckedSizeAxis, size: number): number =>
  (size === 0 ? 0 : Math.max(SCALES[type].least, largest * SCALES[type].grown(size / most)));

/** The largest of 1, 2 and 5 times a power of ten that is not above `value`. */
function roundBelow(value: number): number {
  // Counted, as the engine's own logarithm can differ in the last digit, and so in the power.
  let power = 0;
  while (Number(`1e${power}`) > value) power--;
  while (Number(`1e${power + 1}`) <= value) power++;
  return [5, 2, 1].map((times) => Number(`${times}e${power}`)).find((round) => round <= value)!;
}

/** Three round sizes up to `most`, each at most `next` of the one before it. One that so many `decimals` would write as another is left out. */
function roundSizes(most: number, next: number, decimals: number | undefined): number[] {
  if (most === 0) return [];
  const first = roundBelow(most);
  const second = roundBelow(first * next);
  return [first, second, roundBelow(second * next)].filter((size) => decimals === undefined || writesExactly(size, decimals));
}
