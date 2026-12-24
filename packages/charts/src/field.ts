// A field where it is drawn: its values on a lattice of columns and rows placed on the plot. A grid's are
// its own; samples are filled in to an even one, from the triangles that join them or the nearest of
// them, measured on the plot, as a Voronoi series measures, so that it does not matter how the units of x
// and y compare. Only + − × ÷ and Math's exact rounding, min and max are used.
import type { Point } from '@borrowdale/core';
import type { Lattice } from './contour-geometry.js';
import { roundingTo } from './decimals.js';
import { apart, Delaunay } from './delaunay.js';
import { MAX_COLUMNS, type CheckedField, type Interpolation } from './field-series.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { spanAt } from './polygon.js';
import { fail } from './read.js';
import type { PlacedScale } from './scale.js';

/** A lattice of values, with where each column lies across the plot and each row down it. */
export interface PlacedField {
  lattice: Lattice;
  x: readonly number[];
  y: readonly number[];
  /** One of its values as a tooltip states it: a given value as it is, a filled-in one rounded. */
  stated: (value: number) => number;
}

/**
 * The field on the plot. Samples are filled in over the box round them: to its edges, or for a field drawn
 * in cells to the middles of even cells that fill it. The places count toward what a drawing may fill in.
 */
export function placeField(
  field: CheckedField, path: string, { x, y, drawing }: Record<'x' | 'y', { scale: Pick<PlacedScale, 'at'> }> & { drawing: Pick<Drawing, 'filling'> },
): PlacedField {
  if (field.kind === 'grid') {
    return {
      lattice: { columns: field.x.length, rows: field.y.length, values: Float64Array.from(field.values.flat(), (value) => value ?? NaN) },
      x: field.x.map((place) => x.scale.at(place)),
      y: field.y.map((place) => y.scale.at(place)),
      stated: asGiven,
    };
  }
  const points = field.points.map(([px, py]): Point => [x.scale.at(px), y.scale.at(py)]);
  apart(points, `${path}.data`, 'a field needs its samples apart');
  const box = boxRound(points);
  const [width, height] = [box.right - box.left, box.bottom - box.top];
  if (!(width > 0 && height > 0)) fail(`${path}.data`, 'needs samples spread along both axes');
  const cells = field.drawn === 'in-cells';
  // As near to square as whole rows allow.
  const rows = Math.min(MAX_COLUMNS, Math.max(2, Math.round((field.columns * height) / width)));
  drawing.filling.take(field.columns * rows);
  const along = (from: number, length: number, count: number): number[] =>
    Array.from({ length: count }, (_, i) => from + (length * (cells ? i + 0.5 : i)) / (cells ? count : count - 1));
  const [columnsAt, rowsAt] = [along(box.left, width, field.columns), along(box.top, height, rows)];
  const given = field.points.map(([, , value]) => value);
  const values = INTERPOLATORS[field.interpolate](points, given, columnsAt, rowsAt, `${path}.data`);
  // The nearest sample's value is a given one.
  const stated = field.interpolate === 'nearest' ? asGiven : roundedFor(given);
  return { lattice: { columns: field.columns, rows, values }, x: columnsAt, y: rowsAt, stated };
}

const asGiven = (value: number): number => value;

/**
 * Rounds to a thousandth of the values' range, or finer: finer than a colour shows, and coarser than the
 * arithmetic's own rounding. Values all the same fill in exactly.
 */
function roundedFor(values: readonly number[]): (value: number) => number {
  return roundingTo((Math.max(...values) - Math.min(...values)) / 1000);
}

function boxRound(points: readonly Point[]): Rect {
  const box: Rect = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const [x, y] of points) {
    [box.left, box.right] = [Math.min(box.left, x), Math.max(box.right, x)];
    [box.top, box.bottom] = [Math.min(box.top, y), Math.max(box.bottom, y)];
  }
  return box;
}

/**
 * Fills in a value at every crossing of increasing `x` and `y` from those at `points`: NaN where it gives
 * none.
 */
type Interpolator = (points: readonly Point[], values: readonly number[], x: readonly number[], y: readonly number[], path: string) => Float64Array;

const INTERPOLATORS: Record<Interpolation, Interpolator> = { linear: acrossTriangles, nearest: fromNearest };

/** Straight across each triangle of the samples' Delaunay triangulation; nothing outside them all. */
function acrossTriangles(...[points, values, x, y, path]: Parameters<Interpolator>): Float64Array {
  const { triangles, collinear } = new Delaunay(new Float64Array(points.flat()));
  if (triangles.length === 0 || collinear) fail(path, 'needs at least 3 samples that are not all on one line, to join them in triangles');
  const filled = new Float64Array(x.length * y.length).fill(NaN);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [triangles[t]!, triangles[t + 1]!, triangles[t + 2]!];
    const corners = [points[a]!, points[b]!, points[c]!] as const;
    const [[ax, ay], [bx, by], [cx, cy]] = corners;
    const area = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (area === 0) continue;
    const [top, bottom] = [Math.min(ay, by, cy), Math.max(ay, by, cy)];
    const [firstRow, lastRow] = within(y, top, bottom);
    for (let row = firstRow; row <= lastRow; row++) {
      // Between the top and the bottom, so the triangle has a span there.
      const [firstColumn, lastColumn] = within(x, ...spanAt(corners, Math.min(bottom, Math.max(top, y[row]!)))!);
      for (let column = firstColumn; column <= lastColumn; column++) {
        const [dx, dy] = [x[column]! - cx, y[row]! - cy];
        const u = ((by - cy) * dx + (cx - bx) * dy) / area;
        const v = ((cy - ay) * dx + (ax - cx) * dy) / area;
        // A crossing on the side two triangles share can miss both by rounding.
        if (u >= -ON_SIDE && v >= -ON_SIDE && 1 - u - v >= -ON_SIDE) {
          filled[row * x.length + column] = between(values[a]!, values[b]!, values[c]!, u, v);
        }
      }
    }
  }
  return filled;
}

/**
 * The value at a place whose shares of a triangle's corners are `u` of `a`, `v` of `b` and the rest of `c`. A
 * share within ON_SIDE of none is none: a place on a side lies between that side's two values, and one at a
 * corner has that corner's. So values that are equal there fill in exactly that value, which puts a flat
 * stretch at a level on the right side of it.
 */
function between(a: number, b: number, c: number, u: number, v: number): number {
  const [offA, offB, offC] = [u <= ON_SIDE, v <= ON_SIDE, 1 - u - v <= ON_SIDE];
  if (offA) return offB ? c : offC ? b : c + v * (b - c);
  if (offB) return offC ? a : c + u * (a - c);
  return offC ? a + v * (b - a) : c + u * (a - c) + v * (b - c);
}

/** The value of the nearest sample at each place: of two as near the first, and of more of them one. */
function fromNearest(...[points, values, x, y]: Parameters<Interpolator>): Float64Array {
  const filled = new Float64Array(x.length * y.length);
  const order = points.map((_, i) => i).sort((i, j) => points[i]![0] - points[j]![0] || i - j);
  y.forEach((at, row) => {
    // How far each sample is above or below the row, squared.
    const away = points.map(([, py]) => (py - at) * (py - at));
    const nearest = nearestAlong(points, order, away);
    let k = 0;
    x.forEach((along, column) => {
      while (k < nearest.length - 1 && nearest[k + 1]!.from <= along) k++;
      // Those either side can be as near, or nearer by rounding: of two as near, the first sample.
      let best = nearest[k]!.sample;
      let least = Infinity;
      for (let i = Math.max(0, k - 1); i <= Math.min(k + 1, nearest.length - 1); i++) {
        const { sample } = nearest[i]!;
        const squared = (points[sample]![0] - along) * (points[sample]![0] - along) + away[sample]!;
        if (squared < least || (squared === least && sample < best)) [best, least] = [sample, squared];
      }
      filled[row * x.length + column] = values[best]!;
    });
  });
  return filled;
}

/**
 * The samples that are nearest somewhere along a row, from left to right, and where each starts to be: where it
 * draws level with the one before it. `order` lists the samples from left to right, and `away` how far each
 * is from the row, squared. One pass over the samples, however they lie.
 */
function nearestAlong(points: readonly Point[], order: readonly number[], away: readonly number[]): { sample: number; from: number }[] {
  const nearest: { sample: number; from: number }[] = [];
  for (const sample of order) {
    // Of samples one above another, only the nearest to the row, or the first of two as near.
    if (nearest.length > 0 && points[nearest.at(-1)!.sample]![0] === points[sample]![0]) {
      if (away[sample]! >= away[nearest.at(-1)!.sample]!) continue;
      nearest.pop();
    }
    // Where this one draws level with the last of those before it.
    const level = (): number => {
      const last = nearest.at(-1);
      if (last === undefined) return -Infinity;
      const [left, right] = [points[last.sample]![0], points[sample]![0]];
      return (left + right) / 2 + (away[sample]! - away[last.sample]!) / (2 * (right - left));
    };
    // One before it that starts no earlier than that is nowhere the nearest.
    while (nearest.length > 0 && level() <= nearest.at(-1)!.from) nearest.pop();
    nearest.push({ sample, from: level() });
  }
  return nearest;
}

/** How far outside a triangle, as a share of it, a crossing still counts as on its side. */
const ON_SIDE = 1e-9;

/**
 * The first and last of increasing `positions`, evenly spaced, from `from` to `to`, widened by one each way
 * for rounding.
 */
function within(positions: readonly number[], from: number, to: number): [number, number] {
  const spacing = (positions.at(-1)! - positions[0]!) / (positions.length - 1);
  return [
    Math.max(0, Math.floor((from - positions[0]!) / spacing) - 1),
    Math.min(positions.length - 1, Math.ceil((to - positions[0]!) / spacing) + 1),
  ];
}
