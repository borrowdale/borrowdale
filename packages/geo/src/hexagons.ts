// Counting the places of a map in hexagons on the drawing.
import { InvalidChartError } from '@borrowdale/charts';
import { checkColorAxis, colorScaleOf, fail, formatValue, MAX_VALUE, NO_VALUE, solid, type CheckedColorAxis, type ColorScale, type Drawing, type SeedKey } from '@borrowdale/charts/internal';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import type { CountRows } from './counted-series.js';
import type { Edge } from './edge.js';
import { SEQUENTIAL } from './map-spec.js';
import type { Place } from './place-series.js';
import type { Projected } from './projection.js';
import { MISSING, paintedShape } from './region-paint.js';
import { inShort, meanOf, totalOf } from './totals.js';

/** What colours a hexagon and what is written of it, which for a mean is shorter: nothing where none of its places has a value. */
type Reduced = { value: number; written: number } | { value: undefined; written: undefined };

/** A hexagon that holds places. */
export type Cell = Reduced & {
  /** Which column and row of hexagons it is in. */
  key: readonly [column: number, row: number];
  count: number;
};

type Hexagons = { path: string; name: string; style: SketchStyle } & CountRows['hexbin'];

/** The hexagons of a series that hold places, and the colours of what they hold. */
export interface Cells {
  series: Hexagons;
  held: readonly Cell[];
  color: ColorScale;
  /** Why a map with these hexagons is refused. It is, only if it is drawn with them: placed again, it has others. */
  problem: InvalidChartError | undefined;
}

const ROOT_3 = Math.sqrt(3);
// The most hexagons, a few more than the limit on drawing work lets through: each is cut at every side of the map's edge.
const MAX_CELLS = 25_000;

/** Counts the places in view in hexagons, and colours these on `axis`. */
export function countedCells({ series, axis }: { series: Hexagons; axis: CheckedColorAxis }, projected: Projected): Cells {
  const held = cellsOf(series, axis.format.decimals !== undefined, projected);
  try {
    checkCells(series, held);
    return { series, held, color: colorScaleOf(axis, held.flatMap(({ value }) => value ?? []), SEQUENTIAL), problem: undefined };
  } catch (problem) {
    if (!(problem instanceof InvalidChartError)) throw problem;
    // A scale that stands in for the one to come, for the legend to take about as much room as it will. What else the axis
    // says, such as a step, could be a problem of its own without values.
    const plain = { ...checkColorAxis(axis.path, { type: 'linear' }), title: axis.title, format: axis.format };
    return { series, held, color: colorScaleOf(plain, [], SEQUENTIAL), problem };
  }
}

/** The hexagons that hold places in view, from the top down. Where the format has its `decimals`, a mean is written with these. */
function cellsOf({ places, binWidth, reduce }: CountRows['hexbin'], decimals: boolean, projected: Projected): Cell[] {
  const cells = new Map<string, { column: number; row: number; places: Place[] }>();
  for (const place of places) {
    const at = projected.at(place.at);
    if (at === undefined) continue;
    const [column, row] = hexagonAt(at, binWidth);
    const key = `${column} ${row}`;
    const cell = cells.get(key);
    if (cell) cell.places.push(place);
    else cells.set(key, { column, row, places: [place] });
  }
  return [...cells.values()].map(({ column, row, places: held }): Cell => ({ key: [column, row], count: held.length, ...reduced(held, reduce, decimals) }))
    .sort((a, b) => a.key[1] + a.key[0] / 2 - b.key[1] - b.key[0] / 2 || a.key[0] - b.key[0]);
}

function checkCells({ path, binWidth, binWidthGiven }: Hexagons, held: readonly Cell[]): void {
  if (held.length > MAX_CELLS) {
    const problem = `too narrow for places this far apart: they lie in ${held.length} hexagons, more than ${MAX_CELLS}`;
    if (!binWidthGiven) fail(path, `has the default binWidth, ${binWidth}, which is ${problem}`);
    fail(`${path}.binWidth`, `is ${binWidth}, ${problem}`);
  }
  const beyond = held.find(({ value = 0 }) => Math.abs(value) > MAX_VALUE);
  if (beyond) fail(path, `adds up to ${beyond.value} in one hexagon, beyond the -1e15 to 1e15 that an axis shows`);
}

/** The corners of a hexagon, with flat sides at its top and bottom: columns stand 1.5 radii apart, each odd one half a height further down. */
function ringOf([column, row]: Cell['key'], width: number): Point[] {
  const [radius, height] = [width / 2, (width / 2) * ROOT_3];
  const [x, y] = [1.5 * radius * column, height * (row + column / 2)];
  return [[radius, 0], [radius / 2, height / 2], [-radius / 2, height / 2], [-radius, 0], [-radius / 2, -height / 2], [radius / 2, -height / 2]]
    .map(([dx, dy]) => [x + dx!, y + dy!]);
}

/** The column and the row of the hexagon a point is in: the nearest in three directions, two of which settle the third. */
function hexagonAt([x, y]: Point, width: number): [column: number, row: number] {
  const [radius, height] = [width / 2, (width / 2) * ROOT_3];
  const q = (2 * x) / (3 * radius);
  const r = y / height - q / 2;
  const s = -q - r;
  const [column, row, third] = [Math.round(q), Math.round(r), Math.round(s)];
  const [dq, dr, ds] = [Math.abs(column - q), Math.abs(row - r), Math.abs(third - s)];
  if (dq > dr && dq > ds) return [-row - third, row];
  return dr > ds ? [column, -column - third] : [column, row];
}

function reduced(places: readonly Place[], reduce: CountRows['hexbin']['reduce'], decimals: boolean): Reduced {
  if (reduce === 'count') return { value: places.length, written: places.length };
  const values = places.flatMap(({ value }) => (value === undefined ? [] : [value]));
  if (values.length === 0) return { value: undefined, written: undefined };
  const value = reduce === 'sum' ? totalOf(values) : meanOf(values);
  return { value, written: reduce === 'sum' || decimals ? value : inShort(value, values) };
}

/** Draws the hexagons, each cut at the edge of the map and in the colour of its value. Its tooltip says how many places it holds, and a sum or a mean. */
export function drawCells(drawing: Drawing, { series: { name, reduce, style, binWidth }, held, color, problem }: Cells, edge: Edge): void {
  if (problem) throw problem;
  for (const { key: cell, count, value, written } of held) {
    const ring = edge.ring(ringOf(cell, binWidth));
    // One place in some 200,000 lies between the edge of the globe and the straight sides that it is cut at, in a hexagon
    // that is cut away.
    if (ring.length < 3) continue;
    const [shape, key]: [Shape, SeedKey] = [{ kind: 'polygon', points: ring }, [name, ...cell]];
    const holds = `${formatValue(count)} ${count === 1 ? 'place' : 'places'}`;
    const said = value === undefined ? NO_VALUE : `${reduce} ${color.title === undefined ? '' : `${color.title} `}${color.format(written)}`;
    drawing.mark(reduce === 'count' ? holds : `${holds}, ${said}`, value === undefined
      ? paintedShape(drawing, shape, MISSING, key)
      : [drawing.shape(shape, { ...solid(color.color(value)), strokeWidth: 0.5, roughness: 0.5 }, key, style)]);
  }
}
