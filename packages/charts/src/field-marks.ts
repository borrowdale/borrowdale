// The marks of a field on two continuous axes: contours, filled or as lines, and rasters.
import type { Point } from '@borrowdale/core';
import type { PlacedOnXY, XYContext } from './cartesian.js';
import { colorAxisOf, MAX_LEVELS, type ColorScale } from './color-scale.js';
import { contourLines, contoursOf, placeAlong, type Contours, type Corner } from './contour-geometry.js';
import { ringsPath } from './curves.js';
import { CENTRED, type Drawing } from './drawing.js';
import { placeField, type PlacedField } from './field.js';
import { rectangle, type Rect } from './frame.js';
import { boxAt, takeRoom } from './label-room.js';
import { CRISP, SEAM, titleRange } from './marks.js';
import { INK, LINE_WIDTH, type Paint } from './palette.js';
import { measured, pointAt, type Track } from './polyline.js';
import { fail } from './read.js';
import { formatValue, multiplesOf, rangeOf } from './scale.js';
import type { ChartNode } from './types.js';
import type { SeriesOf } from './validate.js';

type Contour = Extract<SeriesOf<'cartesian'>, { type: 'contour' }>;
type Raster = Extract<SeriesOf<'cartesian'>, { type: 'raster' }>;

/** How wide the ink between two bands of a filled contour is drawn. */
const BAND_EDGE = 0.8;
/** How far a level's plate reaches past its text, either side. */
const PLATE_PAD = 2;
/** A line is labelled only where it is at least this many times as long as its label. */
const MIN_LABEL_LENGTHS = 3;
/** Where along its line a level's label is tried, in turn. */
const LABEL_SPOTS = [1 / 2, 1 / 4, 3 / 4, 1 / 8, 3 / 8, 5 / 8, 7 / 8];
/** The levels that lines are drawn at, how each is written, and the colour of its line. */
export interface Levels {
  levels: readonly number[];
  labels: readonly string[];
  /** The colour of the line at a level. */
  color: (level: number) => string;
}

export function drawContour(context: XYContext, { entry }: PlacedOnXY<Contour>, paint: Paint): void {
  const field = placeField(entry.field, entry.path, context);
  const contours = contoursOf(field.lattice);
  if (contours.cells === 0) {
    failUnfilled(entry);
    // A grid of gaps: nothing to draw.
    return;
  }
  const range = rangeOf(field.lattice.values);
  if (entry.display === 'filled') {
    drawBands(context, entry, field, contours, range);
    if (!entry.dataLabels) return;
  }
  const { levels, labels, color } = levelsOf(context, entry, paint, range);
  // Each level is drawn as soon as it is traced, so that the drawing budget stops a chart of too many.
  levels.forEach((level, k) => {
    const lines = crosses(level, range) ? linesAt(context.drawing, contours, level, (corner) => place(corner, field)) : [];
    if (lines.length === 0) return;
    if (entry.display === 'lines') markLevel(context.drawing, entry, level, labels[k]!, { stroke: color(level), strokeWidth: LINE_WIDTH }, lines);
    if (entry.dataLabels) context.levelLabels.push(...levelLabel(context, entry.name, level, labels[k]!, longestOf(lines)));
  });
}

/** Whether a level has lines among values from `low` to `high`: a line has values on either side of it. */
export function crosses(level: number, [low, high]: readonly [number, number]): boolean {
  return level > low && level <= high;
}

/** The lines at a level, each corner where `placeOf` has it on the page. */
export function linesAt(drawing: Drawing, contours: Contours, level: number, placeOf: (corner: Corner) => Point): PlacedLine[] {
  return ringsAt(drawing, contours, level).flatMap(contourLines).map(({ corners, closed }) => ({ points: corners.map(placeOf), closed }));
}

/** Draws the lines of a level as one mark, which names it. */
export function markLevel(
  drawing: Drawing, { name, style }: Pick<Contour, 'name' | 'style'>, level: number, label: string, look: { stroke: string; strokeWidth: number }, lines: readonly PlacedLine[],
): void {
  drawing.mark(`${name}: ${label}`, lines.map(({ points, closed }, i): ChartNode =>
    drawing.outline({ kind: closed ? 'polygon' : 'linearPath', points }, look, [name, 'level', level, i], style)));
}

/** The rings at a level, counted toward what contours may trace. */
function ringsAt(drawing: Drawing, contours: Contours, level: number): Corner[][] {
  drawing.tracing.take(contours.looks);
  return contours.rings(level);
}

/**
 * Fails for samples that filled in nothing to draw, as those too nearly on one line can, which would leave the
 * chart empty without a word.
 */
function failUnfilled({ field, path }: Contour | Raster): void {
  if (field.kind === 'samples') {
    fail(`${path}.data`, `has samples whose triangles cover no cell at ${field.columns} columns: give more columns, or interpolate 'nearest'`);
  }
}

/** Lines of one colour have levels of their own; any other contour series has the colour axis'. */
function levelsOf({ color }: XYContext, entry: Contour, paint: Paint, [low, high]: readonly [number, number]): Levels {
  if (entry.levels !== undefined) {
    const { given, format } = entry.levels;
    const levels = ownLevels(given, `${entry.path}.levels`, low, high);
    return { levels, labels: levels.map((level) => formatValue(level, format)), color: () => paint.color };
  }
  return levelsOfAxis(color, entry.path);
}

/** The levels of the colour axis, which the series at `path` is coloured through. */
export function levelsOfAxis(color: ColorScale | undefined, path: string): Levels {
  const axis = colorAxisOf(color, path);
  const { levels, labels } = axis.bands();
  return { levels, labels, color: axis.color };
}

function ownLevels(levels: NonNullable<Contour['levels']>['given'], path: string, low: number, high: number): readonly number[] {
  if (Array.isArray(levels)) return levels;
  const { count, values } = multiplesOf(levels.step, low, high);
  if (count > MAX_LEVELS) fail(`${path}.step`, `gives ${count} levels from ${formatValue(low)} to ${formatValue(high)}, more than ${MAX_LEVELS}`);
  return values();
}

/**
 * The bands between the levels, the lowest first, each filled over the ones below it, so that no gap is left
 * between two, and then outlined by hand.
 */
function drawBands(
  context: XYContext, entry: Contour, field: PlacedField, contours: Contours, [low, high]: readonly [number, number],
): void {
  const { drawing, color } = context;
  const { levels, labels, colors, format } = colorAxisOf(color, entry.path).bands();
  [-Infinity, ...levels].forEach((level, k) => {
    const above = levels[k] ?? Infinity;
    // No value lies in it: the bands above cover all of it, or it starts above every value.
    if (low >= above || level > high) return;
    const rings = ringsAt(drawing, contours, level);
    // The values only just reach it, with no area.
    if (rings.length === 0) return;
    const path = ringsPath(rings.map((ring) => ring.map((corner) => place(corner, field))));
    // Rounding the least or greatest value must not take it past the band's other end.
    const [least, greatest] = [Math.min(field.stated(low), above), Math.max(field.stated(high), level)];
    const range = titleRange(level > low ? labels[k - 1]! : format(least), above < high ? labels[k]! : format(greatest));
    const key = [entry.name, 'band', k === 0 ? 'lowest' : level];
    drawing.mark(`${entry.name}: ${range}`, [
      drawing.shape({ kind: 'path', d: path }, { fill: colors[k]! }, key, CRISP),
      drawing.outline({ kind: 'path', d: path }, { stroke: INK, strokeWidth: BAND_EDGE }, key, entry.style),
    ]);
  });
}

/**
 * A level written on its line, over a white plate, at the first spot clear of the levels written before it: nothing
 * where the line is short or has no such spot.
 */
function levelLabel({ drawing, plot, levelRoom }: XYContext, series: string, level: number, text: string, line: Track): ChartNode[] {
  const extent = drawing.extent(text, CENTRED);
  if (line.length < MIN_LABEL_LENGTHS * (extent.left + extent.right)) return [];
  for (const spot of LABEL_SPOTS) {
    const [x, y] = pointAt(line, spot * line.length).point;
    const box = boxAt(extent, x, y);
    const plate: Rect = { left: box.left - PLATE_PAD, right: box.right + PLATE_PAD, top: box.top, bottom: box.bottom };
    if (takeRoom(plate, plot, levelRoom)) {
      return [drawing.plate(plate, [series, 'plate', level]), drawing.textMark(text, { ...CENTRED, x, y })];
    }
  }
  return [];
}

/** A contour line where it is drawn. */
interface PlacedLine {
  points: Point[];
  closed: boolean;
}

function place({ column, row }: Corner, { x, y }: PlacedField): Point {
  return [placeAlong(x, column), placeAlong(y, row)];
}

/** The longest of a level's lines, the first of two as long. There is at least one. */
function longestOf(lines: readonly PlacedLine[]): Track {
  return lines.map(({ points, closed }) => measured(closed ? [...points, points[0]!] : points))
    .reduce((most, line) => (line.length > most.length ? line : most));
}

/** Each value in the cell round its column and row, with neighbours of one colour along a row in one mark. */
export function drawRaster(context: XYContext, { entry }: PlacedOnXY<Raster>): void {
  const { drawing } = context;
  const color = colorAxisOf(context.color, entry.path);
  const { lattice: { columns, rows, values }, x, y, stated } = placeField(entry.field, entry.path, context);
  if (values.every(Number.isNaN)) failUnfilled(entry);
  const [across, down] = [edgesOf(x), edgesOf(y)];
  for (let row = 0; row < rows; row++) {
    const [top, bottom] = [Math.min(down[row]!, down[row + 1]!), Math.max(down[row]!, down[row + 1]!)];
    for (const { from, to, fill, low, high } of stretchesOf(values.subarray(row * columns, (row + 1) * columns), color.color)) {
      const cell = rectangle({ left: across[from]! - SEAM, right: across[to]! + SEAM, top: top - SEAM, bottom: bottom + SEAM });
      drawing.mark(`${entry.name}: ${titleRange(color.format(stated(low)), color.format(stated(high)))}`,
        [drawing.shape(cell, { fill }, [entry.name, 'cell', row, from], { ...entry.style, ...CRISP })]);
    }
  }
}

/**
 * Neighbouring cells of a row in one colour: from the first to before `to`, with their lowest and highest
 * values.
 */
interface Stretch {
  from: number;
  to: number;
  fill: string;
  low: number;
  high: number;
}

function stretchesOf(row: Float64Array, colorOf: (value: number) => string): Stretch[] {
  const stretches: Stretch[] = [];
  row.forEach((value, column) => {
    if (Number.isNaN(value)) return;
    const fill = colorOf(value);
    const last = stretches.at(-1);
    if (last?.to === column && last.fill === fill) {
      [last.to, last.low, last.high] = [column + 1, Math.min(last.low, value), Math.max(last.high, value)];
    } else {
      stretches.push({ from: column, to: column + 1, fill, low: value, high: value });
    }
  });
  return stretches;
}

/** The edges of the cells round `places`: halfway between each two, and as far past the first and last. */
function edgesOf(places: readonly number[]): number[] {
  const middles = places.slice(1).map((place, i) => (places[i]! + place) / 2);
  return [2 * places[0]! - middles[0]!, ...middles, 2 * places.at(-1)! - middles.at(-1)!];
}
