// Contours of values on a lattice: the rings round every place where the values reach a level. Each cell is
// cut where the level crosses its sides, and the cuts are joined into rings. As in d3-contour 4.0.3
// (Copyright 2012-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), a crossing lies straight between the
// two values beside it, and two high corners across a cell from each other are kept apart. Gaps and the
// lattice's edge are this package's own: d3 counts a missing value as lower than any other, which bends the
// lines beside it, and closes its rings half a cell past the outer values. Here a cell with one corner
// missing is the triangle of the other three, one with more is left out, and rings run along the edges of
// what is left. Only + − × ÷ are used, so every engine traces the same rings.
import { polygonArea } from './polygon.js';

/** Values on a lattice of `columns` columns and `rows` rows, row by row; NaN where there is none. */
export interface Lattice {
  columns: number;
  rows: number;
  values: Float64Array;
}

/**
 * A corner of a ring, at a column and a row or part of the way to the next one. With `edge`, the ring
 * came to it along the edge of the values, where no contour line is.
 */
export interface Corner {
  column: number;
  row: number;
  edge: boolean;
}

/** A cell's corners in order round it, by their column and row from its first. */
const ROUND = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;
/**
 * The cell beside each side, by its column and row from this one: a side runs from its corner in `ROUND` to
 * the next.
 */
const BESIDE = [[0, -1], [1, 0], [0, 1], [-1, 0]] as const;

/** A cell that is drawn: the corners it has, in order, and which of its sides no other drawn cell shares. */
export interface Cell {
  /** Those of its first corner, which can be the one that is missing. */
  column: number;
  row: number;
  vertices: readonly number[];
  /** Whether the side from each corner to the next is an edge of the values. */
  edges: readonly boolean[];
  /** The least and greatest of its values. */
  low: number;
  high: number;
}

/** How many places a ring can turn are numbered from each value: itself, and the four crossings after it. */
const PLACES = 5;

/** A ring's way from one place to the next, and whether it runs along the edge of the values. */
interface Step {
  from: number;
  to: number;
  edge: boolean;
}

/**
 * How many looks a cell on the edge of the values counts as: below its values it puts steps on a ring at every
 * level, where one inside is passed over. About as many as take the same time.
 */
const EDGE_LOOKS = 20;

/** The contours of a lattice, traced a level at a time. */
export interface Contours {
  /** How many cells are drawn. */
  cells: number;
  /** What tracing one level costs, in cells looked at. */
  looks: number;
  /**
   * The rings round every place where the values are at least `level`, the holes in them included, so that
   * filled by the even-odd rule they cover it. A level of -Infinity gives the rings round every value.
   */
  rings: (level: number) => Corner[][];
}

export function contoursOf(lattice: Lattice): Contours {
  const cells = cellsOf(lattice);
  const looks = cells.reduce((sum, { edges }) => sum + (edges.includes(true) ? EDGE_LOOKS : 1), 0);
  return { cells: cells.length, looks, rings: (level) => ringsAt(lattice, cells, level) };
}

/** The cells with at least three corners: a triangle of them where the fourth is missing. */
export function cellsOf({ columns, rows, values }: Lattice): Cell[] {
  const wide = columns - 1;
  const vertexOf = (column: number, row: number, k: number): number => (row + ROUND[k]![1]) * columns + column + ROUND[k]![0];
  // The corners each cell has, row by row, since each is asked again by the cells beside it.
  const known = Array.from({ length: wide * (rows - 1) }, (_, i) =>
    [0, 1, 2, 3].filter((k) => !Number.isNaN(values[vertexOf(i % wide, Math.floor(i / wide), k)]!)));
  const isDrawn = (column: number, row: number): boolean => column >= 0 && column < wide && (known[row * wide + column]?.length ?? 0) >= 3;
  const cells: Cell[] = [];
  for (let row = 0; row < rows - 1; row++) {
    for (let column = 0; column < columns - 1; column++) {
      if (!isDrawn(column, row)) continue;
      const corners = known[row * wide + column]!;
      const edges = corners.map((from, i) => {
        // The side across the cell, beside its missing corner, has no cell on its other side.
        const across = corners[(i + 1) % corners.length] !== (from + 1) % ROUND.length;
        return across || !isDrawn(column + BESIDE[from]![0], row + BESIDE[from]![1]);
      });
      const vertices = corners.map((k) => vertexOf(column, row, k));
      const own = vertices.map((vertex) => values[vertex]!);
      cells.push({ column, row, vertices, edges, low: Math.min(...own), high: Math.max(...own) });
    }
  }
  return cells;
}

function ringsAt(lattice: Lattice, cells: readonly Cell[], level: number): Corner[][] {
  return joined(stepsAt(lattice, cells, level))
    .map((ring) => turns(ring.map(({ to, edge }) => ({ ...placeOf(lattice, to, level), edge }))))
    // One value, or a line of them, just at the level makes a ring round no area, which is left out.
    .filter((corners) => corners.length >= 3 && polygonArea(corners.map(({ column, row }) => [column, row])) !== 0);
}

/**
 * The steps of every ring at a level, cell by cell: the cuts through each, and the parts of its edges that
 * the values reach.
 */
function stepsAt({ columns, values }: Lattice, cells: readonly Cell[], level: number): Step[] {
  // Each place a ring can turn has a number: a value's own, then those of the crossings between it and
  // the values after it: the next along its row, then, in the next row, the one a column back, the one
  // straight down and the one a column on.
  const crossing = (a: number, b: number): number => {
    const [first, second] = [Math.min(a, b), Math.max(a, b)];
    const down = Math.floor(second / columns) - Math.floor(first / columns);
    return first * PLACES + (down === 0 ? 1 : (second % columns) - (first % columns) + 3);
  };
  const steps: Step[] = [];
  const step = (from: number, to: number, edge: boolean): void => void steps.push({ from, to, edge });
  for (const { vertices, edges, low, high: highest } of cells) {
    if (highest < level || (low >= level && !edges.includes(true))) continue;
    const high = vertices.map((vertex) => values[vertex]! >= level);
    // Where the level leaves the cell and where it comes back, going round: each cut joins the two about
    // one run of high corners.
    let entry = -1;
    let firstExit = -1;
    vertices.forEach((from, i) => {
      const next = (i + 1) % vertices.length;
      const to = vertices[next]!;
      if (high[i] !== high[next]) {
        const at = crossing(from, to);
        if (high[next]) entry = at;
        else if (entry >= 0) step(at, entry, false);
        else firstExit = at;
      }
      // The part of an edge that the values reach is on the ring too.
      if (edges[i] && (high[i] || high[next])) {
        step(high[i] ? from * PLACES : crossing(from, to), high[next] ? to * PLACES : crossing(from, to), true);
      }
    });
    if (firstExit >= 0) step(firstExit, entry, false);
  }
  return steps;
}

/**
 * The steps joined end to end into rings, each from the first step not yet on one. A side two cells share is
 * cut once each way, and the edges of the values close on themselves, so every place is left as often as it
 * is reached, and every ring comes back to its start.
 */
function joined(steps: readonly Step[]): Step[][] {
  const leaving = new Map<number, Step[]>();
  for (const step of steps) {
    const others = leaving.get(step.from);
    if (others) others.push(step);
    else leaving.set(step.from, [step]);
  }
  return steps.flatMap(({ from: start }) => {
    if (leaving.get(start)!.length === 0) return [];
    const ring: Step[] = [];
    let at = start;
    do {
      const step = leaving.get(at)!.shift()!;
      ring.push(step);
      at = step.to;
    } while (at !== start);
    return [ring];
  });
}

/** Where a numbered place is: at a value, or as far towards the next as the level lies between the two. */
function placeOf({ columns, values }: Lattice, place: number, level: number): { column: number; row: number } {
  const [vertex, towards] = [Math.floor(place / PLACES), place % PLACES];
  const [column, row] = [vertex % columns, Math.floor(vertex / columns)];
  if (towards === 0) return { column, row };
  const [across, down] = towards === 1 ? [1, 0] : [towards - 3, 1];
  const [from, to] = [values[vertex]!, values[vertex + down * columns + across]!];
  const part = (level - from) / (to - from);
  return { column: column + across * part, row: row + down * part };
}

/** The corners where a ring turns: each once, and none along a straight run of edge but where the list begins. */
function turns(ring: readonly Corner[]): Corner[] {
  const kept: Corner[] = [];
  for (const corner of ring) {
    const [before, last] = [kept.at(-2), kept.at(-1)];
    if (last && samePlace(last, corner)) continue;
    const straight = before && last && ((before.column === last.column && last.column === corner.column) || (before.row === last.row && last.row === corner.row));
    if (straight && last.edge && corner.edge) kept.pop();
    kept.push(corner);
  }
  while (kept.length > 1 && samePlace(kept[0]!, kept.at(-1)!)) kept[0] = kept.pop()!;
  return kept;
}

function samePlace(a: Corner, b: Corner): boolean {
  return a.column === b.column && a.row === b.row;
}

/** A contour line: all the corners of a ring, closed, or a stretch of them between two edges. */
export interface ContourLine {
  corners: readonly Corner[];
  closed: boolean;
}

/** The contour lines of a ring: all of it where no part runs along an edge, else each stretch between. */
export function contourLines(ring: readonly Corner[]): ContourLine[] {
  const from = ring.findIndex((corner) => corner.edge);
  if (from < 0) return [{ corners: ring, closed: true }];
  const lines: Corner[][] = [];
  // Round from the end of one edge to itself, so that no line is cut where the ring's list begins.
  for (const corner of [...ring.slice(from), ...ring.slice(0, from)]) {
    if (corner.edge) lines.push([corner]);
    else lines.at(-1)!.push(corner);
  }
  return lines.filter((corners) => corners.length > 1).map((corners) => ({ corners, closed: false }));
}

/** Where a column or row lies, or a place part of the way to the next, given where each one does. */
export function placeAlong(positions: readonly number[], at: number): number {
  const before = Math.floor(at);
  const from = positions[before]!;
  return at === before ? from : from + (positions[before + 1]! - from) * (at - before);
}
