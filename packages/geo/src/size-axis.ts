// How sizes become bubbles, spikes or pies: one scale for the whole map, and what the legend shows of it.
import {
  aSeries, fail, fields, formatValue, INK, MAX_NAME, number, readNumberFormat, START, text, writesExactly, type Drawing, type Extent, type Fields, type LegendItem,
} from '@borrowdale/charts/internal';
import type { Point, Shape } from '@borrowdale/core';
import { placeSeries, SIZED_TYPES, type CheckedMapSeries, type PlaceSeriesType } from './map-series.js';
import type { Sizes } from './series-kind.js';

/** How a mark stands on its place: round about it, or as a spike on its foot. */
export interface Form {
  /** How wide or how high the mark of the largest size is where the spec does not say, and the most of the drawing's shorter side it takes. */
  largest: number;
  share: number;
  /** How wide or how high the mark of a share of the largest size is, as a share of that one's. */
  grown: (share: number) => number;
  /** The sizes in the legend: each at most this share of the one before it, for marks that are told apart, and how far apart they stand. */
  next: number;
  apart: number;
  /** How far a mark so wide or so high reaches from its place. */
  reach: (extent: number) => Extent;
  shape: (at: Point, extent: number) => Shape;
}

// Half the width of a spike's foot.
const HALF_FOOT = 3.5;
/** Areas follow sizes. */
const ROUND: Form = {
  largest: 40, share: 1 / 8, grown: Math.sqrt, next: 1 / 4, apart: 0,
  reach: (extent) => ({ left: extent / 2, right: extent / 2, up: extent / 2, down: extent / 2 }),
  shape: ([cx, cy], diameter) => ({ kind: 'circle', cx, cy, diameter }),
};
/** Heights follow sizes. */
const SPIKE: Form = {
  largest: 80, share: 1 / 4, grown: (share) => share, next: 1 / 2, apart: 12,
  reach: (extent) => ({ left: HALF_FOOT, right: HALF_FOOT, up: extent, down: 0 }),
  shape: ([x, y], height) => ({ kind: 'polygon', points: [[x - HALF_FOOT, y], [x, y - height], [x + HALF_FOOT, y]] }),
};
/** The form of the marks of each type. A `Record`, so a type added without its form fails to compile. */
export const FORMS: Readonly<Record<PlaceSeriesType, Form>> = { points: ROUND, bubble: ROUND, spike: SPIKE, pie: ROUND };

/** The scale of a map's sizes. */
export interface CheckedSizeAxis extends Sizes {
  form: Form;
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
  const sized = placeSeries(series).filter(({ symbolSize }) => symbolSize === undefined);
  const first = sized[0];
  if (first === undefined) return r.optional('sizeAxis', (path) => fail(path, `needs a series with sizes: ${SIZED_TYPES.join(', ')}`));
  const other = sized.find(({ type }) => type !== first.type);
  if (other) {
    fail(other.path, `is ${aSeries(other.type)}, which cannot be on the size axis beside ${first.path}, ${aSeries(first.type)}: the axis serves one type of series at a time`);
  }
  const given = r.optional('sizeAxis', fields);
  given?.allow(['title', 'format', 'largest']);
  // With a value beside it, a tooltip has to say which of the two is the size.
  if (sized.some(({ values, places }) => values && places.length > 0)) r.required('sizeAxis', fields).required('title', text(MAX_NAME));
  const format = readNumberFormat(given ?? fields('', {}));
  const form = FORMS[first.type];
  const most = sized.reduce((above, { places }) => places.reduce((high, { size = 0 }) => Math.max(high, size), above), 0);
  return {
    form,
    shown: roundSizes(most, form.next, format.decimals),
    title: given?.optional('title', text(MAX_NAME)),
    format: (size) => formatValue(size, format),
    most,
    largest: given?.optional('largest', number(...LARGEST)) ?? Math.min(form.largest, shorter * form.share),
  };
}

/** How wide or how high the mark of a size is. */
export const markSize = ({ form, most, largest }: CheckedSizeAxis, size: number): number => (size === 0 ? 0 : largest * form.grown(size / most));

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

const MARK = { stroke: INK, strokeWidth: 1 };
const LEADER = { stroke: '#999999', strokeWidth: 0.7 };
// The room between the marks and their numbers, and that between a leader and its number.
const LEAD = 12;
const LEADER_GAP = 3;

/**
 * The size axis in the legend: its title over the marks of its round sizes on one foot, circles inside one another or
 * spikes side by side, each with its number at its top.
 */
export function sizeItem(drawing: Drawing, axis: CheckedSizeAxis, row: number): LegendItem {
  const { form, title, format, shown } = axis;
  const steps = shown.map((size) => ({ extent: markSize(axis, size), written: format(size) }));
  const line = drawing.lineHeight();
  const tallest = steps[0]!.extent;
  // Each number stands level with the top of its mark, or a line under the one above it.
  const levels = steps.reduce<number[]>((above, { extent }) => [...above, Math.max(tallest - extent, (above.at(-1) ?? -line) + line)], []);
  const foremost = form.reach(tallest);
  const across = foremost.left + foremost.right + (steps.length - 1) * form.apart;
  const heading = title === undefined ? undefined : drawing.fit(title, row, 'sizeAxis.title');
  const head = (heading === undefined ? 0 : line) + line / 2;
  const height = head + Math.max(tallest, levels.at(-1)! + line / 2);
  return {
    what: 'the size axis',
    width: Math.max(heading === undefined ? 0 : drawing.width(heading), across + LEAD + Math.max(...steps.map(({ written }) => drawing.width(written)))),
    height,
    draw: (left, middle) => {
      const top = middle - height / 2;
      if (heading !== undefined) drawing.push(drawing.text(heading, { ...START, x: left, y: top + line / 2 }));
      const foot = top + head + tallest;
      const right = left + across + LEAD;
      steps.forEach(({ extent, written }, i) => {
        const x = left + foremost.left + i * form.apart;
        const y = top + head + levels[i]!;
        drawing.push(
          drawing.outline(form.shape([x, foot - form.reach(extent).down], extent), MARK, ['legend', 'sizeAxis', i]),
          drawing.outline({ kind: 'line', x1: x, y1: foot - extent, x2: right - LEADER_GAP, y2: y }, LEADER, ['legend', 'sizeAxis', i, 'leader']),
          drawing.text(written, { ...START, x: right, y }),
        );
      });
    },
  };
}
