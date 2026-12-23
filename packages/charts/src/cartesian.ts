import { drawDistribution, drawGlyphs, glyphsReach, type ComputedSeries } from './statistics/glyph-marks.js';
import { drawBars, drawHistogram, drawIntervals, drawXRange, MILESTONE } from './cartesian-bars.js';
import { drawArea, drawLine, drawXYLine, drawXYArea } from './cartesian-paths.js';
import { extent, placeInBands, spansOf, type AxisOf, type BandPlace, type SeriesFacts } from './cartesian-placement.js';
import { bubbleDiameter, drawBubbles, drawScatter, largestBubble } from './cartesian-points.js';
import { drawContour, drawRaster, TracedCells } from './field-marks.js';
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
  fitBandEnds,
  guide,
  placeAxis,
  placeLinear,
  reserveFor,
  type AxisKey,
  type Guide,
  type Guides,
  type PlacedAxis,
  type PlacedBandAxis,
  type PlacedLinearAxis,
  type Reserve,
  type ScaledAxis,
  type ScaledLinearAxis,
} from './cartesian-axes.js';
import type { CheckedAxis, CheckedLinearAxis } from './check-axis.js';
import { areaPath, linePath, straightPoints } from './curves.js';
import type { Drawing } from './drawing.js';
import { evenly, fitReaches, furthest, hasRoom, NO_PLOT, type NoRoom, type Reach, type Rect } from './frame.js';
import { LabelRoom } from './label-room.js';
import { POINT_SIZE, pointsReach } from './marks.js';
import { LINE_WIDTH, type Paint } from './palette.js';
import { fail, MAX_VALUE, show } from './read.js';
import type { Span } from './stack.js';
import { histogramAxes } from './statistics/histogram.js';
import { unhandled } from './statistics/types.js';
import { emptyExtent, scaleOf, type BandScale, type PlacedScale, type Scale } from './scale.js';
import type { ChartValue, Curve, Marker } from './types.js';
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

/** The axis each series' values are on, and where each value starts and ends there: worked out once, for the fit and the drawing. */
interface Placing {
  axisOf: AxisOf;
  spans: ReadonlyMap<CartesianSeries, Span[]>;
}

/** A plot that leaves room in `rect` for its axes' labels and its marks, with its axes as they are along it. */
interface FittedPlot {
  rect: Rect;
  plot: Rect;
  /** Where the values of x and y are placed: the plot, less the room kept inside it. */
  data: Rect;
  x: ScaledAxis;
  y: ScaledAxis;
  y2: ScaledLinearAxis | undefined;
  guides: Guides;
}

/** What the other panels of a figure ask of a chart in one, so that their plots and the values they share line up. */
export interface Asked {
  /** The least room between the edges of its box and its plot. */
  least: Readonly<Rect>;
  /** The scale of each axis it shares, over the data of every panel that does. */
  scales: { x: Scale | undefined; y: Scale | undefined };
  /** How far the marks of those panels reach past their values. */
  reach: Readonly<Rect>;
  /** Whether another panel shows the labels of a scale it shares. */
  bare: { x: boolean; y: boolean };
}

const NOTHING_ASKED: Asked = { least: evenly(0), scales: { x: undefined, y: undefined }, reach: evenly(0), bare: { x: false, y: false } };

/** Lays out axes, gridlines and series of a chart with x and y axes into `rect`. */
export function layoutCartesian(drawing: Drawing, chart: CheckedCartesianChart, rect: Rect, paints: Paint[]): void {
  const plot = cartesianPlot(drawing, chart);
  plot.draw(plot.fit(rect, NOTHING_ASKED), paints);
}

/** The plot of a chart with x and y axes, step by step: a figure measures those of all its panels before it draws one. */
export interface CartesianPlot {
  axis: (key: 'x' | 'y') => CheckedAxis;
  /** The least and the largest value that axis `key`, a continuous one, has to show: none where nothing is on it. */
  extent: (key: 'x' | 'y') => [number, number] | undefined;
  /** How far its marks reach past their values in a box of this size. */
  reach: (rect: Rect) => Rect;
  /** The plot it takes in a box, or would take, with its axes: one without room for it is not an error yet. */
  measure: (rect: Rect, asked: Asked) => Pick<FittedPlot, 'plot' | 'guides'>;
  /** The plot it takes in a box, or an error where it has no room. */
  fit: (rect: Rect, asked: Asked) => FittedPlot;
  draw: (fitted: FittedPlot, paints: Paint[]) => void;
}

export function cartesianPlot(drawing: Drawing, chart: CheckedCartesianChart): CartesianPlot {
  const placing = placingOf(chart);
  return {
    axis: (key) => chart[key],
    extent: (key) => {
      const axis = chart[key];
      return axis.type === 'band' ? undefined : valuesOn(key, axis, chart, placing);
    },
    reach: (rect) => furthest(reachesOf(chart, rect, drawing)),
    measure: (rect, asked) => plotFinder(rect, drawing, chart, placing, asked)(furthest([...reachesOf(chart, rect, drawing), asked.reach])),
    fit: (rect, asked) => {
      const find = plotFinder(rect, drawing, chart, placing, asked);
      return fitReaches([...reachesOf(chart, rect, drawing), asked.reach], (reach) => {
        const found = find(reach);
        return found.lacks ?? found;
      }, chart.width, chart.height);
    },
    draw: (fitted, paints) => drawPlot(drawing, chart, placing, fitted, paints),
  };
}

function placingOf({ roles, series }: CheckedCartesianChart): Placing {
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
  return { axisOf, spans: spansOf(series, axisOf) };
}

/** The least and the largest value a continuous axis has to show, of its series and its annotations: none where nothing is on it. */
function valuesOn(key: AxisKey, axis: CheckedLinearAxis, { series, annotations }: CheckedCartesianChart, { axisOf, spans }: Placing): [number, number] | undefined {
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

// Points, bubbles, vectors and the marks of statistical series reach past the point of their value: each
// end of x and y keeps the room its side needs.
function reachesOf(chart: CheckedCartesianChart, rect: Rect, drawing: Drawing): Reach[] {
  const size = Math.min(rect.right - rect.left, rect.bottom - rect.top);
  return chart.series.map((entry) => markOf(entry).reach(size, entry, chart.style, drawing));
}

/** A plot found in a box, and what the box has no room for: a plot without room is only for measuring. */
interface FoundPlot extends FittedPlot {
  lacks: NoRoom | undefined;
}

/**
 * Finds the plot of a chart in `rect` whose marks reach so far past their values: it measures the labels, and
 * draws nothing.
 */
function plotFinder(rect: Rect, drawing: Drawing, chart: CheckedCartesianChart, placing: Placing, asked: Asked): (reach: Readonly<Rect>) => FoundPlot {
  // A linear axis with nothing drawn on it spans its listed ticks, or starts at its fixed end, at 0,
  // or at 1 on a log axis. A plot without room is measured as one of a single unit.
  const scaledLinear = (key: AxisKey, axis: CheckedLinearAxis, length: number): ScaledLinearAxis => {
    const shared = key === 'y2' ? undefined : asked.scales[key];
    return { type: 'linear', axis, scale: shared ?? scaleOf(axis, valuesOn(key, axis, chart, placing) ?? emptyExtent(axis), Math.max(1, length)) };
  };
  const scaled = (key: AxisKey, axis: CheckedAxis, length: number): ScaledAxis =>
    (axis.type === 'band' ? { type: 'band', axis } : scaledLinear(key, axis, length));

  const line = drawing.lineHeight();
  const { least, bare } = asked;
  // The plot is what is left once the axes have their room: below it the x axis' labels and title,
  // above and below its ends the y axes' end labels, and beside it the y axes' labels and titles.
  const plotFor = (reserve: Reserve, reach: Readonly<Rect>): FoundPlot => {
    const room: Record<keyof Rect, EndRoom> = {
      left: endRoom(chart.x, 'min', reach.left),
      right: endRoom(chart.x, 'max', reach.right),
      bottom: endRoom(chart.y, 'min', reach.bottom),
      top: endRoom(chart.y, 'max', reach.top),
    };
    const top = rect.top + Math.max(reserve.up, room.top.outside, least.top);
    const bottom = rect.bottom - Math.max(reserve.bottom, reserve.down, room.bottom.outside, least.bottom);
    const y = scaled('y', chart.y, bottom - top);
    const y2 = chart.y2 && scaledLinear('y2', chart.y2, bottom - top);
    const left = guide('left', 'y', y, drawing, line, bare.y);
    const right = y2 && guide('right', 'y2', y2, drawing, line, false);
    let plotLeft = rect.left + (left.axis.hidden ? 0 : left.depth);
    let plotRight = rect.right - (!right || right.axis.hidden ? 0 : right.depth);
    const x = scaled('x', chart.x, plotRight - plotLeft);
    const below = guide('bottom', 'x', x, drawing, line, bare.x);
    // The first and last x labels reach past the ends of the axis.
    plotLeft = Math.max(plotLeft, rect.left + below.ends.left, rect.left + room.left.outside, rect.left + least.left);
    plotRight = Math.min(plotRight, rect.right - below.ends.right, rect.right - room.right.outside, rect.right - least.right);
    // The band axis, if there is one, is x below the plot or y beside it.
    // Either axis may be a band axis, and with cells both are: each keeps its end labels on the chart.
    const across = fitBandEnds({ left: plotLeft, top, right: plotRight, bottom }, below, rect);
    const along = fitBandEnds(across.plot, left, rect);
    const { plot } = along;
    const data: Rect = {
      left: plot.left + room.left.inside,
      top: plot.top + room.top.inside,
      right: plot.right - room.right.inside,
      bottom: plot.bottom - room.bottom.inside,
    };
    const lacks = !hasRoom({ ...rect, top, bottom }) ? NO_PLOT : across.lacks ?? along.lacks ?? (hasRoom(data) ? undefined : NO_PLOT);
    const guides: Guides = [below, left, ...(right ? [right] : [])];
    return { rect, plot, data, x, y, y2, guides, lacks };
  };
  // A linear axis' labels are its ticks', and those depend on the plot's size. So room is reserved
  // for ticks over the whole chart first, then again, once, for the plot's own ticks should they
  // reach further, which only rotated labels can.
  const first = reserveFor([
    guide('bottom', 'x', scaled('x', chart.x, rect.right - rect.left), drawing, line, bare.x),
    guide('left', 'y', scaled('y', chart.y, rect.bottom - rect.top), drawing, line, bare.y),
    ...(chart.y2 ? [guide('right', 'y2', scaledLinear('y2', chart.y2, rect.bottom - rect.top), drawing, line, false)] : []),
  ]);
  return (reach) => {
    const fitted = plotFor(first, reach);
    const needed = reserveFor(fitted.guides);
    if (fitted.lacks !== undefined || (needed.bottom <= first.bottom && needed.up <= first.up && needed.down <= first.down)) return fitted;
    return plotFor({
      bottom: Math.max(first.bottom, needed.bottom),
      up: Math.max(first.up, needed.up),
      down: Math.max(first.down, needed.down),
    }, reach);
  };
}

/** Draws a chart on its fitted plot: gridlines, series, annotations and axes. */
function drawPlot(drawing: Drawing, chart: CheckedCartesianChart, { axisOf, spans }: Placing, fitted: FittedPlot, paints: Paint[]): void {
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
    const context: XYContext = { ...base, x, y, largestBubble: largestBubble(series), levelRoom: new LabelRoom(line), levelLabels: [], traced: new TracedCells() };
    const writeLevels = (): void => context.levelLabels.splice(0).forEach((write) => write());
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

/** Room kept at one end of an axis, outside the plot or inside it. */
interface EndRoom {
  outside: number;
  inside: number;
}

/**
 * The room marks reaching `reach` past their values need at an end of an axis: none on a band axis. A
 * free end of a linear axis is widened, inside the plot, keeping its ticks; at an end fixed with `min`
 * or `max` the plot keeps the room outside it instead, from the edge of the chart, so a mark there
 * stays on the chart.
 */
function endRoom(axis: CheckedAxis, end: 'min' | 'max', reach: number): EndRoom {
  if (axis.type === 'band') {
    return { outside: 0, inside: 0 };
  }
  return axis[end] === undefined ? { outside: 0, inside: reach } : { outside: reach, inside: 0 };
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
  /** Writes the levels of each contour series held back so far, over the lines of later ones up to the next fill. */
  levelLabels: (() => void)[];
  /** What tracing contours has cost so far, in every series. */
  traced: TracedCells;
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
