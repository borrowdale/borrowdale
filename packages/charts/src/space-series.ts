// Reading a chart in space: a surface in a box on a square floor, the box's three axes, and the side it is looked
// at from.
import type { CheckedChartBase } from './chart-base.js';
import { checkContinuousAxis, readerOn, type CheckedLinearAxis } from './check-axis.js';
import { readField, resolveField, type FieldLimits, type FieldSamples, type ValueGrid } from './field-series.js';
import { fail, fields, integer, number, oneOf, type Check, type Fields } from './read.js';
import type { LinearAxis, LogAxis, SeriesBase, SqrtAxis, TimeAxis } from './types.js';
import type { SeriesOf } from './validate.js';

/** The most lines across a surface each way: the columns and rows of its grid, and those drawn. */
const MAX_LINES = 100;
/** Three samples make its first triangle. */
const LIMITS: FieldLimits = { leastSamples: 3, mostPlaces: MAX_LINES };
/** The most lines drawn across a surface each way, between its edges, where the spec does not say. */
const DEFAULT_MESH_LINES = 20;
/** Flatter or steeper than these, the floor or the walls close up, and their labels with them. */
const ELEVATIONS = [10, 80] as const;
const BOX_HEIGHTS = [0.1, 2] as const;
const DEFAULT_VIEW = { azimuth: 30, elevation: 30, boxHeight: 0.5 };

/** From which side and how far from above a chart in space is looked at, and how tall its box is. */
export interface SpaceView {
  /**
   * How far the box is turned about its middle, in degrees, -360 to 360. At 0, x runs to the right and y away from
   * the viewer; at 90, x runs away and y to the left. Defaults to 30.
   */
  azimuth?: number | undefined;
  /** How far above the floor the viewer stands, in degrees, 10 to 80. Defaults to 30. */
  elevation?: number | undefined;
  /** The height of the box, in sides of its square floor, 0.1 to 2. Defaults to 0.5. */
  boxHeight?: number | undefined;
}

/** An axis of the floor: linear, time, log or square-root. Its labels are not rotated. */
export type SpaceFloorAxis =
  | Omit<LinearAxis, 'labelAngle' | 'percent' | 'baseline'>
  | Omit<TimeAxis | LogAxis | SqrtAxis, 'labelAngle'>;

/** The axes of a chart in space: `x` and `y` along the sides of its floor, `z` up from it. */
export interface SpaceAxes {
  x: SpaceFloorAxis;
  y: SpaceFloorAxis;
  /**
   * Linear, log or square-root. Left out, it is linear, with the title and the number format of the colour axis, or with
   * neither for a surface with a `color`.
   */
  z?: Omit<LinearAxis, 'labelAngle' | 'percent' | 'baseline'> | Omit<LogAxis | SqrtAxis, 'labelAngle'> | undefined;
}

/**
 * A surface: a value at every place on the floor, as a height. A grid's values are joined in cells, and samples in
 * the triangles of their Delaunay triangulation on the floor. What is in front hides what is behind. Each cell or
 * triangle is in the colour of the mean of its values, through the colour axis, or white with a `color`. See-through
 * `stops` of that axis would show what is behind.
 */
export interface SurfaceSeries extends SeriesBase {
  type: 'surface';
  /** A grid of 2 to 100 columns and 2 to 100 rows, or 3 to 2,000 samples that are not all on one line. */
  data: ValueGrid | FieldSamples;
  /** Draws the field's contours on the floor: at the levels of the colour axis, or for a surface with a `color` at the ticks of z. */
  floor?: 'contours' | undefined;
  /**
   * The most lines drawn across a grid's surface each way, between its edges, which are drawn too: 0 to 100,
   * default 20. At 0 no line is drawn, which is an error with a `color`. A surface of samples has every side of its triangles drawn, or none at 0.
   */
  meshLines?: number | undefined;
}

/** A surface as read. */
export type Surface = Extract<SeriesOf<'space'>, { type: 'surface' }>;

export type CheckedView = Required<{ [K in keyof SpaceView]: number }>;

export interface CheckedSpaceChart extends CheckedChartBase {
  system: 'space';
  x: CheckedLinearAxis;
  y: CheckedLinearAxis;
  /** Undefined where the spec gives none: `heightAxisOf` says what it is then. */
  z: CheckedLinearAxis | undefined;
  view: CheckedView;
  /** One series: two surfaces could cut through each other. */
  series: [SeriesOf<'space'>];
}

export function readSurface(r: Fields, path: string, reserve: (count: number) => void) {
  const field = readField(r, path, reserve, 'at-places', LIMITS);
  const meshLines = r.optional('meshLines', integer(0, MAX_LINES)) ?? DEFAULT_MESH_LINES;
  // White, and without a line on it, it could not be seen.
  if (meshLines === 0 && r.has('color')) fail(`${path}.meshLines`, 'must be above 0 on a surface with a color, which is white with lines in that colour');
  return { field, floor: r.optional('floor', oneOf(['contours'])), meshLines };
}

const LINEAR_KEYS = ['type', 'title', 'min', 'max', 'step', 'ticks', 'grid', 'hidden', 'format'];
const LOG_KEYS = LINEAR_KEYS.filter((key) => key !== 'step');
const HEIGHT_KEYS = { linear: LINEAR_KEYS, log: LOG_KEYS, sqrt: LINEAR_KEYS };
const checkFloorAxis = checkContinuousAxis({ ...HEIGHT_KEYS, time: LINEAR_KEYS }, true);
const checkHeightAxis = checkContinuousAxis(HEIGHT_KEYS, true);

const checkView: Check<CheckedView> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['azimuth', 'elevation', 'boxHeight']);
  return {
    azimuth: r.optional('azimuth', number(-360, 360)) ?? DEFAULT_VIEW.azimuth,
    elevation: r.optional('elevation', number(...ELEVATIONS)) ?? DEFAULT_VIEW.elevation,
    boxHeight: r.optional('boxHeight', number(...BOX_HEIGHTS)) ?? DEFAULT_VIEW.boxHeight,
  };
};

/** Checks a chart in space: one surface, with its places read on the axes of its floor, and no height that z cannot show. */
export function checkSpaceChart(r: Fields, base: CheckedChartBase, series: SeriesOf<'space'>[]): CheckedSpaceChart {
  const [entry, second] = series as [SeriesOf<'space'>, SeriesOf<'space'>?];
  if (second) fail(second.path, `is a second surface, which could cut through ${entry.path}: a chart draws one`);
  const axes = r.required('axes', fields);
  axes.allow(['x', 'y', 'z']);
  const [x, y] = [axes.required('x', checkFloorAxis), axes.required('y', checkFloorAxis)];
  const z = axes.optional('z', checkHeightAxis);
  const path = `${entry.path}.data`;
  if (z) checkHeights(entry, path, z);
  resolveField(entry.field, path, { x, y });
  return { ...base, system: 'space', x, y, z, view: r.optional('view', checkView) ?? DEFAULT_VIEW, series: [entry] };
}

/**
 * The z axis of a chart. Where the spec gives none it is linear, with the title and the number format of the colour axis,
 * which shows the same values, or with neither for a surface with a `color`. Asked as the chart is laid out, since a
 * figure can change its colour axis after the chart is checked.
 */
export function heightAxisOf({ z, color }: CheckedSpaceChart): CheckedLinearAxis {
  if (z) return z;
  const plain = checkHeightAxis('axes.z', { type: 'linear' });
  // An error in its title is one in that of the colour axis.
  return color ? { ...plain, path: 'colorAxis', title: color.title, format: color.numberFormat } : plain;
}

/**
 * Fails for a value that z cannot show, such as 0 on a log axis. Runs before `resolveField`, which can turn a grid's columns
 * and rows round, so that the error names the place as the spec lists it.
 */
function checkHeights({ field }: SeriesOf<'space'>, path: string, z: CheckedLinearAxis): void {
  const height = readerOn(z);
  if (field.kind === 'samples') field.points.forEach(([, , value], i) => height(`${path}[${i}][2]`, value));
  else field.values.forEach((row, j) => row.forEach((value, i) => value !== null && height(`${path}.values[${j}][${i}]`, value)));
}
