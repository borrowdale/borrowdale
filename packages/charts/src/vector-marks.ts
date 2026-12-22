// The marks of vector series: arrows, spikes and wind barbs, each worked out about its point.
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import { openHead } from './arrow.js';
import type { PlacedOnXY, XYContext } from './cartesian.js';
import type { Reach, Rect } from './frame.js';
import { solid } from './marks.js';
import { hatched, type Paint } from './palette.js';
import { pointTitle } from './scale.js';
import type { SeriesOf } from './validate.js';
import { fivesOfKnots, MAX_LENGTHS, type CheckedVector, type VectorDisplay } from './vector-series.js';

type Vector = Extract<SeriesOf<'cartesian'>, { type: 'vector' }>;

/** The stroke width of arrows and barbs. */
const STROKE = 1.5;
/** The least and the most units the longest arrow is drawn when the spec does not say. */
const ARROWS = [10, 40] as const;
/** The tallest spike when the spec does not say: a share of the plot's shorter side, and at most so many units. */
const SPIKE_SHARE = 1 / 4;
const MAX_SPIKE = 80;
/** Half the width of a spike's foot. */
const HALF_FOOT = 3.5;
/** The dot of an arrow of no length, and the circle of a calm, across. */
const DOT = 3;
const CALM = 9;
/** A barb's shaft is at least this long, and longer where its barbs need it. */
const SHAFT = 34;
/** The shaft left bare between the barbs and the point. */
const BARE = 6;
/** How far a full barb stands off its shaft, and how far along the shaft it leans; a half barb, half of each. */
const BARB = 13;
const LEAN = 5;
/** The shaft one barb takes, and a pennant: its foot and the gap after it. */
const BARB_ROOM = 5;
const PENNANT = 7;
const PENNANT_ROOM = 9;

/** A part of a mark: strokes in the series' colour, filled with it, or hatched as an area is. */
interface Part {
  shape: Extract<Shape, { kind: 'linearPath' | 'polygon' | 'circle' }>;
  look: 'stroke' | 'solid' | 'hatched';
}

/** The parts of a vector drawn at `at` on a plot whose shorter side is `plotSize`. */
const PARTS: Record<VectorDisplay, (entry: Vector, vector: CheckedVector, at: Point, plotSize: number) => Part[]> = {
  arrow: ({ anchor, scale: { count, longest, drawn } }, { length, direction }, at, plotSize) => {
    if (length === 0) return [{ shape: { kind: 'circle', cx: at[0], cy: at[1], diameter: DOT }, look: 'solid' }];
    const most = drawn?.units ?? Math.min(ARROWS[1], Math.max(ARROWS[0], plotSize / Math.sqrt(count)));
    const size = most * (length / longest);
    const behind = { start: 0, middle: size / 2, end: size }[anchor];
    const [from, to] = [along(at, direction, -behind), along(at, direction, size - behind)];
    return [line([from, to]), line(openHead(from, to))];
  },
  spike: ({ scale: { longest, drawn } }, { length, direction }, at, plotSize) => {
    if (length === 0) return [];
    const tip = along(at, direction, (drawn?.units ?? Math.min(MAX_SPIKE, plotSize * SPIKE_SHARE)) * (length / longest));
    return [{ shape: { kind: 'polygon', points: [aside(at, direction, HALF_FOOT), tip, aside(at, direction, -HALF_FOOT)] }, look: 'hatched' }];
  },
  barb: ({ unit, hemisphere }, { length, direction: [right, up] }, at) => {
    if (length === 0) return [{ shape: { kind: 'circle', cx: at[0], cy: at[1], diameter: CALM }, look: 'stroke' }];
    const fives = fivesOfKnots(length, unit);
    const [pennants, full, half] = [Math.floor(fives / 10), Math.floor((fives % 10) / 2), fives % 2];
    // The shaft runs to where the wind comes from, its barbs on the left of the wind, or in the south the right.
    const upwind = [-right, -up] as const;
    const side = hemisphere === 'northern' ? 1 : -1;
    const spot = (distance: number, off: number): Point => aside(along(at, upwind, distance), upwind, side * off);
    const shaft = Math.max(SHAFT, pennants * PENNANT_ROOM + (full + half) * BARB_ROOM + BARE);
    const parts: Part[] = [line([at, spot(shaft, 0)])];
    let from = shaft;
    for (let i = 0; i < pennants; i++, from -= PENNANT_ROOM) {
      parts.push({ shape: { kind: 'polygon', points: [spot(from, 0), spot(from, BARB), spot(from - PENNANT, 0)] }, look: 'solid' });
    }
    for (let i = 0; i < full; i++, from -= BARB_ROOM) parts.push(line([spot(from, 0), spot(from + LEAN, BARB)]));
    // A half barb alone stands in from the shaft's end, so that it is not read as a full one.
    if (fives === 1) from -= BARB_ROOM;
    if (half) parts.push(line([spot(from, 0), spot(from + LEAN / 2, BARB / 2)]));
    return parts;
  },
};

const line = (points: Point[]): Part => ({ shape: { kind: 'linearPath', points }, look: 'stroke' });

/** The point `distance` from `at` in a direction on the page, whose y grows downwards. */
function along([x, y]: Point, [right, up]: CheckedVector['direction'], distance: number): Point {
  return [x + right * distance, y - up * distance];
}

/** The point `distance` to the right of `at`, facing a direction. */
function aside([x, y]: Point, [right, up]: CheckedVector['direction'], distance: number): Point {
  return [x + up * distance, y + right * distance];
}

/** How far a series' vectors reach past their points to each side, on a plot whose shorter side is `plotSize`. */
export function vectorsReach(plotSize: number, entry: Vector, chartStyle: SketchStyle): Reach {
  const { scale } = entry;
  if (!scale.drawn) return sidesOf(plotSize, entry, chartStyle);
  const shortest = { ...entry, scale: { ...scale, drawn: { ...scale.drawn, units: MAX_LENGTHS[0] } } };
  return { ...sidesOf(plotSize, entry, chartStyle), set: { by: scale.drawn, least: () => sidesOf(plotSize, shortest, chartStyle) } };
}

/** The same without the option that sets it. */
function sidesOf(plotSize: number, entry: Vector, chartStyle: SketchStyle): Rect {
  const halfStroke = (entry.style.strokeWidth ?? chartStyle.strokeWidth ?? STROKE) / 2;
  const reach = { left: 0, top: 0, right: 0, bottom: 0 };
  for (const vector of entry.data) {
    for (const { shape } of PARTS[entry.display](entry, vector, [0, 0], plotSize)) {
      const [points, round] = shape.kind === 'circle' ? [[[0, 0] as Point], shape.diameter / 2] : [shape.points, halfStroke];
      for (const [x, y] of points) {
        reach.left = Math.max(reach.left, round - x);
        reach.right = Math.max(reach.right, round + x);
        reach.top = Math.max(reach.top, round - y);
        reach.bottom = Math.max(reach.bottom, round + y);
      }
    }
  }
  return reach;
}

export function drawVectors({ drawing, plot, x, y }: XYContext, { entry }: PlacedOnXY<Vector>, paint: Paint): void {
  const plotSize = Math.min(plot.right - plot.left, plot.bottom - plot.top);
  entry.data.forEach((vector, i) => {
    const [px, py] = vector.at;
    const parts = PARTS[entry.display](entry, vector, [x.scale.at(px), y.scale.at(py)], plotSize);
    if (parts.length === 0) return;
    drawing.mark(`${pointTitle(entry.name, px, py, x.axis, y.axis)}: ${vector.written}`, parts.map(({ shape, look }, k) => {
      const key = [entry.name, i, k];
      if (look === 'stroke') return drawing.outline(shape, { stroke: paint.color, strokeWidth: STROKE }, key, entry.style);
      return drawing.shape(shape, look === 'solid' ? solid(paint.color) : hatched(paint), key, entry.style);
    }));
  });
}
