import { drawDistribution, drawGlyphs, glyphsReach, type ComputedSeries } from './statistics/glyph-marks.js';
import { drawBars, drawHistogram, drawIntervals, drawXRange, MILESTONE } from './cartesian-bars.js';
import { drawArea, drawLine, drawXYLine, drawXYArea } from './cartesian-paths.js';
import { extent, placeInBands, spansOf, type AxisOf, type BandPlace, type SeriesFacts } from './cartesian-placement.js';
import { bubbleDiameter, drawBubbles, drawScatter, largestBubble } from './cartesian-points.js';
import { drawContour, drawRaster } from './field-marks.js';
import { fieldPlaces } from './field-series.js';
import { drawPolygons } from './polygon-marks.js';
import { drawVectors, vectorsReach } from './vector-marks.js';
import { drawVoronoi } from './voronoi-marks.js';
import { drawHeatmap, drawHorizon } from './cells.js';
import type { ColorScale } from './color-scale.js';
import { annotationValues, drawAnnotations } from './annotations.js';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import {
  drawGrid,
  drawGuide,
  placeAxis,
  placeLinear,
  type AxisKey,
  type Guide,
  type PlacedAxis,
  type PlacedBandAxis,
  type PlacedLinearAxis,
} from './cartesian-axes.js';
import { fitPlot, NOTHING_ASKED, type FittableChart, type FittedPlot } from './cartesian-fit.js';
import type { CheckedLinearAxis } from './check-axis.js';
import { areaPath, linePath, straightPoints } from './curves.js';
import type { Drawing } from './drawing.js';
import { evenly, type Reach, type Rect } from './frame.js';
import { LabelRoom } from './label-room.js';
import { POINT_SIZE, pointsReach } from './marks.js';
import { LINE_WIDTH, type Paint } from './palette.js';
import { fail, MAX_VALUE, show } from './read.js';
import type { Span } from './stack.js';
import { histogramAxes } from './statistics/histogram.js';
import { unhandled } from './statistics/types.js';
import type { BandScale, PlacedScale } from './scale.js';
import type { ChartNode, ChartValue, Curve, Marker } from './types.js';
import { valueAxisOf, type AxesOf, type CheckedCartesianChart, type SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;
type MarkType = CartesianSeries['type'];

/** How a series is drawn, by the axes its type is drawn on. */
interface Drawers<S extends CartesianSeries> {
  band: (context: BandContext, placed: PlacedOnBands<S>, paint: Paint) => void;
  rows: Drawers<S>['band'];
  continuous: (context: XYContext, placed: PlacedOnXY<S>, paint: Paint) => void;
  linear: Drawers<S>['continuous'];
  any: (context: MarkContext, placed: Placed<S>, paint: Paint) => void;
}

/**
 * What a series type, drawn on axes `A`, is on a cartesian chart. A new type fails to compile until it
 * has an entry.
 */
interface Mark<S extends CartesianSeries, A extends keyof Drawers<S> = AxesOf<S['type']>> extends SeriesFacts<S> {
  /** How the legend shows it. */
  legend: (entry: S) => LegendShape;
  /**
   * How far its marks may reach past the point of their value to each side, on a plot whose shorter side
   * is `plotSize` or less: the plot keeps that much room inside its edges. Text is measured with
   * `drawing`.
   */
  reach: (plotSize: number, entry: S, chartStyle: SketchStyle, drawing: Drawing) => Reach;
  draw: Drawers<S>[A];
}

const none = (): Reach => evenly(0);

/** How a legend entry shows its series: a line or a hatched box, with a symbol where it has one. */
export interface LegendShape {
  line: boolean;
  symbol: Marker | undefined;
}

/** The symbol a legend draws for a series' marker: none for a circle, the plain point. */
export function legendSymbol(symbol: Marker | undefined): Marker | undefined {
  return symbol === 'circle' ? undefined : symbol;
}

const BOX: LegendShape = { line: false, symbol: undefined };

const boxed = (): LegendShape => BOX;

const marked = (line: boolean) => (entry: { symbol?: Marker | undefined }): LegendShape =>
  ({ line, symbol: legendSymbol(entry.symbol) });

const present = <P>(points: readonly (P | null)[]): P[] => points.filter((point) => point !== null);

const glyphPoints = ({ marks }: ComputedSeries) => marks.flatMap((mark) => mark.points);

const computed: Mark<ComputedSeries> = {
  zero: false, slot: false,
  // A series of lines shows a line, and one of dots its marker; anything else a box.
  legend: ({ marks }) =>
    marks.every((mark) => mark.kind === 'line') ? { line: true, symbol: undefined }
    : marks.every((mark) => mark.kind === 'dot') ? { line: false, symbol: marks[0]?.symbol }
    : BOX,
  points: glyphPoints,
  reach: (_size, entry, _style, drawing) => evenly(glyphsReach(entry, drawing)),
  draw: drawGlyphs,
};
const distribution: Mark<Extract<ComputedSeries, { type: 'distribution' }>> = {
  ...computed,
  // The axes also keep the room a swarm spreads into.
  points: (entry) => [...glyphPoints(entry), ...(entry.swarm?.room ?? [])],
  draw: drawDistribution,
};

const MARKS: { [K in MarkType]: Mark<Extract<CartesianSeries, { type: K }>> } = {
  bar: { zero: true, slot: true, legend: (entry) => (entry.shape === 'pictorial' ? { line: false, symbol: entry.symbol } : BOX), reach: none, draw: drawBars },
  line: { zero: false, slot: false, legend: marked(true), reach: (_size, entry) => evenly(entry.symbol ? POINT_SIZE / 2 : 0), draw: drawLine },
  area: { zero: true, slot: false, legend: boxed, reach: none, draw: drawArea },
  bump: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'area' ? BOX : marked(true)(entry)),
    reach: (_size, entry) => evenly(entry.symbol ? POINT_SIZE / 2 : 0),
    // A line through its ranks, or bands about them: a line's and a range area's drawing, at the ranks.
    draw: (context, placed, paint) => (placed.entry.display === 'area' ? drawArea : drawLine)(context, placed, paint),
  },
  rangeArea: { zero: false, slot: false, legend: boxed, reach: none, draw: drawArea },
  interval: { zero: false, slot: true, legend: boxed, reach: () => evenly(POINT_SIZE / 2), draw: drawIntervals },
  xRange: { zero: false, slot: true, legend: boxed, reach: () => evenly(MILESTONE / 2), draw: drawXRange },
  distribution, relationship: computed, market: computed,
  histogram: { zero: true, slot: false, legend: boxed, reach: none, draw: drawHistogram },
  xyLine: {
    zero: false, slot: false, legend: marked(true), points: ({ data }) => present(data),
    reach: (_size, entry, style) => evenly(Math.max(POINT_SIZE,
      entry.widths?.reduce((max, width) => Math.max(max, width), 0) ?? 0,
      entry.segments?.reduce((max, segment) => Math.max(max, segment?.width ?? 0), 0) ?? 0,
      entry.style.strokeWidth ?? style.strokeWidth ?? LINE_WIDTH) / 2),
    draw: drawXYLine,
  },
  xyArea: {
    zero: false, slot: false, legend: boxed, reach: none, draw: drawXYArea,
    // Both edges of the area count on y.
    points: ({ data }) => present(data).flatMap(([x, y, base]) => [[x, y], [x, base]] as const),
  },
  scatter: { zero: false, slot: false, legend: marked(false), points: ({ data }) => data, reach: (_size, entry) => pointsReach(entry), draw: drawScatter },
  // Filled cells show a box; edges and hulls a line, with the points' symbol.
  voronoi: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'cells' ? BOX : marked(true)(entry)), points: ({ data }) => data,
    reach: () => evenly(POINT_SIZE / 2), draw: drawVoronoi,
  },
  contour: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'lines' ? { line: true, symbol: undefined } : BOX),
    points: ({ field }) => fieldPlaces(field), reach: none, draw: drawContour,
  },
  raster: { zero: false, slot: false, legend: boxed, points: ({ field }) => fieldPlaces(field), reach: none, draw: drawRaster },
  vector: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'spike' ? BOX : { line: true, symbol: undefined }),
    points: ({ data }) => data.map(({ at }) => at), reach: vectorsReach, draw: drawVectors,
  },
  polygon: { zero: false, slot: false, legend: boxed, points: ({ data }) => data.flatMap(({ rings }) => rings.flat()), reach: none, draw: drawPolygons },
  bubble: {
    zero: false, slot: false, legend: marked(false), points: ({ data }) => data,
    reach: (size) => evenly(bubbleDiameter(size) / 2), draw: drawBubbles,
  },
  heatmap: {
    zero: false, slot: false, legend: boxed, reach: none, draw: drawHeatmap,
    // A stretch of a continuous axis; a category spans none.
    values: ({ data }, key) => key === 'y2' ? [] : data.flatMap((cell) => {
      const place = key === 'x' ? cell.x : cell.y;
      return 'from' in place ? [place.from, place.to] : [];
    }),
  },
  horizon: {
    zero: false, slot: false, legend: boxed, reach: none, draw: drawHorizon,
    values: ({ data }, key) => (key === 'x' ? present(data).map(([x]) => x) : []),
  },
};

// One cast: the entry for `entry.type` takes exactly that series, which TypeScript cannot follow
// through a lookup by a union key.
function markOf<S extends CartesianSeries>(entry: S): Mark<S> {
  return MARKS[entry.type] as unknown as Mark<S>;
}

/** The drawer of a series on a chart with axes `A`, which takes the context and placing they give. */
function drawerOf<A extends keyof Drawers<CartesianSeries>>(entry: CartesianSeries): Drawers<CartesianSeries>[A] {
  // One cast: checkCartesianChart lets a series only on axes its type is drawn on (`fitsAxes`).
  return markOf(entry).draw as Drawers<CartesianSeries>[A];
}

/** How the legend shows a series of a cartesian chart. */
export function legendOf(entry: CartesianSeries): LegendShape {
  return markOf(entry).legend(entry);
}

/** A chart with its series placed: which axis each one's values are on, and where each value starts and ends there. */
export interface PlacedChart extends FittableChart {
  axisOf: AxisOf;
  spans: ReadonlyMap<CartesianSeries, Span[]>;
}

/** Lays out axes, gridlines and series of a chart with x and y axes into `rect`. */
export function layoutCartesian(drawing: Drawing, chart: CheckedCartesianChart, rect: Rect, paints: Paint[]): void {
  const placed = placeChart(drawing, chart);
  drawPlot(placed, fitPlot(placed, rect, NOTHING_ASKED), paints);
}

/** Works out once what both the fit and the drawing of a chart need. Fails for a stream that passes the most an axis shows. */
export function placeChart(drawing: Drawing, chart: CheckedCartesianChart): PlacedChart {
  const { roles, series } = chart;
  const axisOf: AxisOf = (entry) => {
    switch (roles.kind) {
      case 'band':
        return valueAxisOf(entry, roles);
      case 'continuous':
        return entry.type === 'histogram' ? roles[histogramAxes(entry).heights] : roles.y;
      case 'cells':
        return undefined;
      default:
        return unhandled(roles);
    }
  };
  const spans = spansOf(series, axisOf);
  const valuesOn = (key: AxisKey): [number, number] | undefined => {
    const axis = chart[key];
    return axis?.type === 'linear' ? valuesOnAxis(key, axis, chart, axisOf, spans) : undefined;
  };
  return {
    drawing, chart, axisOf, spans,
    extents: { x: valuesOn('x'), y: valuesOn('y'), y2: valuesOn('y2') },
    // Points, bubbles, vectors and the marks of statistical series reach past the point of their value: each
    // end of x and y keeps the room its side needs.
    reaches: (rect) => {
      const size = Math.min(rect.right - rect.left, rect.bottom - rect.top);
      return series.map((entry) => markOf(entry).reach(size, entry, chart.style, drawing));
    },
  };
}

/** The least and the largest value a continuous axis has to show, of its series and its annotations: none where nothing is on it. */
function valuesOnAxis(
  key: AxisKey, axis: CheckedLinearAxis, { series, annotations }: CheckedCartesianChart, axisOf: AxisOf, spans: ReadonlyMap<CartesianSeries, Span[]>,
): [number, number] | undefined {
  const data = extent(key, axis, series, spans, axisOf, markOf);
  // A stream's baseline moves with its data, so its edges can pass the most an axis shows, though
  // every value is within it.
  if (axis.baseline !== 'zero' && data && (data[0] < -MAX_VALUE || data[1] > MAX_VALUE)) {
    const reach = data[0] < -MAX_VALUE ? data[0] : data[1];
    fail(`${axis.path}.baseline`, `is ${show(axis.baseline)}, but its streams reach ${reach}, past ±1e15`);
  }
  const values = annotations.flatMap(annotationValues).filter((item) => item.axis === key && typeof item.value === 'number').map((item) => item.value as number);
  if (values.length === 0) return data;
  return [Math.min(data?.[0] ?? Infinity, ...values), Math.max(data?.[1] ?? -Infinity, ...values)];
}

/** Draws a chart on its fitted plot: gridlines, series, annotations and axes. */
export function drawPlot({ drawing, chart, axisOf, spans }: PlacedChart, fitted: FittedPlot, paints: Paint[]): void {
  const { series } = chart;
  const line = drawing.lineHeight();
  const { rect, plot, data, guides: [below, left, right] } = fitted;
  const x = placeAxis(fitted.x, [plot.left, plot.right], [data.left, data.right]);
  const y = placeAxis(fitted.y, [plot.top, plot.bottom], [data.bottom, data.top]);
  const y2 = fitted.y2 && placeLinear(fitted.y2, [data.bottom, data.top]);
  const axes: (readonly [Guide, PlacedAxis])[] = [[below, x], [left, y]];
  if (right && y2) axes.push([right, y2]);

  // An annotation is read against its axis, so a chart that has one on y2 has that axis.
  const annotationAt = (key: AxisKey, value: ChartValue): number => positionOn({ x, y, y2 }[key]!, value);
  drawAnnotations(drawing, chart.annotations, 'back', plot, annotationAt);
  for (const [guide, axis] of axes) {
    drawGrid(drawing, plot, guide, axis);
  }
  const base: MarkContext = { drawing, plot, x, y, color: chart.color };
  const drawOnBands = ({ axis: { categories }, bands }: PlacedBandAxis, values: PlacedLinearAxis, horizontal: boolean): void => {
    const { slotCount, placeOf } = placeInBands(series, axisOf, markOf);
    const context: BandContext = { ...base, frame: makeFrame(bands, horizontal), categories, slotCount };
    series.forEach((entry, i) => {
      const { axis, scale } = y2 && axisOf(entry) === y2.axis ? y2 : values;
      const placed = { entry, axis, scale, spans: spans.get(entry) ?? [], ...placeOf(entry) };
      drawerOf<'band'>(entry)(context, placed, paints[i]!);
    });
  };
  if (x.type === 'band' && y.type === 'linear') {
    drawOnBands(x, y, false);
  } else if (x.type === 'linear' && y.type === 'band') {
    drawOnBands(y, x, true);
  } else if (x.type === 'linear' && y.type === 'linear') {
    const context: XYContext = { ...base, x, y, largestBubble: largestBubble(series), levelRoom: new LabelRoom(line), levelLabels: [] };
    // One at a time: a chart can hold back more of them than a call takes as arguments where little of the stack is left.
    const writeLevels = (): void => context.levelLabels.splice(0).forEach((node) => drawing.push(node));
    const lastContour = series.map((entry) => entry.type).lastIndexOf('contour');
    series.forEach((entry, i) => {
      // What fills the plot hides the lines before it, and their levels with them.
      if (entry.type === 'raster' || (entry.type === 'contour' && entry.display === 'filled')) writeLevels();
      drawerOf<'continuous'>(entry)(context, { entry, spans: spans.get(entry) ?? [] }, paints[i]!);
      if (i === lastContour) writeLevels();
    });
  } else {
    series.forEach((entry, i) => drawerOf<'any'>(entry)(base, { entry }, paints[i]!));
  }
  drawAnnotations(drawing, chart.annotations, 'front', plot, annotationAt);
  for (const [guide, axis] of axes) {
    drawGuide(drawing, plot, rect, guide, axis, line);
  }
}

/** Where a value lies along its axis: the middle of a category's band, or a number on its scale. */
function positionOn(placed: PlacedAxis, value: ChartValue): number {
  if (placed.type === 'band') {
    const index = placed.axis.categories.findIndex((category) => category === value);
    return placed.bands.start(index) + placed.bands.width(index) / 2;
  }
  // Read by the axis it is on, so a number, times included.
  return placed.scale.at(value as number);
}

/** A series to draw. Everything about where it is drawn is resolved once, before it is drawn. */
export interface Placed<S extends CartesianSeries = CartesianSeries> {
  entry: S;
}

/** A series on two continuous axes. */
export interface PlacedOnXY<S extends CartesianSeries = CartesianSeries> extends Placed<S> {
  /** Where each bar of a histogram starts and ends on the axis of its heights; empty for every other series. */
  spans: Span[];
}

/** A series along a band axis. */
export interface PlacedOnBands<S extends CartesianSeries = CartesianSeries> extends Placed<S>, BandPlace {
  /** The axis of its values, and its placed scale. */
  axis: CheckedLinearAxis;
  scale: PlacedScale;
  /**
   * Where each value or range of each category starts and ends, a line's value at both; empty for
   * heatmap, horizon and xRange series.
   */
  spans: Span[];
}

/** What a series of any chart with x and y axes is drawn in. */
export interface MarkContext {
  drawing: Drawing;
  plot: Rect;
  x: PlacedAxis;
  y: PlacedAxis;
  /** The colour axis, for series coloured by value. */
  color: ColorScale | undefined;
}

/** What a series along a band axis is drawn in. */
export interface BandContext extends MarkContext {
  frame: Frame;
  categories: readonly string[];
  /** How many slots each band is split into. */
  slotCount: number;
}

/** What a series on two continuous axes is drawn in. */
export interface XYContext extends MarkContext {
  x: PlacedLinearAxis;
  y: PlacedLinearAxis;
  /** The largest bubble size of the whole chart, so equal sizes draw equal in every series. */
  largestBubble: number;
  /** Where contours' levels are written, in every series, so that none is written over another. */
  levelRoom: LabelRoom;
  /**
   * The levels of the contour series so far, as written, held back to lie over the lines of later ones up to the next
   * fill. They are nodes, not functions that write them: a function made where the lines are traced would keep the whole
   * grid of its series in memory until then.
   */
  levelLabels: ChartNode[];
}

/**
 * The orientation of a chart with a band axis: marks give positions as [along, value] and get [x, y]
 * back.
 */
export interface Frame {
  /** Whether the value axis runs across, with the bands stacked down the plot. */
  horizontal: boolean;
  /** The centre of category `index`'s band, along the band axis. */
  center: (index: number) => number;
  /** Where category `index`'s band starts, and how wide it is. */
  band: (index: number) => { start: number; width: number };
  point: (position: Point) => Point;
  /** A rectangle from `along`, `thickness` wide, between two positions on the value axis. */
  box: (along: number, thickness: number, from: number, to: number) => Shape;
  /** A line through the points: straight segments as a linear path, a bending curve as a path. */
  line: (points: readonly Point[], curve: Curve) => Shape;
  /** The area between two lines over the same positions: a polygon, or a path for a bending curve. */
  area: (high: readonly Point[], low: readonly Point[], curve: Curve) => Shape;
}

function makeFrame(bands: BandScale, horizontal: boolean): Frame {
  return {
    horizontal,
    center: (i) => bands.start(i) + bands.width(i) / 2,
    band: (i) => ({ start: bands.start(i), width: bands.width(i) }),
    point: ([along, value]) => (horizontal ? [value, along] : [along, value]),
    box: (along, thickness, from, to) => {
      const [low, size] = [Math.min(from, to), Math.abs(to - from)];
      return horizontal
        ? { kind: 'rectangle', x: low, y: along, width: size, height: thickness }
        : { kind: 'rectangle', x: along, y: low, width: thickness, height: size };
    },
    // Straight segments cost the stroke engine work in proportion to their points; a path is
    // simplified first, which costs more the more it turns.
    line: (points, curve) => {
      const corners = straightPoints(points, curve, horizontal);
      return corners
        ? { kind: 'linearPath', points: corners }
        : { kind: 'path', d: linePath(points, curve, horizontal) };
    },
    area: (high, low, curve) => {
      const [top, bottom] = [straightPoints(high, curve, horizontal), straightPoints(low, curve, horizontal)];
      return top && bottom
        ? { kind: 'polygon', points: [...top, ...bottom.reverse()] }
        : { kind: 'path', d: areaPath(high, low, curve, horizontal) };
    },
  };
}
