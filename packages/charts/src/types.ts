import type { Seed, Sketch, SketchStyle } from '@borrowdale/core';
import type { Font, TextLayout } from '@borrowdale/text';
import type { DistributionSeries, HistogramSeries, MarketSeries, RelationshipSeries } from './statistics/types.js';
import type { Orientation } from './orientation.js';
import type { ContourSeries, RasterSeries } from './field-series.js';
import type { PolygonSeries } from './polygon-series.js';
import type { VectorSeries } from './vector-series.js';
import type { UnitsSeries } from './units-series.js';
import type { FunnelSeries } from './funnel-series.js';
import type { LiquidSeries } from './liquid-series.js';
import type { VennSeries } from './venn-series.js';
import type { HierarchySeries } from './hierarchy-series.js';
import type { GraphSeries } from './graph-series.js';
import type { WordCloudSeries } from './word-cloud-series.js';
import type { ParallelAxes, ParallelCoordinatesSeries, ParallelSetsSeries } from './parallel-series.js';

/**
 * A chart, as plain data that can come from JSON. Its series' type picks its coordinate system, and
 * every series must draw in the same one, with that system's axes: `x` and `y` for cartesian
 * series, `angle` (and optionally `radius`) for polar series (radar, rose, radial bar, polar line,
 * area and scatter), optionally `angle` for a gauge, optionally `time` for a timeline, `dimensions`
 * for parallel coordinates and parallel sets, none for a pie, a Venn diagram, a hierarchy, a graph or
 * a word cloud.
 */
export interface ChartSpec {
  width: number;
  height: number;
  title?: string | undefined;
  /**
   * Varies the strokes of every mark. A finite number, or a string of at most 100 characters. Each
   * mark's seed also comes from its series and category, so a mark keeps its strokes when other
   * data change. Defaults to 1.
   */
  seed?: Seed | undefined;
  /** For every label, in user units, from 1 to 200. The title is 4 units larger. Defaults to 12. */
  fontSize?: number | undefined;
  /** Defaults to `top` with two or more entries or a colour axis, and to `none` otherwise. */
  legend?: LegendPosition | undefined;
  /**
   * Applies to every shape the chart draws, axes too, under each series' own `style`. Its `stroke`,
   * `fill` and `strokeLineDash` replace every series' `color` and `dash`, except that a word cloud's
   * words take the `stroke` only under a `fill` of `none`. It takes no `seed`. Its
   * `stroke` and `fill` must be colours, as for a series' `color`, and `strokeWidth` and
   * `fillWeight` 0 to 100.
   */
  style?: SketchStyle | undefined;
  axes?: CartesianAxes | PolarAxes | GaugeAxes | TimelineAxes | ParallelAxes | undefined;
  /** Up to 100 Cartesian annotations. Numeric coordinates contribute to automatic domains. */
  annotations?: readonly Annotation[] | undefined;
  /**
   * How the values of heatmap, polar heatmap, calendar, horizon, contour and raster series become
   * colours, and the legend that shows it. Only for a chart with such a series, which gets the default
   * one without it; contour lines with a `color` of their own are not one.
   */
  colorAxis?: ColorAxis | undefined;
  series: readonly Series[];
}

export const COLOR_SCALE_KINDS = ['sequential', 'diverging', 'quantize', 'quantile', 'threshold'] as const;

/**
 * How a colour axis turns values into colours: `sequential` runs through its colours from the lowest
 * value to the highest; `diverging` runs from its first colour to its middle one at `midpoint` and on
 * to its last; `quantize` cuts the domain into `classes` equal parts; `quantile` into `classes` parts
 * holding as many values each; `threshold` at its `breaks`. The classed kinds give each class one
 * colour, sampled evenly from the scheme or stops.
 */
export type ColorScaleKind = (typeof COLOR_SCALE_KINDS)[number];

export const COLOR_SCHEMES = ['viridis', 'red-blue', 'blue-red'] as const;

/**
 * Named colours for a colour axis, all readable with the common forms of colour blindness:
 * `viridis` from dark purple to yellow, `red-blue` from dark red through white to dark blue, and
 * `blue-red` the other way, for values where high reads as warm.
 */
export type ColorScheme = (typeof COLOR_SCHEMES)[number];

/**
 * A colour axis: a linear axis of values whose colours fill cells and bands, or draw contour lines. Its
 * ends round out to ticks unless fixed, as a linear axis' do, and a value beyond a fixed end is an error.
 * Its `step`, `ticks` or class boundaries are also the levels of contours. Its legend is a ramp labelled at
 * its ends, or one swatch per class labelled at the class boundaries, and a "no value" swatch when a cell
 * has none; a gap in a contour or raster is left empty, with no swatch. A value on a class boundary is in
 * the class above it. Series whose values need different default scales, such as a correlation and a plain
 * heatmap, cannot share it. Each option is for the scales it names; on another it is an error.
 */
export interface ColorAxis extends Omit<ContinuousAxisBase, 'grid' | 'hidden' | 'labelAngle'> {
  /**
   * Defaults to `sequential`, to `diverging` on a correlation heatmap (fixed at -1 and 1 unless `min`
   * or `max` is set), and to `quantize` on a horizon chart.
   */
  scale?: ColorScaleKind | undefined;
  /**
   * The colours, by name. Defaults to `red-blue` for a diverging scale and on a horizon chart, and
   * to `viridis` otherwise. Not with `stops`.
   */
  scheme?: ColorScheme | undefined;
  /** 2 to 32 colours, from the lowest value to the highest, each a 3, 4, 6 or 8-digit hex code. */
  stops?: readonly string[] | undefined;
  /**
   * For `quantize` and `quantile`: 2 to 12 classes. Defaults to 5, and to twice `layers` on a horizon
   * chart. Quantile classes need as many distinct values, and tied or nearly equal values that would
   * leave a class empty are an error.
   */
  classes?: number | undefined;
  /**
   * For `threshold`, which needs them: 1 to 11 increasing values, each starting a class, and each one
   * the axis' `format` writes exactly, as the legend states it.
   */
  breaks?: readonly number[] | undefined;
  /**
   * For `diverging`: the value of the middle colour, inside the domain. Defaults to 0 when the domain
   * spans it, else the middle of the domain.
   */
  midpoint?: number | undefined;
}

/**
 * A place on an axis: a number on a continuous axis, an ISO 8601 time or milliseconds on a time axis,
 * or a category name on a band axis.
 */
export type ChartValue = number | string;
export type ChartPosition = readonly [x: ChartValue, y: ChartValue];
interface AnnotationStyle {
  color?: string | undefined;
  layer?: 'back' | 'front' | undefined;
}
export type Annotation = AnnotationStyle & (
  | { type: 'line'; axis: 'x' | 'y' | 'y2'; value: ChartValue; label?: string | undefined }
  | { type: 'band'; axis: 'x' | 'y' | 'y2'; from: ChartValue; to: ChartValue }
  | { type: 'region'; from: ChartPosition; to: ChartPosition; axis?: 'y' | 'y2' | undefined }
  | { type: 'arrow'; from: ChartPosition; to: ChartPosition; axis?: 'y' | 'y2' | undefined }
  | { type: 'label'; at: ChartPosition; text: string; axis?: 'y' | 'y2' | undefined }
);

/** A panel's place in the grid, and what stands on it. */
interface PanelPlace {
  /** The column it starts in, counted from 0. Defaults to 0. */
  column?: number | undefined;
  /** The row it starts in, counted from 0. Defaults to 0. */
  row?: number | undefined;
  /** How many columns it takes. Defaults to 1. */
  columnSpan?: number | undefined;
  /** How many rows it takes. Defaults to 1. */
  rowSpan?: number | undefined;
  /** Charts and finished drawings on its plot, or on its whole box where it has no x and y axes, each over those before it. */
  insets?: readonly InsetSpec[] | undefined;
}

/** A chart that is part of a figure: a chart's own fields. The figure sets the size, seed and font size of all of them. */
interface ChartInFigure extends Pick<ChartSpec, 'axes' | 'annotations' | 'colorAxis' | 'series'> {
  /** Written above its plot, in the size of its labels, and cut short to its width. */
  title?: string | undefined;
  /** `none` keeps its names out of the figure's legend, unless another panel lists them; its colour scale stays in it. Its names are listed by default. */
  legend?: 'none' | undefined;
  /** As a chart's `style`, over the figure's. */
  style?: SketchStyle | undefined;
}

/** A finished drawing that is part of a figure, such as a map. It brings its own legend, colours and style. */
interface DrawingInFigure {
  /** Its name in the `drawings` of `layoutPanels`, whose function draws it. Each drawing stands in one place of a figure. */
  drawing: string;
  /** Written above it, in the size of the figure's labels, and cut short to its width. */
  title?: string | undefined;
}

/**
 * Where an inset stands: the room kept free on each side of it, as a share of the width or the height of what it stands
 * on, as CSS means its `inset`. Each is 0 to 1 and defaults to 0.03, and opposite sides must add up to less than 1. Two
 * of them put it in a corner: `{ right: 0.6, bottom: 0.5 }` is at the top left.
 */
interface InsetPlace {
  left?: number | undefined;
  right?: number | undefined;
  top?: number | undefined;
  bottom?: number | undefined;
  /**
   * Whether it may hide marks, labels and annotations: `refuse` makes that an error, and `hide` allows it. Gridlines,
   * axes, and annotations across the whole plot are never missed. Defaults to `refuse` over a chart, and to `hide` over
   * a finished drawing, whose data the figure cannot tell from the rest of it: there `refuse` finds marks and texts only.
   */
  covered?: 'refuse' | 'hide' | undefined;
}

/**
 * A chart or a finished drawing on the plot of a panel, on a white plate. Its x and y scales are its own, whatever its
 * figure shares. Its names have the colours that they have in the panels, and it has no insets itself.
 */
export type InsetSpec = InsetPlace & (ChartInFigure | DrawingInFigure);

/** One chart of a figure: a chart's own fields, and its place in the grid. */
export interface PanelSpec extends ChartInFigure, PanelPlace {}

/** A finished drawing in the grid of a figure, in the room that a chart there has for its plot. */
export interface DrawingPanelSpec extends DrawingInFigure, PanelPlace {}

/**
 * A figure of 1 to 100 charts in a grid, their insets counted, as plain data that can come from JSON. The plots of a column start
 * and end at the same x, and those of a row at the same y, whatever room their labels need.
 */
export interface PanelsSpec extends Pick<ChartSpec, 'width' | 'height' | 'title' | 'seed' | 'fontSize' | 'legend' | 'style'> {
  /** How the width left for the plots is divided between the columns: 1 to 100 numbers, each 0.000001 to 1,000,000. Defaults to equal shares, for as many columns as the panels use. */
  columns?: readonly number[] | undefined;
  /** How the height left for the plots is divided between the rows, as `columns` divides the width. Defaults to equal shares, for as many rows as the panels use. */
  rows?: readonly number[] | undefined;
  /** The room between two panels, in user units, 0 to 1,000. Defaults to 12. */
  gap?: number | undefined;
  /**
   * Which panels show one scale, over the data of all of them: those that take the same columns for `x`
   * (`column`) or the same rows for `y` (`row`), or `all`. Of the panels that show an axis in the same columns only the
   * lowest has the labels of `x`, and of those in the same rows only the leftmost has those of `y`. `color` gives all
   * panels with series coloured by value one scale, shown once in the legend. Without `share` every panel has scales
   * of its own.
   */
  share?: { x?: 'column' | 'all' | undefined; y?: 'row' | 'all' | undefined; color?: 'all' | undefined } | undefined;
  panels: readonly (PanelSpec | DrawingPanelSpec)[];
}

/** What the caller, not the spec, decides: trusted, so never taken from chart data. */
export interface LayoutChartOptions {
  /** The font every label is measured and drawn in. Defaults to Excalifont. */
  font?: Font | undefined;
}

/** What `layoutPanels` asks of a finished drawing. All four are fields of a chart's and of a map's spec, and stay the only ones. */
export interface DrawingBox {
  /** In user units, with the padding that every chart and map keeps at its edges. */
  width: number;
  height: number;
  /** The figure's. */
  fontSize: number;
  /** From the figure's `seed` and the place of the drawing, so that no two parts of a figure wobble alike. */
  seed: number;
}

/** Lays out a finished drawing of the size it is asked for, in the font of the figure, as `(box) => layoutMap({ ...map, ...box })` does. */
export type PanelDrawing = (box: DrawingBox) => ChartLayout;

/** As for a chart, and the finished drawings of a figure. */
export interface LayoutPanelsOptions extends LayoutChartOptions {
  /** The finished drawings that the spec names. Each function is called once, when the size of its place is known. */
  drawings?: ReadonlyMap<string, PanelDrawing> | undefined;
}

export const LEGEND_POSITIONS = ['top', 'bottom', 'right', 'none'] as const;

export type LegendPosition = (typeof LEGEND_POSITIONS)[number];

/** Bars stand on the band axis; with `y` as the band axis they are horizontal. */
export interface CartesianAxes {
  /** Any axis but a `rank` one, which only `y` can be. */
  x: Exclude<Axis, RankAxis>;
  y: Axis;
  /**
   * A second value axis on the right, for series with `axis: 'y2'`: linear, log or square-root. Needs
   * `x` to be the band axis.
   */
  y2?: LinearAxis | LogAxis | SqrtAxis | undefined;
}

/**
 * The axes of a polar chart: `angle` around the circle and `radius` out from the centre. Each series
 * type says which of them holds its categories.
 */
export interface PolarAxes {
  angle: AngleBandAxis | AngleLinearAxis;
  /** Defaults to a linear axis. */
  radius?: RadiusLinearAxis | RadiusBandAxis | undefined;
}

/** The part of the circle an angle axis takes up. */
export interface Sweep {
  /**
   * Degrees clockwise from the top. Defaults to 0 and 360. `endAngle` must be greater than
   * `startAngle` and at most 360 past it.
   */
  startAngle?: number | undefined;
  endAngle?: number | undefined;
}

/**
 * Categories around the circle: the spokes of a radar chart, the wedges of a rose. On a whole turn
 * the first is at `startAngle`; on part of one each takes an equal share, centred in it.
 */
export interface AngleBandAxis extends Omit<BandAxis, 'title' | 'labelAngle' | 'weights'>, Sweep {}

/** Values around the circle, from the start of the sweep to its end. */
export interface AngleLinearAxis extends Omit<ContinuousAxisBase, 'title' | 'labelAngle'>, Sweep {}

/** The hole in the middle, as a share of the radius, from 0 to 0.95. Defaults to 0. */
interface Hole {
  innerRadius?: number | undefined;
}

/** Values out from the centre, from 0 unless `min` is set. */
export interface RadiusLinearAxis extends Omit<ContinuousAxisBase, 'title' | 'labelAngle'>, Hole {
  /**
   * Gridlines as polygons through the spokes, or as circles. Defaults to `polygon` when every series
   * is a radar, else `circle`. A polygon needs a band angle axis.
   */
  shape?: 'polygon' | 'circle' | undefined;
}

/** Categories out from the centre, as rings, the first outermost. */
export interface RadiusBandAxis extends Omit<BandAxis, 'title' | 'labelAngle' | 'weights'>, Hole {}

/** The dial of a gauge. Defaults to 0 to 100 over -120 to 120 degrees. */
export interface GaugeAxes {
  angle: GaugeAxis;
}

/**
 * A gauge's dial: values from the start of the sweep to its end, with ticks and labels inside the
 * rim. Without `min` and `max` it reaches from 0 to the values, rounded out to ticks; it shows 0
 * unless `min` or `max` leaves it out. A whole turn
 * (`startAngle` 0, `endAngle` 360) makes a clock or a compass.
 */
export interface GaugeAxis extends Omit<ContinuousAxisBase, 'title' | 'grid' | 'labelAngle'>, Sweep {
  /**
   * Coloured stretches of the dial, such as green, amber and red, in order and not overlapping: each
   * `from` below its `to`, and at or above the previous band's `to`. At most 100.
   */
  bands?: readonly GaugeBand[] | undefined;
}

export interface GaugeBand {
  from: number;
  to: number;
  /** As a series' `color`. */
  color: string;
}

/** A cartesian axis. Polar and gauge axes are band or linear only. */
export type Axis = BandAxis | LinearAxis | TimeAxis | LogAxis | SqrtAxis | RankAxis;

export interface BandAxis {
  type: 'band';
  /** 1 to 1,000 names, each unique and at most 100 characters. */
  categories: readonly string[];
  /**
   * Relative Cartesian category widths, one per category, each from 0.000001 to 1000000. Or `stacks`:
   * each category as wide as the total of its stack, as a Marimekko or mosaic chart draws it. That
   * needs every series to be a bar of one stack, on a percent axis.
   */
  weights?: readonly number[] | 'stacks' | undefined;
  title?: string | undefined;
  /** Draws neither the axis nor its labels, as in a sparkline. */
  hidden?: boolean | undefined;
  /**
   * Rotates the tick labels, clockwise in degrees from -90 to 90: -45 slants x labels up to the
   * right, ending at their ticks. The axis makes room for the rotated labels. Defaults to 0.
   */
  labelAngle?: number | undefined;
}

/**
 * The keys every axis made from a linear one shares: the polar, gauge, colour and timeline axes, and the
 * log and square-root axes. `LinearAxis` adds what a cartesian value axis stacks with.
 */
interface ContinuousAxisBase {
  type: 'linear';
  title?: string | undefined;
  /**
   * Fixes the end of the axis. By default it is rounded out from the data to a tick. Data beyond a
   * fixed end is an error, and `max` must be greater than `min`.
   */
  min?: number | undefined;
  max?: number | undefined;
  /**
   * Puts a tick at every multiple of this, counted from zero, and rounds free ends out to one, in
   * place of the automatic nice step. A number above 0 with at most 20 decimals that gives at most
   * 1,000 ticks. Not with `ticks`.
   */
  step?: number | undefined;
  /**
   * Puts ticks exactly at these values, increasing and within any fixed end: a number is labelled in
   * the axis format, `{ value, label }` with its own label of at most 100 characters. Free ends reach
   * the outermost tick or value. 1 to 1,000 ticks. Not with `step`.
   */
  ticks?: readonly (number | AxisTick)[] | undefined;
  /** Gridlines across the plot at each tick. Defaults to true, except on `y2`. */
  grid?: boolean | undefined;
  hidden?: boolean | undefined;
  /**
   * Rotates the tick labels, clockwise in degrees from -90 to 90: -45 slants x labels up to the
   * right, ending at their ticks. The axis makes room for the rotated labels. Defaults to 0.
   */
  labelAngle?: number | undefined;
  format?: NumberFormat | undefined;
}

export interface LinearAxis extends ContinuousAxisBase {
  /**
   * Stacks on this axis show each value as its share of the stack's total. Only bar and area series
   * may use it, on a chart with a band axis.
   */
  percent?: boolean | undefined;
  /**
   * Where the areas on this axis stand: on 0 (`zero`, the default), centred on 0 (`silhouette`), or
   * on a baseline that keeps their slopes as flat as it can (`wiggle`): a stream graph. Only area
   * series may use a baseline other than `zero`, none of them negative, and not with `percent`.
   */
  baseline?: StackBaseline | undefined;
}

/**
 * Values spaced by their base-10 logarithm, so each power of ten takes the same length: for data
 * that spans several of them. Only values above 0 can be shown, from 1e-20 up; bars, areas and percent
 * stacks stand on 0, so a log axis cannot hold them. Free ends round out to powers of ten. Ticks are at
 * 1, 2 and 5 times the powers of ten, or every one to nine times, or the powers alone, as the length
 * allows; it takes no `step`, `percent` or `baseline`.
 */
export interface LogAxis extends Omit<ContinuousAxisBase, 'type' | 'step'> {
  type: 'log';
}

/**
 * Values spaced by their square root, signed so negative values mirror positive ones: the area of a
 * bubble or bar grows with its value. Ticks are a linear axis' ticks. It takes no `percent` or `baseline`.
 */
export interface SqrtAxis extends Omit<ContinuousAxisBase, 'type'> {
  type: 'sqrt';
}

/**
 * Ranks, for bump series: 1 at the top down to the last rank a series takes, or to an annotation
 * placed past it, at most 100, with a tick at each. Only a chart's y axis can be one, with a band x
 * axis, and only bump series are drawn on it; it takes no ends, step, ticks or format.
 */
export interface RankAxis {
  type: 'rank';
  title?: string | undefined;
  grid?: boolean | undefined;
  hidden?: boolean | undefined;
  labelAngle?: number | undefined;
}

export const TIME_UNITS = ['millisecond', 'second', 'minute', 'hour', 'day', 'week', 'month', 'year'] as const;

/** A calendar unit of a time axis' step. */
export type TimeUnit = (typeof TIME_UNITS)[number];

/**
 * Times, in UTC, as ISO 8601 strings ("2026-11-01", "2026-11-01T09:30Z", "2026-11-01T09:30+01:00")
 * or milliseconds since 1970-01-01T00:00Z, from year 0000 to 9999. A date and time must end in `Z`
 * or an offset, since one without would be local time. Ticks fall on calendar boundaries in UTC, weeks
 * starting on Monday, and are labelled without locale data at the coarsest level each falls on:
 * "2026", "Nov", "3 Nov", "09:30". Free ends round out to those boundaries.
 */
export interface TimeAxis {
  type: 'time';
  title?: string | undefined;
  min?: ChartValue | undefined;
  max?: ChartValue | undefined;
  /** A tick on every boundary of `every` (default 1) of `unit`, in place of the automatic choice. */
  step?: { unit: TimeUnit; every?: number | undefined } | undefined;
  /** Ticks exactly at these times, increasing: each a time, or `{ value, label }`. Not with `step`. */
  ticks?: readonly (ChartValue | { value: ChartValue; label?: string | undefined })[] | undefined;
  grid?: boolean | undefined;
  hidden?: boolean | undefined;
  labelAngle?: number | undefined;
  /** `months`: the 12 names its labels give the months, each at most 20 characters. English by default. */
  format?: { months?: readonly string[] | undefined } | undefined;
}

/** A tick at `value` labelled `label` rather than its value. */
export interface AxisTick {
  value: number;
  label?: string | undefined;
}

/**
 * How tick labels, tooltips and the levels on contour lines write numbers. Never locale-dependent, so every
 * engine agrees.
 */
export interface NumberFormat {
  /**
   * A whole number from 0 to 20. By default, tick labels get the fewest decimals that tell the
   * ticks apart, and tooltips every decimal the value has. A series that works its values out from others
   * says beside its `format` how many it writes.
   */
  decimals?: number | undefined;
  /** Between groups of three digits. Defaults to `,`. At most 10 characters. */
  thousandsSeparator?: string | undefined;
  /** Before the decimals. Defaults to `.`. At most 10 characters. */
  decimalSeparator?: string | undefined;
  /** At most 10 characters. */
  prefix?: string | undefined;
  /** Defaults to `%` on a `percent` axis. At most 10 characters. */
  suffix?: string | undefined;
}

export const STACK_BASELINES = ['zero', 'silhouette', 'wiggle'] as const;

/** What the areas on a value axis stand on: 0, a centre line at 0, or d3's wiggle (a stream graph). */
export type StackBaseline = (typeof STACK_BASELINES)[number];

export const CURVES = ['linear', 'monotone', 'step', 'step-before', 'step-after', 'bump'] as const;

/**
 * How a line or area joins its points. `monotone` is smooth and never overshoots the data; the steps
 * change value halfway between points (`step`), at the point (`step-before`) or at the next point
 * (`step-after`); `bump` leaves and reaches each point level along the band axis, turning halfway
 * between them, as d3-shape's `curveBumpX` does (`curveBumpY` where the bands run down the chart).
 */
export type Curve = (typeof CURVES)[number];

/** What a Voronoi series draws of its points' diagram. */
export const VORONOI_DISPLAYS = ['cells', 'mesh', 'delaunay', 'hull'] as const;
export type VoronoiDisplay = (typeof VORONOI_DISPLAYS)[number];

export const SYMBOL_NAMES = ['circle', 'square', 'diamond', 'triangle', 'cross', 'star', 'wye', 'tick'] as const;

/** A point's shape, fitted inside its diameter. */
export type SymbolName = (typeof SYMBOL_NAMES)[number];

/** A geometric symbol or the name of a trusted image supplied to the renderer. */
export type Marker = SymbolName | { image: string };

export interface SeriesBase {
  /**
   * Unique in the chart, at most 100 characters. Names the series in the legend and in tooltips.
   */
  name: string;
  /**
   * Overrides the colour picked from the palette: a hex code, a name, `rgb()`, `rgba()`, `hsl()`
   * or `hsla()`, at most 100 characters. A `stroke` or `fill` in the chart's `style` or the
   * series' own replaces it in turn, though a word cloud's words take a `stroke` only under a `fill`
   * of `none`.
   */
  color?: string | undefined;
  /** Core style options for the series' shapes, over the chart's `style`, `color` and `dash`. */
  style?: SketchStyle | undefined;
}

/** A series on a cartesian chart's value axis. */
interface ValueSeries extends SeriesBase {
  /**
   * `y` is the main value axis: the y axis, or the x axis when `y` is the band axis. `y2` is the
   * axis on the right. Defaults to `y`.
   */
  axis?: 'y' | 'y2' | undefined;
}

export interface BarSeries extends ValueSeries {
  type: 'bar';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  /** One value per category; `null` draws no bar. */
  data: readonly (number | null)[];
  /** Bars of series with the same stack name stack; other series stand side by side. */
  stack?: string | undefined;
  /**
   * How each bar is drawn. `pictorial` repeats `symbol` from the bar's base, each one as wide as the
   * bar, and cuts the last one at the value. Defaults to `rectangle`.
   */
  shape?: 'rectangle' | 'rounded' | 'pyramid' | 'pictorial' | undefined;
  /** What a pictorial bar repeats: a symbol, or a named image. Needed by `shape: 'pictorial'`, and only by it. */
  symbol?: Marker | undefined;
}

export interface LineSeries extends ValueSeries {
  type: 'line';
  symbol?: Marker | undefined;
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  /** One value per category; `null` leaves a gap. */
  data: readonly (number | null)[];
  curve?: Curve | undefined;
  /**
   * Dash and gap lengths, for a dashed line and its legend swatch: `style.strokeLineDash` for short.
   * A `strokeLineDash` in the chart's `style` or the series' own replaces it. As core's
   * `strokeLineDash`: 1 to 16 lengths, adding up to at least 1.
   */
  dash?: readonly number[] | undefined;
}

export interface AreaSeries extends ValueSeries {
  type: 'area';
  /**
   * One value per category; `null` leaves a gap. Stacked values, and values on a `baseline` other than
   * `zero`, must not be negative.
   */
  data: readonly (number | null)[];
  stack?: string | undefined;
  /** Areas of one stack must share it. */
  curve?: Curve | undefined;
}

export const BUMP_DISPLAYS = ['line', 'area'] as const;

/** The curves a bump series may take: `bump`, its default, or `linear`. */
export const BUMP_CURVES = ['bump', 'linear'] as const;

/** How a bump series draws its ranks: as a line, or as a band as thick as its value. */
export type BumpDisplay = (typeof BUMP_DISPLAYS)[number];

/**
 * A bump chart: in each category of a band x axis, every bump series with a value is ranked, the
 * largest first and equal values in series order, and drawn at its rank on a `rank` y axis. `display:
 * 'area'` draws a band centred on each rank in place of a line: 0.8 of a rank thick at the largest
 * value of the chart's bump series, a line's included, and in proportion below it; a negative value is
 * an error. A series cannot stack or use `y2`.
 */
export interface BumpSeries extends SeriesBase {
  type: 'bump';
  /** One value per category; `null` leaves the category without a rank and a gap in the line. */
  data: readonly (number | null)[];
  /** Defaults to `line`. */
  display?: BumpDisplay | undefined;
  /** `bump` (the default) or `linear`. */
  curve?: (typeof BUMP_CURVES)[number] | undefined;
  symbol?: Marker | undefined;
  /** As a line series' `dash`; only with `display: 'line'`, as bands take none. */
  dash?: readonly number[] | undefined;
}

export interface RangeAreaSeries extends ValueSeries {
  type: 'rangeArea';
  /** One `[low, high]` pair per category, high not below low; `null` leaves a gap. */
  data: readonly (readonly [low: number, high: number] | null)[];
  curve?: Curve | undefined;
}

/** An interval per category: floating bars, stems, error bars or endpoint dots. */
export interface IntervalSeries extends ValueSeries {
  type: 'interval';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  /** Endpoints retain their order, including descending intervals; null omits the mark. */
  data: readonly (readonly [from: ChartValue, to: ChartValue] | null)[];
  display?: 'bar' | 'line' | 'error' | 'point' | undefined;
  shape?: 'rectangle' | 'rounded' | 'pyramid' | undefined;
  /** Fraction of the category slot, from 0.05 to 1. Defaults to 0.8. */
  slotWidth?: number | undefined;
  /** Overlay the category centre instead of reserving a grouped slot. Defaults to false. */
  overlay?: boolean | undefined;
  fromSymbol?: Marker | undefined;
  toSymbol?: Marker | undefined;
}

/** A timeline's one axis. */
export interface TimelineAxes {
  time?: TimelineAxis | undefined;
}

/**
 * The axis of a timeline: time by default, or linear, laid along its `path`. Ticks are about one
 * per 50 units of the track, labelled on its left, as a time or linear axis labels them.
 */
export type TimelineAxis =
  | (Omit<TimeAxis, 'title' | 'grid' | 'labelAngle'> & { path?: TimelinePath | undefined })
  | (Omit<ContinuousAxisBase, 'title' | 'grid' | 'labelAngle'> & { path?: TimelinePath | undefined });

/**
 * The track a timeline is laid along, earliest first: a straight `line` across the chart (the
 * default); a `serpentine` of `rows` (1 to 20, default 3) left to right and back, joined by half
 * turns; a `spiral` of `turns` (1 to 20, default 3) out from `innerRadius` (0 to 0.9 of the radius,
 * default 0.2), clockwise from the top; or a `polyline` through 2 to 100 `points`, each `[x, y]`
 * from 0 to 1 across and down the area inside the track's labels, joined by straight segments.
 */
export type TimelinePath =
  | { type: 'line' }
  | { type: 'serpentine'; rows?: number | undefined }
  | { type: 'spiral'; turns?: number | undefined; innerRadius?: number | undefined }
  | { type: 'polyline'; points: readonly (readonly [x: number, y: number])[] };

/** A moment of a timeline, or a period from `from` to `to`, as an x-range item is. */
export interface TimelineEvent {
  from: ChartValue;
  /** After `from`: the event is then a period, drawn as a thick stretch of the track. */
  to?: ChartValue | undefined;
  /** At most 100 characters, in the event's tooltip and, with `dataLabels`, beside it. */
  label?: string | undefined;
}

/** Events and periods along a track: a serpentine, spiral or polyline timeline, or a straight one. */
export interface TimelineSeries extends SeriesBase {
  type: 'timeline';
  data: readonly TimelineEvent[];
  /** Writes each event's label beside it, on the right of the track. */
  dataLabels?: boolean | undefined;
}

/** A row's stretch of the value axis, often of time: a task of a Gantt chart, or a milestone. */
export interface XRangeItem {
  /** The category of the band axis the item is in. */
  row: string;
  from: ChartValue;
  /** Where the item ends, after `from`. Without it the item is a milestone: a diamond at `from`. */
  to?: ChartValue | undefined;
  /** At most 100 characters, in the item's tooltip and, with `dataLabels`, on it. */
  label?: string | undefined;
  /** 0 to 1: how much of the item is done, drawn solid along its start. */
  progress?: number | undefined;
}

/**
 * Stretches of a band axis' rows along the value axis: a Gantt chart, an x-range chart or a timeline
 * of periods, with any number of items in a row. Each series takes a slot of its own in every row
 * unless `overlay`. Arrows between items are `arrow` annotations from `[from, row]` to `[to, row]`.
 */
export interface XRangeSeries extends SeriesBase {
  type: 'xRange';
  data: readonly XRangeItem[];
  /** Writes each item's label on it, or past its end where it does not fit. */
  dataLabels?: boolean | undefined;
  shape?: 'rectangle' | 'rounded' | undefined;
  /** Fraction of the row's slot, from 0.05 to 1. Defaults to 0.6. */
  slotWidth?: number | undefined;
  /** Overlay the row's centre instead of reserving a grouped slot. Defaults to false. */
  overlay?: boolean | undefined;
}

/** Points joined in their supplied order, including loops and descending x, each read by its axis. */
export interface XYLineSeries extends SeriesBase {
  type: 'xyLine';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  data: readonly (readonly [x: ChartValue, y: ChartValue] | null)[];
  /** Draw a symbol at every supplied point; omitted by default. */
  symbol?: Marker | undefined;
  dash?: readonly number[] | undefined;
  /** Per-edge overrides, one per pair of adjacent slots; null keeps the series style. */
  segments?: readonly ({ color?: string | undefined; strokeWidth?: number | undefined; dash?: readonly number[] | undefined } | null)[] | undefined;
  /** Width at each point in user units, 0 to 100. Draws a tapered path with round joins/caps. */
  widths?: readonly number[] | undefined;
  /** A continuous paint across the plot, from left to right or bottom to top. */
  gradient?: LinearGradient | undefined;
}

export interface LinearGradient {
  axis: 'x' | 'y';
  /** 2 to 32 stops in strictly increasing order, from 0 to 1; colours are 3, 4, 6 or 8-digit hex codes. */
  stops: readonly { offset: number; color: string }[];
}

/** Supplied confidence intervals, joined by straight edges, each read by its axis. */
export interface XYAreaSeries extends SeriesBase {
  type: 'xyArea';
  /** X must increase strictly within each run; null starts a new run. */
  data: readonly (readonly [x: ChartValue, low: ChartValue, high: ChartValue] | null)[];
  /** Allow crossing boundaries and colour by whether the second boundary is above the first. */
  difference?: { positive: string; negative: string } | undefined;
}

export interface ScatterSeries extends SeriesBase {
  type: 'scatter';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  symbol?: Marker | undefined;
  /** How far across each point's symbol or image is, 2 to 60 units. Defaults to 6. */
  symbolSize?: number | undefined;
  /** Needs both axes continuous: linear, log, square-root or time. */
  data: readonly (readonly [x: ChartValue, y: ChartValue])[];
}

export interface BubbleSeries extends SeriesBase {
  type: 'bubble';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  symbol?: Marker | undefined;
  /** The size sets each bubble's area and must not be negative. Needs both axes continuous: linear, log, square-root or time. */
  data: readonly (readonly [x: ChartValue, y: ChartValue, size: number])[];
}

/** Points drawn with their Voronoi diagram, their Delaunay triangulation or their convex hull. */
export interface VoronoiSeries extends SeriesBase {
  type: 'voronoi';
  /**
   * `cells` (the default) fills each point's cell, the part of the plot nearer to it than to any
   * other point; `mesh` draws the edges between the cells; `delaunay` draws the triangles that join
   * each point to its neighbours; `hull` draws the smallest convex polygon around the points. Each
   * draws the points too. The diagram is worked out where the points are drawn, so it follows the
   * axes as they place them, on a log or time axis too.
   */
  display?: VoronoiDisplay | undefined;
  symbol?: Marker | undefined;
  /** 0 to 1,000 points, no two drawn at the same spot. Needs both axes continuous: linear, log, square-root or time. */
  data: readonly (readonly [x: ChartValue, y: ChartValue])[];
}

export interface PieSlice {
  /** Unique in the pie. A name repeated in another ring of the chart shares its colour and legend entry. */
  name: string;
  /** Not negative; at least one slice is above 0. */
  value: number;
  /**
   * As a series' `color`; a `fill` in the pie's or the chart's `style` replaces it. A slice of the
   * same name in another ring must not give a different one.
   */
  color?: string | undefined;
  /**
   * Pulls the slice out from the centre by this share of the outermost ring's radius: from 0 to 0.5.
   * A slice that is the whole of its pie stays put. Defaults to 0.
   */
  offset?: number | undefined;
  /**
   * Draws the slice out to a radius in proportion to this value, the largest to the full radius: a
   * variable-radius pie. Not negative. Every slice of the pie has one, or none does, and at least one
   * slice with a value above 0 has a radius above 0.
   */
  radius?: number | undefined;
}

/**
 * A pie or donut. Up to 10 pie series in one chart make nested rings, the first outermost; they must
 * share `startAngle` and `endAngle`.
 */
export interface PieSeries extends SeriesBase {
  type: 'pie';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  /** 1 to 1,000 slices. */
  data: readonly PieSlice[];
  /**
   * Where the ring starts and ends, as shares of the outermost ring's radius, which fills the chart:
   * `innerRadius` 0 for a pie and 0.5 for a donut, from 0 to 0.95; `outerRadius` from 0.05 to 1,
   * greater than `innerRadius`. One pie defaults to 0 and 1; nested rings split the radius equally,
   * outermost first.
   */
  innerRadius?: number | undefined;
  outerRadius?: number | undefined;
  /**
   * Degrees clockwise from the top. Defaults to 0 and 360; -90 and 90 make a half donut. `endAngle`
   * must be greater than `startAngle` and at most 360 past it.
   */
  startAngle?: number | undefined;
  endAngle?: number | undefined;
  /**
   * Degrees of space between slices, from 0 to 10. A slice narrower than the space is not drawn but
   * keeps its legend entry. Defaults to 0.
   */
  padAngle?: number | undefined;
  /** Rounds each slice's corners to this radius, in user units, from 0 to 1,000. Defaults to 0. */
  cornerRadius?: number | undefined;
  /**
   * Breaks one slice out into a second pie, half as wide, beside this one: a pie of pie. The pie turns
   * so that the slice faces its parts, so it takes no `startAngle` or `endAngle`, and it must be the
   * chart's only ring.
   */
  breakout?: PieBreakout | undefined;
}

/** A slice of a pie and the parts it breaks out into. */
export interface PieBreakout {
  /** The name of the slice to break out. */
  slice: string;
  /**
   * Its parts: 1 to 1,000, adding up to the slice's value, each named apart from the pie's slices
   * and a legend entry of its own.
   */
  data: readonly { name: string; value: number; color?: string | undefined }[];
}

export interface RadarSeries extends SeriesBase {
  type: 'radar';
  /**
   * One value per spoke, none negative; or one `[low, high]` pair per spoke, high not below low, for
   * a range radar that fills the band between them.
   */
  data: readonly number[] | readonly (readonly [low: number, high: number])[];
}

/**
 * A Nightingale rose: a bar chart wrapped around a band angle axis, one wedge per category, with
 * the value on the radius. Stacked roses make a wind rose.
 */
export interface RoseSeries extends SeriesBase {
  type: 'rose';
  /** One value per category, none negative; `null` draws no wedge. */
  data: readonly (number | null)[];
  /** As a bar's: wedges of series with the same stack name stack outwards. */
  stack?: string | undefined;
}

/** A bar chart wrapped around: one ring per category of a band radius axis, the value on the angle. */
export interface RadialBarSeries extends SeriesBase {
  type: 'radialBar';
  /** One value per category; `null` draws no bar. */
  data: readonly (number | null)[];
  /** As a bar's: bars of series with the same stack name stack clockwise. */
  stack?: string | undefined;
}

/**
 * A line through one point per category of a band angle axis, the value on the radius, joined
 * straight. On a whole turn with no gap it closes, as a radar does; with gaps, the run that ends the
 * data joins the run that starts it.
 */
export interface PolarLineSeries extends SeriesBase {
  type: 'polarLine';
  /** One value per category, none negative unless the radius axis sets `min`; `null` leaves a gap. */
  data: readonly (number | null)[];
  /** As a line's. */
  dash?: readonly number[] | undefined;
}

/** A polar line filled to the centre, or to the area below it in its stack. */
export interface PolarAreaSeries extends SeriesBase {
  type: 'polarArea';
  /** As a polar line's; stacked values must not be negative. */
  data: readonly (number | null)[];
  stack?: string | undefined;
}

/** Points by angle and radius. Needs both axes to be linear. */
export interface PolarScatterSeries extends SeriesBase {
  type: 'polarScatter';
  /** Show fitted values at marks. Labels can overlap in dense charts. */
  dataLabels?: boolean | undefined;
  symbol?: Marker | undefined;
  /** How far across each point's symbol or image is, 2 to 60 units. Defaults to 6. */
  symbolSize?: number | undefined;
  data: readonly (readonly [angle: number, radius: number])[];
}

/**
 * One value on a gauge's dial. Several gauge series share the dial: as needles of different lengths,
 * such as the hands of a clock, or as bars in rings from the rim inwards.
 */
export interface GaugeSeries extends SeriesBase {
  type: 'gauge';
  value: number;
  /** A needle from the centre, or a bar along the dial from its start. Defaults to `needle`. */
  display?: 'needle' | 'bar' | undefined;
  /** A needle's length, as a share of the radius: from 0.1 to 1. Defaults to 0.8. */
  needleLength?: number | undefined;
}

/**
 * A place of a heatmap cell on one axis: a category on a band axis, or a `[from, to]` stretch on a
 * linear or time axis, `to` after `from`.
 */
export type CellPlace = string | readonly [from: ChartValue, to: ChartValue];

/**
 * Cells coloured by their value through the chart's colour axis: a heatmap, matrix or punch card on
 * band axes, warming stripes or a heat lane along a time axis, or a hexagon heatmap or tile map.
 * `display` picks the shape: a `rect` filling its place (the default), a `circle` whose area grows
 * with the value's size, or a `hex` on two linear axes.
 */
export type HeatmapSeries = HeatmapBase & (
  | {
      display?: 'rect' | 'circle' | undefined;
      /**
       * One `[x, y, value]` per cell, at most one per place; a `null` value draws the cell's outline as
       * having no value.
       */
      data: readonly (readonly [x: CellPlace, y: CellPlace, value: number | null])[];
    }
  | {
      display: 'hex';
      /**
       * One `[column, row, value]` per hexagon, whole numbers from -100,000 to 100,000: flat-topped
       * hexagons one unit across, columns 0.75 apart, each column half a row above the one before it.
       * They are regular where one y unit is drawn √3/2 as long as one x unit.
       */
      data: readonly (readonly [column: number, row: number, value: number | null])[];
    }
);

interface HeatmapBase extends SeriesBase {
  type: 'heatmap';
  /**
   * The values are correlation coefficients, from -1 to 1, beyond which they are an error: the colour
   * axis is `diverging` and fixed at -1 and 1 unless set. A correlation heatmap cannot share the
   * colour axis with one that is not. Defaults to false.
   */
  correlation?: boolean | undefined;
  /** Writes each value on its cell. */
  dataLabels?: boolean | undefined;
}

/**
 * Cells around a polar chart, one per angle and radius category: annular sectors, or with
 * `display: 'polygon'` rings through the spokes, for a radar heatmap. Needs band angle and radius axes.
 */
export interface PolarHeatmapSeries extends SeriesBase {
  type: 'polarHeatmap';
  /** One `[angle, radius, value]` per cell, each a category of its axis, at most one per place. */
  data: readonly (readonly [angle: string, radius: string, value: number | null])[];
  /** Defaults to `sector`. A polygon needs at least 3 angle categories. */
  display?: 'sector' | 'polygon' | undefined;
}

/**
 * A calendar heatmap: one cell per day from `from` to `to`, in weeks, coloured by its value. Years
 * are stacked, each with its months outlined. A chart has one calendar series, and no axes.
 */
export interface CalendarSeries extends SeriesBase {
  type: 'calendar';
  /** One `[date, value]` per day, a date without a time of day, at most one per day, inside the range. */
  data: readonly (readonly [date: ChartValue, value: number | null])[];
  /**
   * The first day drawn, a date without a time of day. Defaults to the first of January of the
   * earliest date's year. The range holds at most 100,000 days.
   */
  from?: ChartValue | undefined;
  /** The last day drawn, on or after `from`. Defaults to the last of December of the latest date's year. */
  to?: ChartValue | undefined;
  /** The day each week starts on. Defaults to `monday`. */
  weekStart?: 'monday' | 'sunday' | undefined;
  /** Weeks left to right, or top to bottom. Defaults to `horizontal`. */
  orientation?: Orientation | undefined;
  /**
   * `months`: the 12 names of the months, January first; `weekdays`: the 7 names of the days, Monday
   * first. Each at most 20 characters. English by default.
   */
  format?: { months?: readonly string[] | undefined; weekdays?: readonly string[] | undefined } | undefined;
}

/**
 * A horizon chart: a row of a band y axis whose values along a linear or time x axis are folded into
 * layers (`layers`), each darker than the one below it, so a tall range fits a short row. Negative values
 * are mirrored up from the baseline (`mirror`, the default) or hang down from the top (`offset`), in
 * the colours below the midpoint. The colour axis is a quantize scale with twice `layers` classes,
 * symmetric about 0.
 */
export interface HorizonSeries extends SeriesBase {
  type: 'horizon';
  /** The category of the band y axis the row is drawn in. */
  row: string;
  /** Points `[x, value]`, x increasing; `null` leaves a gap. */
  data: readonly (readonly [x: ChartValue, value: number] | null)[];
  /** How many layers the values each side of 0 are folded into: 2 to 6. Defaults to 3. */
  layers?: number | undefined;
  /** Negative values mirrored up from the baseline, or hanging from the top. Defaults to `mirror`. */
  mode?: 'mirror' | 'offset' | undefined;
}

export type Series =
  | BarSeries
  | HeatmapSeries
  | PolarHeatmapSeries
  | CalendarSeries
  | HorizonSeries
  | DistributionSeries
  | RelationshipSeries
  | MarketSeries
  | HistogramSeries
  | LineSeries
  | AreaSeries
  | BumpSeries
  | RangeAreaSeries
  | IntervalSeries
  | XRangeSeries
  | TimelineSeries
  | XYLineSeries
  | XYAreaSeries
  | ScatterSeries
  | BubbleSeries
  | VoronoiSeries
  | ContourSeries
  | RasterSeries
  | VectorSeries
  | PolygonSeries
  | PieSeries
  | RadarSeries
  | RoseSeries
  | RadialBarSeries
  | PolarLineSeries
  | PolarAreaSeries
  | PolarScatterSeries
  | GaugeSeries
  | UnitsSeries
  | FunnelSeries
  | LiquidSeries
  | VennSeries
  | HierarchySeries
  | GraphSeries
  | WordCloudSeries
  | ParallelCoordinatesSeries
  | ParallelSetsSeries;

export type SeriesType = Series['type'];

/** What `layoutChart` and `layoutPanels` return: everything placed, so the renderers only draw. */
export interface ChartLayout {
  width: number;
  height: number;
  /**
   * `toSvgChart` and `appendChart` also give it to the drawing as its accessible name; a canvas has
   * none.
   */
  title?: string;
  /** The family of the font every label was measured with. */
  family: string;
  /** What the renderers draw, in painting order. What a node holds can change in any release. */
  nodes: ChartNode[];
  /** Every label drawn, each once: pass them to `fontFaceCss` to embed only the font files needed. */
  labels: string[];
  /** What the font does not cover, from every label, each once (see `TextExtent.missing`). */
  missing: string[];
}

export type ChartNode =
  | { kind: 'gradient'; sketch: Sketch; from: readonly [number, number]; to: readonly [number, number]; stops: LinearGradient['stops'] }
  | { kind: 'image'; asset: string; x: number; y: number; width: number; height: number }
  | { kind: 'sketch'; sketch: Sketch }
  | { kind: 'text'; text: TextLayout; fill: string }
  | {
      kind: 'mark';
      /** The mark's tooltip, in SVG and the DOM. */
      title: string;
      nodes: ChartNode[];
    }
  | {
      kind: 'clip';
      /** The rectangle its nodes show through; anything outside it is cut away. */
      box: { x: number; y: number; width: number; height: number };
      nodes: ChartNode[];
    }
  | {
      kind: 'group';
      /** How far its nodes are moved right and down from where they were laid out: a panel to its place in a figure. */
      x: number;
      y: number;
      nodes: ChartNode[];
    };
