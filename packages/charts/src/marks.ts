// Marks every coordinate system draws alike.
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import type { ColorScale } from './color-scale.js';
import type { Drawing, SeedKey } from './drawing.js';
import { evenly, type Reach } from './frame.js';
import { GRID, hatched, type Paint } from './palette.js';
import { SYMBOL_SIZES } from './symbols.js';
import type { ChartNode } from './types.js';

/** The diameter of a point, unless its series sets one. */
export const POINT_SIZE = 6;
/** The diameter of a lone point of a line, which a line cannot show. */
const LONE_DOT = POINT_SIZE * 0.7;

/** Filled and outlined in one colour. */
export function solid(color: string): { stroke: string; fill: string; fillStyle: 'solid' } {
  return { stroke: color, fill: color, fillStyle: 'solid' };
}

/** How far across the points of a series are, and their paint. */
export interface PointLook {
  diameter: number;
  style: SketchStyle;
}

/** The points of a series that can set how far across they are. */
interface Points {
  path: string;
  /** As the spec gives it. */
  symbolSize: number | undefined;
  dataLabels: boolean;
}

/**
 * How far points reach past their places, which `symbolSize` sets. What one grows past a plain point counts
 * `corner` times: 1 to its sides, or where it stands beside the labels of a polar chart's rim, its `cornerOf`.
 */
export function pointsReach({ path, symbolSize }: Points, corner = 1): Reach {
  const reachAt = (size: number): Reach => evenly((POINT_SIZE + corner * (size - POINT_SIZE)) / 2);
  if (symbolSize === undefined) return reachAt(POINT_SIZE);
  return { ...reachAt(symbolSize), set: { by: { path: `${path}.symbolSize`, units: symbolSize }, least: () => reachAt(SYMBOL_SIZES[0]) } };
}

/**
 * Points are solid, or hatched as bubbles are where they carry value labels and are larger than plain points, as a
 * label lying wholly on a solid colour is hard to read.
 */
export function pointLook({ symbolSize = POINT_SIZE, dataLabels }: Points, paint: Paint): PointLook {
  return { diameter: symbolSize, style: dataLabels && symbolSize > POINT_SIZE ? hatched(paint) : solid(paint.color) };
}

/** A line's lone point, a run of one between gaps, as a dot in the line's colour. */
export function loneDot(drawing: Drawing, [cx, cy]: Point, stroke: string, key: SeedKey, own: SketchStyle): ChartNode {
  return drawing.shape({ kind: 'circle', cx, cy, diameter: LONE_DOT }, solid(stroke), key, own);
}

/** How far cells that fill an area reach over their neighbours: just side by side, they would show the page between them. */
export const SEAM = 0.5;

/**
 * Whatever the style, a raster's and a surface's cells and the fills of a filled contour's bands are solid and even.
 * An outline would run round several cells of one colour, and a fill drawn by hand would show past the bands above it,
 * or show what a surface hides.
 */
export const CRISP = { fillStyle: 'solid', roughness: 0, stroke: 'none' } as const;

/** A tooltip's range of values: both ends, or the one value they are written as. */
export function titleRange(from: string, to: string): string {
  return from === to ? from : `${from} to ${to}`;
}

/** The values between nulls, each run in order. Interior cuts repeat their vertex in both runs. */
export function runsOf<T>(entries: readonly (T | null)[], cuts?: ReadonlySet<number>): T[][] {
  const runs: T[][] = [];
  let current: T[] = [];
  for (const [index, entry] of entries.entries()) {
    if (entry === null) {
      if (current.length > 0) {
        runs.push(current);
      }
      current = [];
    } else {
      current.push(entry);
      if (cuts?.has(index) && current.length > 1 && index + 1 < entries.length && entries[index + 1] !== null) {
        runs.push(current);
        current = [entry];
      }
    }
  }
  return current.length > 0 ? [...runs, current] : runs;
}

/**
 * The runs between nulls, each cut at `cuts` as `runsOf` cuts them, and numbered by the run it was
 * cut from and its place in that run. So a cut in one run never renumbers the pieces of another.
 */
export function piecesOf<T>(
  entries: readonly (T | null)[],
  cuts: ReadonlySet<number> | undefined,
): { points: T[]; run: number; piece: number }[] {
  const indexed = entries.map((entry, index) => (entry === null ? null : { entry, index }));
  return runsOf(indexed).flatMap((run, r) => {
    const at = new Set(run.flatMap(({ index }, k) => (cuts?.has(index) ? [k] : [])));
    return runsOf(run, at).map((piece, p) => ({ points: piece.map(({ entry }) => entry), run: r, piece: p }));
  });
}

/** What a cell with no value is called, in its tooltip and in the legend. */
export const NO_VALUE = 'no value';
/** How a cell with no value is drawn: an outline only, never in the colour of the lowest value. */
export const EMPTY_CELL: SketchStyle = { stroke: GRID, strokeWidth: 1 };

/** A cell coloured by its value through the colour axis, or with no value an outline only. */
export function valueCell(drawing: Drawing, shape: Shape, value: number | null, color: ColorScale, key: SeedKey, own: SketchStyle): ChartNode {
  return value === null ? drawing.outline(shape, EMPTY_CELL, key, own) : drawing.shape(shape, solid(color.color(value)), key, own);
}

/** A value cell's tooltip: its series, its place and its value, or that it has none. */
export function valueTitle(name: string, place: string, value: number | null, color: ColorScale): string {
  return `${name}, ${place}: ${value === null ? NO_VALUE : color.format(value)}`;
}
