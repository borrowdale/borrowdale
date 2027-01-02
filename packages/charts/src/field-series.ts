// Reading the series drawn from a field, a value at every place: contours, rasters and surfaces. Each takes
// a grid of values or samples of the field, and is read in two steps, as cells are: its own fields first,
// then its places, once the axes they are read against are known.
import { anyValue, checkStep, readerOn, readNumberFormat, shownOn, type CheckedLinearAxis } from './check-axis.js';
import { MAX_LEVELS } from './color-scale.js';
import { roundingTo } from './decimals.js';
import {
  color,
  coordinate,
  coordinates,
  fail,
  fields,
  integer,
  list,
  MAX_POINTS,
  MAX_VALUE,
  nullable,
  number,
  oneOf,
  readEach,
  rising,
  show,
  type Check,
  type Fields,
} from './read.js';
import { checkWritten, halfwayPast } from './scale.js';
import { writtenOn } from './time.js';
import type { ChartValue, NumberFormat, SeriesBase } from './types.js';

/** The most samples a field is filled in from. */
const MAX_SAMPLES = 2_000;
/** The most columns and rows samples are filled in to. */
export const MAX_COLUMNS = 300;
const DEFAULT_COLUMNS = 60;

/** What a contour series draws: the bands between its levels, or a line at each. */
const CONTOUR_DISPLAYS = ['filled', 'lines'] as const;
export type ContourDisplay = (typeof CONTOUR_DISPLAYS)[number];

/**
 * How samples are filled in to a grid: straight across the triangles that join them, or with the value of
 * the nearest sample at each place.
 */
const INTERPOLATIONS = ['linear', 'nearest'] as const;
export type Interpolation = (typeof INTERPOLATIONS)[number];

/** A value at each crossing of a column and a row. */
export interface ValueGrid {
  /** Where each column lies on x: at least 2 places, all increasing or all decreasing. */
  x: readonly ChartValue[];
  /** Where each row lies on y, in the same way, so rows may be listed from the top or from the bottom. */
  y: readonly ChartValue[];
  /** One row per entry of `y`, each of one value per entry of `x`; `null` leaves a gap. */
  values: readonly (readonly (number | null)[])[];
}

/** 2 to 2,000 samples, no two drawn at the same spot, and not all at one x or all at one y. A surface needs 3, not all on one line. */
export type FieldSamples = readonly (readonly [x: ChartValue, y: ChartValue, value: number])[];

/**
 * A series drawn from a value at every place, given as a grid or filled in from samples where the chart
 * draws them. Needs both axes continuous: linear, log, square-root or time.
 */
type FieldSeries = SeriesBase & (
  | {
      /** A grid, or samples filled in as below by default. */
      data: ValueGrid | FieldSamples;
      interpolate?: undefined;
      columns?: undefined;
    }
  | {
      data: FieldSamples;
      /**
       * `linear` (the default) fills in straight across the triangles that join the samples, which needs 3 of
       * them not on one line, and leaves the outside of them all empty; `nearest` gives each place the value
       * of the sample drawn nearest to it.
       */
      interpolate?: Interpolation | undefined;
      /**
       * How many columns the samples are filled in to, 2 to 300. Defaults to 60. There are as many rows as
       * make the cells nearly square, but at most 300.
       */
      columns?: number | undefined;
    }
);

/**
 * Contours: where a field reaches each of a set of levels. Coloured by value through the colour axis, and
 * drawn at its levels: its `step` or `ticks`, about ten round ones without them, or the boundaries of a
 * classed scale; at most 100. Or, with a `color`, lines of that colour at `levels` of their own.
 */
export type ContourSeries = FieldSeries & {
  type: 'contour';
  /**
   * Writes each level on its longest line, over a white plate, as the axis or legend writes it, or in the
   * `format` of lines of one colour. A level whose line is short, or has no spot clear of the levels written
   * before it, is left unwritten.
   */
  dataLabels?: boolean | undefined;
} & (
  | {
      /** `filled` (the default) fills the bands between the levels; `lines` draws a line at each level. */
      display?: ContourDisplay | undefined;
      /**
       * Left out: these are the colour axis'. A `color` is an error here too, though the type of every series
       * takes one, so that a colour can be set on a series of any type.
       */
      levels?: undefined;
      /** Left out: the colour axis' `format` writes its levels. */
      format?: undefined;
    }
  | {
      display: 'lines';
      color: string;
      /** Every multiple of a `step`, or a list of 1 to 100 increasing levels. */
      levels: { step: number } | readonly number[];
      /** How labels and tooltips write the levels. Fixed `decimals` must write every level exactly. */
      format?: NumberFormat | undefined;
    }
);

/**
 * A field as cells, each coloured by its value and reaching halfway to the next on the plot. Neighbours of
 * one colour along a row are one mark, whose tooltip gives the range of their values. Cells are solid,
 * whatever the `style`.
 */
export type RasterSeries = FieldSeries & { type: 'raster' };

/** How a field's values are drawn: each at its place, as contours run between them, or in a cell round it. */
type Drawn = 'at-places' | 'in-cells';

/** A value at each crossing of a column and a row; once the axes are known, both increase. */
interface CheckedGrid {
  kind: 'grid';
  drawn: Drawn;
  x: number[];
  y: number[];
  /** One row per entry of `y`. */
  values: (number | null)[][];
  /** Two opposite corners of what is drawn of it: the outermost places, or the edges of the cells round them. */
  corners: readonly Place[];
}

/** A place on x and y, and what is given for it. */
type Place = readonly [x: number, y: number, ...rest: number[]];

/** Values at places of their own, from which a grid is filled in where the chart draws them. */
interface CheckedSamples {
  kind: 'samples';
  drawn: Drawn;
  points: (readonly [x: number, y: number, value: number])[];
  interpolate: Interpolation;
  columns: number;
}

export type CheckedField = CheckedGrid | CheckedSamples;

/** The levels a contour series of one colour gives itself: every multiple of a step, or a list. */
type CheckedLevels = { step: number } | number[];

/** How few samples a field can have, and how many columns and rows its grid. */
export interface FieldLimits {
  leastSamples: number;
  mostPlaces: number;
}
const FLAT_LIMITS: FieldLimits = { leastSamples: 2, mostPlaces: MAX_POINTS };

export function readField(r: Fields, path: string, reserve: (count: number) => void, drawn: Drawn, limits = FLAT_LIMITS): CheckedField {
  const field = r.required('data', (dataPath, raw): CheckedField => {
    if (Array.isArray(raw)) return readSamples(r, dataPath, raw, reserve, drawn, limits.leastSamples);
    if (typeof raw !== 'object' || raw === null) fail(dataPath, `must be a grid { x, y, values } or a list of [x, y, value] samples, got ${show(raw)}`);
    return readGrid(dataPath, raw, reserve, drawn, limits.mostPlaces);
  });
  for (const key of ['interpolate', 'columns']) {
    if (field.kind === 'grid' && r.has(key)) fail(`${path}.${key}`, 'is for samples: a grid gives its own columns, and a value at each');
  }
  return field;
}

function readSamples(r: Fields, path: string, raw: unknown, reserve: (count: number) => void, drawn: Drawn, least: number): CheckedSamples {
  return {
    kind: 'samples',
    drawn,
    points: list(least, MAX_SAMPLES, coordinates(['x', 'y', 'value']), reserve)(path, raw),
    interpolate: r.optional('interpolate', oneOf(INTERPOLATIONS)) ?? 'linear',
    columns: r.optional('columns', integer(2, MAX_COLUMNS)) ?? DEFAULT_COLUMNS,
  };
}

const gapOrValue = nullable(number(-MAX_VALUE, MAX_VALUE, 'or null for a gap'));

function readGrid(path: string, raw: unknown, reserve: (count: number) => void, drawn: Drawn, most: number): CheckedGrid {
  const r = fields(path, raw);
  r.allow(['x', 'y', 'values']);
  const places = list(2, most, coordinate);
  const x = r.required('x', places);
  const y = r.required('y', places);
  // Every crossing is a data point, counted before the values are read.
  reserve(x.length * y.length);
  return { kind: 'grid', drawn, x, y, values: r.required('values', list(y.length, y.length, list(x.length, x.length, gapOrValue))), corners: [] };
}

const levelList = rising('level', 1, MAX_LEVELS, anyValue);

const checkLevels: Check<CheckedLevels> = (path, raw) => {
  if (Array.isArray(raw)) return levelList(path, raw);
  if (typeof raw !== 'object' || raw === null) fail(path, `must be { step } or a list of levels, got ${show(raw)}`);
  const r = fields(path, raw);
  r.allow(['step']);
  return { step: r.required('step', checkStep) };
};

export function readContour(r: Fields, path: string, reserve: (count: number) => void) {
  const display = r.optional('display', oneOf(CONTOUR_DISPLAYS)) ?? 'filled';
  // Lines of one colour are off the colour axis, so their levels are their own; any other contour's
  // levels are that axis'.
  const ownColor = display === 'lines' && r.optional('color', color) !== undefined;
  if (!ownColor && r.has('levels')) {
    fail(`${path}.levels`, `is for lines of one colour: ${display === 'lines' ? 'give the series a color, or ' : ''}set the levels on colorAxis, by its step, ticks or a classed scale`);
  }
  if (!ownColor && r.has('format')) fail(`${path}.format`, 'is for lines of one colour: set how the levels are written on colorAxis.format');
  return { display, levels: ownColor ? readOwnLevels(r, path) : undefined, field: readField(r, path, reserve, 'at-places') };
}

/** The levels of lines of one colour, and the format that writes each of them exactly. */
function readOwnLevels(r: Fields, path: string) {
  const given = r.optional('levels', checkLevels)
    ?? fail(`${path}.levels`, 'is missing: lines with a color of their own are off the colour axis, so they give their own levels');
  const format = readNumberFormat(r);
  if (Array.isArray(given)) given.forEach((level, i) => checkWritten(level, `${path}.levels[${i}]`, { path, format }));
  // Where a step is written exactly, so is each of its multiples.
  else checkWritten(given.step, `${path}.levels.step`, { path, format });
  return { given, format };
}

export function readRaster(r: Fields, path: string, reserve: (count: number) => void) {
  return { field: readField(r, path, reserve, 'in-cells') };
}

/**
 * Reads a field's places by the axes they are on, and puts a grid's columns and rows in increasing order,
 * whichever way the spec gives them.
 */
export function resolveField(field: CheckedField, path: string, axes: { x: CheckedLinearAxis; y: CheckedLinearAxis }): void {
  if (field.kind === 'samples') {
    readEach(field.points, path, [readerOn(axes.x), readerOn(axes.y), anyValue]);
    return;
  }
  for (const key of ['x', 'y'] as const) {
    const read = readerOn(axes[key]);
    field[key] = field[key].map((place, i) => read(`${path}.${key}[${i}]`, place));
  }
  if (inOrder(field.x, `${path}.x`, axes.x) < 0) {
    field.x.reverse();
    field.values.forEach((row) => row.reverse());
  }
  if (inOrder(field.y, `${path}.y`, axes.y) < 0) {
    field.y.reverse();
    field.values.reverse();
  }
  const [x, y] = (['x', 'y'] as const).map((key) =>
    (field.drawn === 'in-cells' ? cellEnds(field[key], `${path}.${key}`, axes[key]) : [field[key][0]!, field[key].at(-1)!] as const));
  field.corners = [[x![0], y![0]], [x![1], y![1]]];
}

/**
 * The outer edges of the cells round `places`. A cell reaches halfway to the places beside it on the plot,
 * and as far past the first and the last.
 */
function cellEnds(places: readonly number[], path: string, axis: CheckedLinearAxis): readonly [number, number] {
  const ends = [settledEdge(axis, places[0]!, places[1]!), settledEdge(axis, places.at(-1)!, places.at(-2)!)] as const;
  const [least, most] = shownOn(axis.kind);
  if (!(ends[0] >= least && ends[1] <= most)) fail(path, `has a cell round an outer place that reaches past what ${axis.path} can show`);
  return ends;
}

/**
 * The edge halfway past `place` from `next`, without the rounding of its arithmetic, which is far below a
 * cell's width: the axis' own end where the spec fixes one there, so that a raster fits ends set at its edges.
 */
function settledEdge(axis: CheckedLinearAxis, place: number, next: number): number {
  const edge = halfwayPast(axis.kind, place, next);
  // A millionth of a cell, which no drawing shows, and which places far from 0 are still exact to. On a log
  // axis the edge is a product, as exact as its own size.
  const slack = axis.kind === 'log' ? edge * 1e-12 : Math.abs(place - next) * 1e-6;
  return [axis.min, axis.max].find((end) => end !== undefined && Math.abs(end - edge) <= slack) ?? roundingTo(slack)(edge);
}

/** Whether places increase (1) or decrease (-1): the first two say which, and every other must follow. */
function inOrder(places: readonly number[], path: string, axis: CheckedLinearAxis): number {
  const direction = Math.sign(places[1]! - places[0]!);
  places.forEach((place, i) => {
    if (i > 0 && !((place - places[i - 1]!) * direction > 0)) {
      const [before, here] = [places[i - 1]!, place].map((value) => writtenOn(axis.kind, value));
      fail(`${path}[${i}]`, `must keep increasing or keep decreasing, but ${here} follows ${before}`);
    }
  });
  return direction;
}

/** The values of a field, without its gaps. */
export function fieldValues(field: CheckedField): number[] {
  return field.kind === 'grid' ? field.values.flat().filter((value) => value !== null) : field.points.map(([, , value]) => value);
}

/** The places a field's axes reach: all its samples, or the corners of what is drawn of its grid. */
export function fieldPlaces(field: CheckedField): readonly Place[] {
  return field.kind === 'samples' ? field.points : field.corners;
}
