// The marks of a surface: its cells, or the triangles that join its samples, drawn from far to near, so that what is in
// front hides what is behind, and its contours on the floor.
//
// Each cell or triangle stands over a patch of the floor of its own, so the order of those patches, from the farthest to
// the nearest, is the exact order for the surface over them, at any height. Cells go far to near along each axis. A
// triangle waits for its neighbours on the far side, and Delaunay triangles never wait for each other in a circle
// (Edelsbrunner, "An acyclicity theorem for cell complexes in d dimension", 1990). Their middles do not give the order: a
// long triangle can be in front of a small one and have its middle farther away.
import type { Point } from '@borrowdale/core';
import type { CheckedLinearAxis } from './check-axis.js';
import { colorAxisOf, MAX_LEVELS } from './color-scale.js';
import { cellsOf, contoursOf, placeAlong, type Cell, type Corner, type Lattice } from './contour-geometry.js';
import { apart, joined } from './delaunay.js';
import { placeField } from './field.js';
import { crosses, levelsOfAxis, linesAt, markLevel, type Levels } from './field-marks.js';
import { CRISP, SEAM, titleRange } from './marks.js';
import { INK, type Paint } from './palette.js';
import { grownBy, polygonArea } from './polygon.js';
import { fail } from './read.js';
import { formatAxisValue, place, rangeOf } from './scale.js';
import type { Surface } from './space-series.js';
import type { Place, PlacedBox, Projection, SpaceContext } from './space.js';
import type { ChartNode } from './types.js';

/** How wide the lines on a surface, and those of its contours on the floor, are drawn. */
const LINE = 0.6;
const FLOOR_LINE = 1;
/** The farthest that a sharp corner of a cell reaches past its place, as it grows over its neighbours. The nearer of two is drawn later, and covers that again. */
const MOST_OUT = 2;
/** The side of the floor that samples are joined and filled in on, and where it starts: as far from 0 as places on a plot are, which `apart` relies on. */
const [FLOOR_SIDE, FLOOR_START] = [1000, 8];

/** A cell of a surface, or a triangle: its corners in order round it, by their places in the surface's lists. */
type Face = Pick<Cell, 'vertices' | 'edges'>;

/** A surface in the box. */
interface Mesh {
  /** What the spec gives for each corner: its x, y and value. */
  given: readonly (readonly [x: number, y: number, value: number])[];
  places: readonly Place[];
  /** From the farthest to the nearest. */
  faces: readonly Face[];
  /** Whether a line is drawn on the side between two corners that two faces share. */
  lined: (a: number, b: number) => boolean;
}

/** Draws each cell or triangle as a mark, with the lines on those of its sides that no later one shares. */
export function drawSurface({ drawing, color, projection, page, guides }: SpaceContext, entry: Surface, paint: Paint): void {
  const { given, places, faces, lined } = meshOf(entry, projection, (value, key) => guides[key].scale.fraction(value));
  const fillOf = entry.color === undefined ? colorAxisOf(color, entry.path).color : () => '#ffffff';
  const stroke = entry.color === undefined ? INK : paint.color;
  const points = places.map(page);
  // A side is drawn with the later of the two faces that share it, which would cover half of it otherwise.
  const met = new Set<string>();
  for (const { vertices: corners, edges } of faces) {
    const own = corners.map((corner) => given[corner]!);
    const fill = fillOf(meanToColour(own.map(([, , value]) => value)));
    /** The line on the side from corner `i` to the next, where it has one. */
    const lineOn = (i: number): ChartNode[] => {
      const [from, to] = [corners[i]!, corners[(i + 1) % corners.length]!];
      const side = [Math.min(from, to), Math.max(from, to)] as const;
      if (entry.meshLines === 0 || !(edges[i] || lined(...side))) return [];
      if (!edges[i] && !met.has(side.join())) {
        met.add(side.join());
        return [];
      }
      const [[x1, y1], [x2, y2]] = [points[side[0]]!, points[side[1]]!];
      return [drawing.outline({ kind: 'line', x1, y1, x2, y2 }, { stroke, strokeWidth: LINE }, [entry.name, 'side', ...side], entry.style)];
    };
    // Each part with its own lines, so that a nearer half covers those of the farther one too.
    drawing.mark(titleOf(entry.name, own, guides), partsOf(corners, points, places, projection).flatMap((part) => [
      drawing.shape({ kind: 'polygon', points: grownBy(part.map((i) => points[corners[i]!]!), SEAM, MOST_OUT) }, {}, [entry.name, 'cell', ...corners], { ...entry.style, ...CRISP, fill }),
      ...part.filter((i) => part.includes((i + 1) % corners.length)).flatMap(lineOn),
    ]));
  }
}

/**
 * The mean of a cell's values, to choose its colour by. A mean that is just a class boundary belongs to the class above, and
 * adding the values up can lose a little of it: it is lifted by as much. That does not make up for what a boundary of
 * `quantize` itself can be off by on an axis that reaches much farther from 0 than the cell does.
 */
function meanToColour(values: readonly number[]): number {
  const [low, high] = rangeOf(values);
  if (low === high) return low;
  return values.reduce((sum, value) => sum + value, 0) / values.length + Math.max(-low, high) * 1e-15;
}

/** A cell's tooltip: its values, and where it is on x and y, each after the title of its axis. */
function titleOf(name: string, own: readonly (readonly [number, number, number])[], { x, y, z }: PlacedBox['guides']): string {
  const range = (k: 0 | 1 | 2, { axis }: { axis: CheckedLinearAxis }): string => {
    const values = own.map((corner) => corner[k]);
    return titleRange(formatAxisValue(Math.min(...values), axis), formatAxisValue(Math.max(...values), axis));
  };
  return `${name}: ${range(2, z)}, ${x.axis.title ?? 'x'} ${range(0, x)}, ${y.axis.title ?? 'y'} ${range(1, y)}`;
}

/**
 * The parts that a face is drawn in, by which of its corners each has: all of them, or for a cell that is folded over its
 * diagonal, one half seen from above and the other from below, its two halves, the farther first. Drawn whole, that one
 * would cross itself.
 */
function partsOf(corners: readonly number[], points: readonly Point[], places: readonly Place[], { away }: Projection): number[][] {
  const whole = [corners.map((_, i) => i)];
  if (corners.length < 4) return whole;
  const [a, b, c, d] = corners.map((corner) => points[corner]!) as [Point, Point, Point, Point];
  // Each area is below 0 where its corners go round the other way.
  if (polygonArea([a, b, c]) * polygonArea([a, c, d]) >= 0) return whole;
  const halves = [[0, 1, 2], [0, 2, 3]];
  // On the floor a cell goes round to the left, so its second corner is on the right of the way from the first to the third.
  return isRightFarther(places[corners[0]!]!, places[corners[2]!]!, away) ? halves : halves.reverse();
}

/** Whether what is on the right of the way from one place on the floor to another, seen from above, is farther from the viewer than what is on the left. */
function isRightFarther([x1, y1]: Place, [x2, y2]: Place, away: Projection['away']): boolean {
  return (y2 - y1) * away.x - (x2 - x1) * away.y > 0;
}

function meshOf(entry: Surface, { away }: Projection, shareOf: (value: number, key: 'x' | 'y' | 'z') => number): Mesh {
  const { field, meshLines } = entry;
  // A gap has no height, and a log axis none to give it. No cell has it as a corner.
  const placeOf = ([x, y, value]: readonly [number, number, number]): Place => [shareOf(x, 'x'), shareOf(y, 'y'), Number.isNaN(value) ? 0 : shareOf(value, 'z')];
  if (field.kind === 'samples') {
    const places = field.points.map(placeOf);
    return { given: field.points, places, faces: triangles(places, away, `${entry.path}.data`), lined: () => true };
  }
  const columns = field.x.length;
  const given = field.y.flatMap((y, row) => field.x.map((x, column) => [x, y, field.values[row]![column] ?? NaN] as const));
  // A line is drawn at every so many columns and rows, the fewest that leave no more than asked between the edges.
  const everyOf = (count: number): number => Math.max(1, Math.ceil((count - 1) / (meshLines + 1)));
  const [acrossEvery, downEvery] = [everyOf(columns), everyOf(field.y.length)];
  return {
    given,
    places: given.map(placeOf),
    faces: cells({ columns, rows: field.y.length, values: Float64Array.from(given, ([, , value]) => value) }, away),
    // The corners of a side are one apart along a row, or a row apart.
    lined: (a, b) => (b - a === 1 ? Math.floor(a / columns) % downEvery === 0 : (a % columns) % acrossEvery === 0),
  };
}

/**
 * The cells of a grid, far to near along each axis, and first along the one that leads away more. Either way what is behind
 * is hidden, but a cell that grows over its neighbours must not grow over a nearer one that is drawn already.
 */
function cells(lattice: Lattice, away: Projection['away']): Face[] {
  const ordered = (at: number, leads: number): number => (leads > 0 ? -at : at);
  const rowsFirst = Math.abs(away.y) >= Math.abs(away.x);
  const turnOf = ({ column, row }: Cell): number => {
    const [down, across] = [ordered(row, away.y), ordered(column, away.x)];
    return rowsFirst ? down * lattice.columns + across : across * lattice.rows + down;
  };
  return cellsOf(lattice).sort((one, other) => turnOf(one) - turnOf(other));
}

/** The triangles that join samples where they are on the floor, each after its neighbours on the far side. */
function triangles(places: readonly Place[], away: Projection['away'], path: string): Face[] {
  const points = places.map(([x, y]): Point => [FLOOR_START + FLOOR_SIDE * x, FLOOR_START + FLOOR_SIDE * y]);
  apart(points, path, 'a field needs its samples apart');
  const { triangles: corners, halfedges } = joined(points, path);
  const faces = Array.from({ length: corners.length / 3 }, (_, t): Face => ({
    vertices: [0, 1, 2].map((k) => corners[3 * t + k]!),
    edges: [0, 1, 2].map((k) => halfedges[3 * t + k]! < 0),
  }));
  const beyond = (t: number): number[] => [0, 1, 2].flatMap((k) => {
    const other = halfedges[3 * t + k]!;
    const [from, to] = [places[corners[3 * t + k]!]!, places[corners[3 * t + ((k + 1) % 3)]!]!];
    // On the floor a triangle goes round to the right, so its neighbour is on the right of the way back.
    return other >= 0 && isRightFarther(to, from, away) ? [Math.floor(other / 3)] : [];
  });
  return farFirst(faces.length, beyond).map((t) => faces[t]!);
}

/** The numbers below `count` in an order in which each comes after those `beyond` gives for it. */
function farFirst(count: number, beyond: (t: number) => readonly number[]): number[] {
  const order: number[] = [];
  const seen = new Uint8Array(count);
  for (let first = 0; first < count; first++) {
    if (seen[first]) continue;
    seen[first] = 1;
    // The way from `first` to what it waits for: a list, not calls within calls, as it can be thousands long.
    const waiting = [first];
    while (waiting.length > 0) {
      const next = beyond(waiting.at(-1)!).find((other) => !seen[other]);
      if (next === undefined) {
        order.push(waiting.pop()!);
      } else {
        seen[next] = 1;
        waiting.push(next);
      }
    }
  }
  return order;
}

/** The field's contours on the floor, traced as those of a contour chart are, but on a square. All lines of a level are one mark, which names it. */
export function drawFloor(context: SpaceContext, entry: Surface, paint: Paint): void {
  if (entry.floor === undefined) return;
  const { drawing, page, guides } = context;
  const onFloor = (key: 'x' | 'y') => ({ scale: place(guides[key].scale, [FLOOR_START, FLOOR_START + FLOOR_SIDE]) });
  const { lattice, x, y } = placeField(entry.field, entry.path, { x: onFloor('x'), y: onFloor('y'), drawing });
  const contours = contoursOf(lattice);
  if (contours.cells === 0 && entry.field.kind === 'samples') fail(`${entry.path}.floor`, 'has no contours to draw: the triangles of the samples are too thin to trace them through');
  const range = rangeOf(lattice.values);
  const { levels, labels, color } = levelsOf(context, entry, range, paint);
  const share = (at: number): number => (at - FLOOR_START) / FLOOR_SIDE;
  const placeOf = ({ column, row }: Corner): Point => page([share(placeAlong(x, column)), share(placeAlong(y, row)), 0]);
  levels.forEach((level, k) => {
    const lines = crosses(level, range) ? linesAt(drawing, contours, level, placeOf) : [];
    if (lines.length > 0) markLevel(drawing, entry, level, labels[k]!, { stroke: color(level), strokeWidth: FLOOR_LINE }, lines);
  });
}

/** The levels drawn on the floor: those of the colour axis, or for a surface with a color the ticks of z. */
function levelsOf({ color, guides: { z: { axis, scale: { ticks, labels } } } }: SpaceContext, entry: Surface, range: readonly [number, number], paint: Paint): Levels {
  if (entry.color === undefined) return levelsOfAxis(color, entry.path);
  const count = ticks.filter((tick) => crosses(tick, range)).length;
  if (count > MAX_LEVELS) {
    // The ticks of a tall box can be more without a step too.
    const [option, remedy] = axis.ticks ? ['.ticks', ''] : axis.step === undefined ? ['', ': list its ticks'] : ['.step', ''];
    fail(`${axis.path}${option}`, `gives ${count} contour levels on the floor, more than ${MAX_LEVELS}${remedy}`);
  }
  return { levels: ticks, labels: ticks.map((tick, i) => labels[i]! || formatAxisValue(tick, axis)), color: () => paint.color };
}
