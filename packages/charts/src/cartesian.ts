import { placeSwarm } from './statistics/swarm.js';
import { labelOf, type Glyph } from './statistics/geometry.js';
import { unhandled } from './statistics/types.js';
import { drawArea, drawLine, drawXYLine, drawXYArea } from './cartesian-paths.js';
import { drawVoronoi } from './voronoi-marks.js';
import { drawHeatmap, drawHorizon, type PlaceName } from './cells.js';
import type { ColorScale } from './color-scale.js';
import { barShape } from './bar-shape.js';
import { annotationValues, drawAnnotations } from './annotations.js';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import {
  drawGrid,
  drawGuide,
  fitBandEnds,
  guide,
  reserveFor,
  type AxisKey,
  type Reserve,
} from './cartesian-axes.js';
import type { CheckedAxis, CheckedLinearAxis } from './check-axis.js';
import { bumpSpans } from './bump.js';
import { areaPath, linePath, straightPoints } from './curves.js';
import { CENTRED, START, type Drawing, type SeedKey } from './drawing.js';
import { assertRoom, BAND_PADDING, type Rect } from './frame.js';
import { POINT_SIZE, solid } from './marks.js';
import { countDensity, hatched, LINE_WIDTH, roleFill, roleStroke, type Paint } from './palette.js';
import { fail, MAX_VALUE, show } from './read.js';
import { stackGroup, stackSpans, type Span } from './stack.js';
import { bandScale, emptyExtent, formatAxisValue, formatShare, formatValue, place, pointTitle, scaleOf, type BandScale, type PlacedScale } from './scale.js';
import { markerNode } from './symbols.js';
import type { ChartNode, ChartValue, Curve, Marker } from './types.js';
import type { CheckedPlace } from './cell-series.js';
import { isStacking, type CheckedCartesianChart, type SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;
type MarkType = CartesianSeries['type'];

// The share of a bar's slot left as a gap between bars side by side.
const BAR_GAP = 0.1;
const MAX_BUBBLE = 60;
// A milestone's diamond is this many units across, or the width of its slot if that is less.
const MILESTONE = 12;
// Between an xRange item's label and the end of its bar or milestone.
const LABEL_GAP = 4;

/** What a series type is on a cartesian chart. A new type fails to compile until it has an entry. */
interface Mark<S extends CartesianSeries> {
  /** Stands on zero, so its value axis always shows zero. */
  zero: boolean;
  /** Takes a slot of its own beside other series in each band, as bars do. */
  slot: boolean;
  /** How the legend shows it. */
  legend: (entry: S) => LegendShape;
  /**
   * The data coordinates it spans, for series whose points sit on both continuous axes; others span
   * their categories and value spans.
   */
  points?: (entry: S) => readonly (readonly [number, number, ...number[]])[];
  /** The values it spans on axis `key`, for series whose cells may sit on either axis. */
  values?: (entry: S, key: AxisKey) => readonly number[];
  /**
   * How far its marks may reach past the point of their value, on a plot whose shorter side is
   * `plotSize` or less: the plot keeps that much room inside its edges. Text is measured with
   * `drawing`.
   */
  reach: (plotSize: number, entry: S, chartStyle: SketchStyle, drawing: Drawing) => number;
  draw: (context: MarkContext, placed: Placed<S>, paint: Paint) => void;
}

const none = (): number => 0;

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

type ComputedSeries = Extract<CartesianSeries, { marks: unknown }>;

const glyphPoints = ({ marks }: ComputedSeries) => marks.flatMap((mark) => mark.points);

const computed: Mark<ComputedSeries> = {
  zero: false, slot: false,
  // A series of lines shows a line, and one of dots its marker; anything else a box.
  legend: ({ marks }) =>
    marks.every((mark) => mark.kind === 'line') ? { line: true, symbol: undefined }
    : marks.every((mark) => mark.kind === 'dot') ? { line: false, symbol: marks[0]?.symbol ?? 'circle' }
    : BOX,
  points: glyphPoints,
  reach: (_size, entry, _style, drawing) => entry.marks.reduce((max, mark) => Math.max(max, glyphReach(mark, drawing)), 0),
  draw: (context, placed, paint) => drawGlyphs(context, placed, paint, screenPoints(context, placed)),
};
const distribution: Mark<Extract<ComputedSeries, { type: 'distribution' }>> = {
  ...computed,
  // The axes also keep the room a swarm spreads into.
  points: (entry) => [...glyphPoints(entry), ...(entry.swarm?.room ?? [])],
  draw: (context, placed, paint) => {
    const screen = screenPoints(context, placed);
    const { entry } = placed;
    if (entry.swarm) placeSwarm(entry.path, entry.marks, screen, context.frame.plot, entry.swarm.mirrored);
    drawGlyphs(context, placed, paint, screen);
  },
};

const MARKS: { [K in MarkType]: Mark<Extract<CartesianSeries, { type: K }>> } = {
  bar: { zero: true, slot: true, legend: (entry) => (entry.shape === 'pictorial' ? { line: false, symbol: entry.symbol } : BOX), reach: none, draw: drawBars },
  line: { zero: false, slot: false, legend: marked(true), reach: (_size, entry) => entry.symbol ? POINT_SIZE / 2 : 0, draw: drawLine },
  area: { zero: true, slot: false, legend: boxed, reach: none, draw: drawArea },
  bump: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'area' ? BOX : marked(true)(entry)),
    reach: (_size, entry) => (entry.symbol ? POINT_SIZE / 2 : 0),
    // A line through its ranks, or bands about them: a line's and a range area's drawing, at the ranks.
    draw: (context, placed, paint) => (placed.entry.display === 'area' ? drawArea : drawLine)(context, placed, paint),
  },
  rangeArea: { zero: false, slot: false, legend: boxed, reach: none, draw: drawArea },
  interval: { zero: false, slot: true, legend: boxed, reach: () => POINT_SIZE / 2, draw: drawIntervals },
  xRange: { zero: false, slot: true, legend: boxed, reach: () => MILESTONE / 2, draw: drawXRange },
  distribution, relationship: computed, market: computed,
  histogram: { zero: true, slot: false, legend: boxed, reach: none, draw: drawHistogram },
  xyLine: {
    zero: false, slot: false, legend: marked(true), points: ({ data }) => present(data),
    reach: (_size, entry, style) => Math.max(POINT_SIZE,
      entry.widths?.reduce((max, width) => Math.max(max, width), 0) ?? 0,
      entry.segments?.reduce((max, segment) => Math.max(max, segment?.width ?? 0), 0) ?? 0,
      entry.style.strokeWidth ?? style.strokeWidth ?? LINE_WIDTH) / 2,
    draw: drawXYLine,
  },
  xyArea: {
    zero: false, slot: false, legend: boxed, reach: none, draw: drawXYArea,
    // Both edges of the area count on y.
    points: ({ data }) => present(data).flatMap(([x, y, base]) => [[x, y], [x, base]] as const),
  },
  scatter: { zero: false, slot: false, legend: marked(false), points: ({ data }) => data, reach: () => POINT_SIZE / 2, draw: drawPoints },
  // Filled cells show a box; edges and hulls a line, with the points' symbol.
  voronoi: {
    zero: false, slot: false, legend: (entry) => (entry.display === 'cells' ? BOX : marked(true)(entry)), points: ({ data }) => data,
    reach: () => POINT_SIZE / 2, draw: drawVoronoi,
  },
  bubble: {
    zero: false, slot: false, legend: marked(false), points: ({ data }) => data,
    reach: (size) => bubbleDiameter(size) / 2, draw: drawPoints,
  },
  heatmap: {
    zero: false, slot: false, legend: boxed, reach: none, draw: (context, { entry }) => drawHeatmap(context, entry),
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

/** The diameter of the largest bubble on a plot whose shorter side is `plotSize`. */
function bubbleDiameter(plotSize: number): number {
  return Math.min(MAX_BUBBLE, plotSize / 5);
}

// One cast: the entry for `entry.type` takes exactly that series, which TypeScript cannot follow
// through a lookup by a union key.
function markOf<S extends CartesianSeries>(entry: S): Mark<S> {
  return MARKS[entry.type] as unknown as Mark<S>;
}

/** How the legend shows a series of a cartesian chart. */
export function legendOf(entry: CartesianSeries): LegendShape {
  return markOf(entry).legend(entry);
}

/** Lays out axes, gridlines and series of a chart with x and y axes into `rect`. */
export function layoutCartesian(drawing: Drawing, chart: CheckedCartesianChart, rect: Rect, paints: Paint[]): void {
  const { x, y, y2, roles, series } = chart;
  const band = roles.kind === 'band' ? roles.band : undefined;
  const horizontal = roles.kind === 'band' && roles.along === 'y';
  const linear: Record<AxisKey, CheckedLinearAxis | undefined> = {
    x: x.type === 'linear' ? x : undefined,
    y: y.type === 'linear' ? y : undefined,
    y2,
  };
  const valueAxisOf = (entry: CartesianSeries): AxisKey =>
    'axis' in entry && entry.axis === 'y2' ? 'y2' : horizontal ? 'x' : 'y';
  const spans = spansOf(series, valueAxisOf, linear);
  const cuts = areaCutsOf(series, valueAxisOf);
  const lowEdges = lowEdgesOf(series, valueAxisOf, linear);
  // A linear axis with nothing drawn on it spans its listed ticks, or starts at its fixed end, at 0,
  // or at 1 on a log axis.
  const extentOf = (key: AxisKey): [number, number] => {
    const data = extent(key, series, spans, valueAxisOf);
    // A stream's baseline moves with its data, so its edges can pass the most an axis shows, though
    // every value is within it.
    const axis = linear[key];
    if (axis && axis.baseline !== 'zero' && data && (data[0] < -MAX_VALUE || data[1] > MAX_VALUE)) {
      const reach = data[0] < -MAX_VALUE ? data[0] : data[1];
      fail(`${axis.path}.baseline`, `is ${show(axis.baseline)}, but its streams reach ${reach}, past ±1e15`);
    }
    const values = chart.annotations.flatMap(annotationValues).filter((item) => item.axis === key && typeof item.value === 'number').map((item) => item.value as number);
    if (values.length === 0) return data ?? emptyExtent(linear[key]!);
    return [Math.min(data?.[0] ?? Infinity, ...values), Math.max(data?.[1] ?? -Infinity, ...values)];
  };

  const line = drawing.lineHeight();
  // Points, bubbles and the marks of statistical series reach past the point of their value: each end
  // of x and y keeps that much room.
  const reach = Math.max(
    0,
    ...series.map((entry) => markOf(entry).reach(
      Math.min(rect.right - rect.left, rect.bottom - rect.top), entry, chart.style, drawing)),
  );
  const room: Record<keyof Rect, EndRoom> = {
    left: endRoom(linear.x, 'min', reach),
    right: endRoom(linear.x, 'max', reach),
    bottom: endRoom(linear.y, 'min', reach),
    top: endRoom(linear.y, 'max', reach),
  };
  // The plot is what is left once the axes have their room: below it the x axis' labels and title,
  // above and below its ends the y axes' end labels, and beside it the y axes' labels and titles.
  const fitPlot = (reserve: Reserve) => {
    const top = rect.top + Math.max(reserve.up, room.top.outside);
    const bottom = rect.bottom - Math.max(reserve.bottom, reserve.down, room.bottom.outside);
    assertRoom({ left: rect.left, top, right: rect.right, bottom }, chart.width, chart.height);
    const yScale = linear.y && scaleOf(linear.y, extentOf('y'), bottom - top);
    const y2Scale = y2 && scaleOf(y2, extentOf('y2'), bottom - top);
    const left = guide('left', 'y', y, yScale, drawing, line);
    const right = y2 && guide('right', 'y2', y2, y2Scale, drawing, line);
    let plotLeft = rect.left + (y.hidden ? 0 : left.depth);
    let plotRight = rect.right - (!right || right.axis.hidden ? 0 : right.depth);
    const xScale = linear.x && scaleOf(linear.x, extentOf('x'), plotRight - plotLeft);
    const below = guide('bottom', 'x', x, xScale, drawing, line);
    // The first and last x labels reach past the ends of the axis.
    plotLeft = Math.max(plotLeft, rect.left + below.ends.left, rect.left + room.left.outside);
    plotRight = Math.min(plotRight, rect.right - below.ends.right, rect.right - room.right.outside);
    // The band axis, if there is one, is x below the plot or y beside it.
    // Either axis may be a band axis, and with cells both are: each keeps its end labels on the chart.
    const plot = fitBandEnds(fitBandEnds({ left: plotLeft, top, right: plotRight, bottom }, below, rect, chart), left, rect, chart);
    // Where the values of x and y are placed: the plot, less the room kept inside it.
    const data: Rect = {
      left: plot.left + room.left.inside,
      top: plot.top + room.top.inside,
      right: plot.right - room.right.inside,
      bottom: plot.bottom - room.bottom.inside,
    };
    assertRoom(data, chart.width, chart.height);
    const guides = [below, left, ...(right ? [right] : [])];
    return { plot, data, scales: { x: xScale, y: yScale, y2: y2Scale }, guides };
  };
  // A linear axis' labels are its ticks', and those depend on the plot's size. So room is reserved
  // for ticks over the whole chart first, then again, once, for the plot's own ticks should they
  // reach further, which only rotated labels can.
  const first = reserveFor([
    guide('bottom', 'x', x, linear.x && scaleOf(linear.x, extentOf('x'), rect.right - rect.left), drawing, line),
    guide('left', 'y', y, linear.y && scaleOf(linear.y, extentOf('y'), rect.bottom - rect.top), drawing, line),
    ...(y2 ? [guide('right', 'y2', y2, scaleOf(y2, extentOf('y2'), rect.bottom - rect.top), drawing, line)] : []),
  ]);
  let fitted = fitPlot(first);
  const needed = reserveFor(fitted.guides);
  if (needed.bottom > first.bottom || needed.up > first.up || needed.down > first.down) {
    fitted = fitPlot({
      bottom: Math.max(first.bottom, needed.bottom),
      up: Math.max(first.up, needed.up),
      down: Math.max(first.down, needed.down),
    });
  }
  const { plot, data, guides } = fitted;
  const [xScale, yScale, y2Scale] = [fitted.scales.x, fitted.scales.y, fitted.scales.y2];

  const scales: Record<AxisKey, PlacedScale | undefined> = {
    x: xScale && place(xScale, [data.left, data.right]),
    y: yScale && place(yScale, [data.bottom, data.top]),
    y2: y2Scale && place(y2Scale, [data.bottom, data.top]),
  };
  const bandsOn = (axis: CheckedAxis, along: [number, number]): BandScale | undefined =>
    axis.type === 'band' ? bandScale(axis.categories.length, along, BAND_PADDING, axis.weights) : undefined;
  const bandScales = { x: bandsOn(x, [plot.left, plot.right]), y: bandsOn(y, [plot.top, plot.bottom]) };
  const bands = horizontal ? bandScales.y : bandScales.x;
  const frame = makeFrame(plot, horizontal, bands);
  const categoriesOf = (key: 'x' | 'y'): readonly string[] => {
    const axis = key === 'x' ? x : y;
    return axis.type === 'band' ? axis.categories : [];
  };

  const annotationAt = (key: AxisKey, value: ChartValue): number => {
    if (typeof value === 'number') return scales[key]!.at(value);
    const onAxis = key === 'y2' ? undefined : bandScales[key];
    const index = categoriesOf(key === 'y2' ? 'y' : key).indexOf(value);
    return onAxis!.start(index) + onAxis!.width(index) / 2;
  };
  drawAnnotations(drawing, chart.annotations, 'back', plot, annotationAt);
  for (const entry of guides) {
    drawGrid(drawing, plot, entry, scales[entry.key]);
  }
  const slots = slotsOf(series, valueAxisOf);
  const context: MarkContext = {
    drawing,
    frame,
    categories: band?.categories ?? [],
    slotCount: slots.count,
    x: scales.x,
    xAxis: linear.x,
    largestBubble: largestBubble(series),
    span: (key, place) => 'band' in place
      ? [bandScales[key]!.start(place.band), bandScales[key]!.start(place.band) + bandScales[key]!.width(place.band)]
      : [scales[key]!.at(place.from), scales[key]!.at(place.to)],
    placeName: (key, place) => 'band' in place
      ? categoriesOf(key)[place.band]!
      : `${formatAxisValue(place.from, linear[key]!)} to ${formatAxisValue(place.to, linear[key]!)}`,
    color: chart.color,
  };
  series.forEach((entry, i) => {
    // On two band axes there is no value axis to place a series on: only cells are drawn there.
    if (roles.kind === 'cells') {
      if (entry.type !== 'heatmap') throw new Error(`${entry.path} is not cells, on two band axes`);
      drawHeatmap(context, entry);
      return;
    }
    const key = valueAxisOf(entry);
    const placed: Placed = {
      entry,
      axis: linear[key]!,
      scale: scales[key]!,
      spans: spans.get(entry) ?? [],
      slot: slots.slotOf(entry),
      cuts: entry.type === 'area' ? cuts.get(stackOf(entry, valueAxisOf)) : undefined,
      low: lowEdges.get(entry) ?? noLowEdge,
    };
    markOf(entry).draw(context, placed, paints[i]!);
  });
  drawAnnotations(drawing, chart.annotations, 'front', plot, annotationAt);
  for (const entry of guides) {
    drawGuide(drawing, plot, rect, entry, scales[entry.key], entry.key === 'x' ? bandScales.x : bandScales.y, line);
  }
}

/** Room kept at one end of an axis, outside the plot or inside it. */
interface EndRoom {
  outside: number;
  inside: number;
}

/**
 * The room marks reaching `reach` past their values need at an end of a linear axis. A free end is
 * widened, inside the plot, keeping its ticks; at an end fixed with `min` or `max` the plot keeps the
 * room outside it instead, from the edge of the chart, so a mark there stays on the chart.
 */
function endRoom(axis: CheckedLinearAxis | undefined, end: 'min' | 'max', reach: number): EndRoom {
  if (axis === undefined) {
    return { outside: 0, inside: 0 };
  }
  return axis[end] === undefined ? { outside: 0, inside: reach } : { outside: reach, inside: 0 };
}

/** A series with everything resolved about where it is drawn, once, before it is drawn. */
export interface Placed<S extends CartesianSeries = CartesianSeries> {
  entry: S;
  /** The axis of its values, and its placed scale. */
  axis: CheckedLinearAxis;
  scale: PlacedScale;
  /** Where each bar or area of each category starts and ends; empty for scatter and bubbles. */
  spans: Span[];
  /** Its slot beside other series in each band, as bars stand; -1 for a series without one. */
  slot: number;
  /** Where a stacked monotone area splits its runs (`areaCutsOf`); undefined for every other series. */
  cuts: ReadonlySet<number> | undefined;
  /**
   * Whether it outlines the lower edge of its areas at a category, which no axis or layer below draws
   * there: a range area and a bump band everywhere, and a stream's layer where no layer before it in
   * its stack has a value. `drawArea` draws each stretch of lower edge that touches such a category.
   */
  low: (category: number) => boolean;
}

/** What every series of the chart is drawn in. */
export interface MarkContext {
  drawing: Drawing;
  frame: Frame;
  categories: readonly string[];
  /** How many slots each band is split into. */
  slotCount: number;
  /** The x scale and axis of a chart with two linear axes. */
  x: PlacedScale | undefined;
  xAxis: CheckedLinearAxis | undefined;
  /** The largest bubble size of the whole chart, so equal sizes draw equal in every series. */
  largestBubble: number;
  /** Where a cell's place on axis `key` starts and ends across the plot. */
  span: (key: 'x' | 'y', place: CheckedPlace) => [number, number];
  placeName: PlaceName;
  /** The colour axis, for series coloured by value. */
  color: ColorScale | undefined;
}

/** The plot and its orientation: marks give positions as [along, value] and get [x, y] back. */
export interface Frame {
  plot: Rect;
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

/**
 * Where a mark of a series with slots sits in category `index`'s band: across its own slot of
 * `slotCount`, or the whole band for an overlay, as a centre and the slot's width times the series'.
 */
function slotIn(
  frame: Frame,
  index: number,
  slot: number,
  slotCount: number,
  entry: { overlay: boolean; width: number },
): { center: number; width: number } {
  const band = frame.band(index);
  const slotWidth = band.width / (entry.overlay ? 1 : slotCount);
  return { center: entry.overlay ? frame.center(index) : band.start + (slot + 0.5) * slotWidth, width: slotWidth * entry.width };
}

function makeFrame(plot: Rect, horizontal: boolean, bands: BandScale | undefined): Frame {
  return {
    plot,
    horizontal,
    center: (i) => bands!.start(i) + bands!.width(i) / 2,
    band: (i) => ({ start: bands!.start(i), width: bands!.width(i) }),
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

/**
 * Where each bar and area of each category starts and ends on its value axis: stacked by stack name
 * (stacked areas have no negative values), as shares of each stack's total on a percent axis, and
 * from the axis' baseline where it has one. Lines span one value and range areas their pair; bump
 * series span their rank, or the band about it.
 */
function spansOf(
  series: readonly CartesianSeries[],
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
  linear: Record<AxisKey, CheckedLinearAxis | undefined>,
): Map<CartesianSeries, Span[]> {
  const stacking = series.filter(isStacking);
  const spans = new Map<CartesianSeries, Span[]>([
    ...stackSpans(
      stacking,
      (entry) => stackOf(entry, valueAxisOf),
      (entry) => linear[valueAxisOf(entry)]?.percent ?? false,
      (entry) => linear[valueAxisOf(entry)]?.baseline ?? 'zero',
    ),
    ...bumpSpans(series.filter((entry) => entry.type === 'bump')),
  ]);
  for (const entry of series) {
    switch (entry.type) {
      case 'line':
        spans.set(entry, entry.data.map((value) => (value === null ? null : [value, value])));
        break;
      case 'rangeArea':
      case 'interval':
        spans.set(entry, entry.data.map((pair) => pair && [pair[0], pair[1]]));
        break;
      // Stacked or ranked above.
      case 'bar':
      case 'area':
      case 'histogram':
      case 'bump':
        break;
      // Placed by their own points, values or geometry, not by spans.
      case 'xRange':
      case 'distribution':
      case 'relationship':
      case 'market':
      case 'xyLine':
      case 'xyArea':
      case 'scatter':
      case 'voronoi':
      case 'bubble':
      case 'heatmap':
      case 'horizon':
        break;
      default:
        unhandled(entry);
    }
  }
  return spans;
}

const noLowEdge = (): boolean => false;

/**
 * Where each series that draws lower edges owns one (`Placed.low`): a range area and a bump band at
 * every category, and an area on a baseline other than 0 where it stands on the baseline, at the
 * categories where no area listed before it in its stack has a value.
 */
function lowEdgesOf(
  series: readonly CartesianSeries[],
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
  linear: Record<AxisKey, CheckedLinearAxis | undefined>,
): Map<CartesianSeries, (category: number) => boolean> {
  const lowEdges = new Map<CartesianSeries, (category: number) => boolean>();
  // For each stack on a baseline, the categories where an area listed so far has a value.
  const taken = new Map<string, boolean[]>();
  for (const entry of series) {
    if (entry.type === 'rangeArea' || (entry.type === 'bump' && entry.display === 'area')) {
      lowEdges.set(entry, () => true);
    } else if (entry.type === 'area' && (linear[valueAxisOf(entry)]?.baseline ?? 'zero') !== 'zero') {
      const stack = stackOf(entry, valueAxisOf);
      const below = taken.get(stack) ?? [];
      const owns = entry.data.map((value, i) => value !== null && !below[i]);
      lowEdges.set(entry, (i) => owns[i] ?? false);
      taken.set(stack, entry.data.map((value, i) => value !== null || (below[i] ?? false)));
    }
  }
  return lowEdges;
}

/**
 * The categories where each monotone area stack splits its runs, by stack: where a layer's run starts
 * or ends, and where a layer's gap starts or ends between layers drawn below and above it. Two layers
 * then curve every edge they share over the same run, so a gap cannot give that edge a different
 * tangent in each; and where the layer under another changes to a different layer from one category
 * to the next, both sides of that step are straight, so the layers cannot cross there. `runsOf`
 * repeats the point at a cut in the runs on both sides of it, and ignores a cut at a run's first or
 * last point.
 */
function areaCutsOf(
  series: readonly CartesianSeries[],
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
): Map<string, Set<number>> {
  // Each stack's layers, in the order they stack.
  const stacks = new Map<string, (readonly (number | null)[])[]>();
  for (const entry of series) {
    if (entry.type !== 'area' || entry.stack === undefined || entry.curve !== 'monotone') {
      continue;
    }
    const key = stackOf(entry, valueAxisOf);
    stacks.set(key, [...(stacks.get(key) ?? []), entry.data]);
  }
  const groups = new Map<string, Set<number>>();
  for (const [key, layers] of stacks) {
    const cuts = new Set<number>();
    layers.forEach((data, k) => {
      const below = (i: number): boolean => layers.slice(0, k).some((layer) => layer[i] !== null);
      const above = (i: number): boolean => layers.slice(k + 1).some((layer) => layer[i] !== null);
      data.forEach((value, i) => {
        // Past either end, `data[i - 1]` and `data[i + 1]` are undefined: neither a gap nor a value.
        const bordersValue = (i > 0 && data[i - 1] !== null) || (i + 1 < data.length && data[i + 1] !== null);
        if (value !== null && (data[i - 1] === null || data[i + 1] === null)) {
          cuts.add(i);
        } else if (value === null && bordersValue && below(i) && above(i)) {
          cuts.add(i);
        }
      });
    });
    groups.set(key, cuts);
  }
  return groups;
}

/** The series a bar or area stacks with: its own, or every one of its type on its axis with its stack name. */
function stackOf(
  entry: Extract<CartesianSeries, { stack: unknown }>,
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
): string {
  return stackGroup(entry, valueAxisOf(entry));
}

/**
 * The lowest and highest value drawn on the axis, counting zero where a series stands on it. A stream
 * graph's areas take in zero too: a silhouette is centred on it, and a wiggle starts from it.
 */
function extent(
  key: AxisKey,
  series: readonly CartesianSeries[],
  spans: Map<CartesianSeries, Span[]>,
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
): [number, number] | undefined {
  let low = Infinity;
  let high = -Infinity;
  const take = (value: number): void => {
    low = Math.min(low, value);
    high = Math.max(high, value);
  };
  for (const entry of series) {
    const values = markOf(entry).values;
    if (values) {
      for (const value of values(entry, key)) take(value);
      continue;
    }
    const points = markOf(entry).points?.(entry);
    if (points) {
      for (const point of key === 'y2' ? [] : points) take(key === 'x' ? point[0] : point[1]);
      continue;
    }
    // Bins span their outer edges on x; their heights stand on zero on y, as bars do.
    if (entry.type === 'histogram' && key === 'x') {
      take(entry.edges[0]!);
      take(entry.edges.at(-1)!);
      continue;
    }
    if (entry.type === 'xRange') {
      for (const item of valueAxisOf(entry) === key ? entry.data : []) {
        take(item.from);
        take(item.to ?? item.from);
      }
      continue;
    }
    if (valueAxisOf(entry) !== key) {
      continue;
    }
    if (markOf(entry).zero) {
      take(0);
    }
    for (const span of spans.get(entry)!) {
      if (span) {
        take(span[0]);
        take(span[1]);
      }
    }
  }
  return low > high ? undefined : [low, high];
}

/** Series that take a slot of their own stand side by side in a band: the slot of each, and how many. */
function slotsOf(
  series: readonly CartesianSeries[],
  valueAxisOf: (entry: CartesianSeries) => AxisKey,
): { slotOf: (entry: CartesianSeries) => number; count: number } {
  const keyOf = (entry: CartesianSeries): string =>
    'stack' in entry ? stackOf(entry, valueAxisOf) : `#${entry.index}`;
  const keys = [...new Set(series.filter((entry) => markOf(entry).slot &&
    !((entry.type === 'interval' || entry.type === 'xRange') && entry.overlay)).map(keyOf))];
  return { slotOf: (entry) => keys.indexOf(keyOf(entry)), count: keys.length };
}

function largestBubble(series: readonly CartesianSeries[]): number {
  let largest = 0;
  for (const entry of series) {
    for (const point of entry.type === 'bubble' ? entry.data : []) {
      largest = Math.max(largest, point[2]);
    }
  }
  return largest;
}

// Each glyph's points on screen, before any marker is moved aside.
function screenPoints({ x }: MarkContext, { entry, scale }: Placed<ComputedSeries>): Point[][] {
  return entry.marks.map((mark) => mark.points.map(([u, v]): Point => [x!.at(u), scale.at(v)]));
}

/**
 * How far a glyph reaches past its point: value text half its extent and a row half its height; a
 * dot, line or polygon half its size (only dots have one). A data label is moved inside the plot
 * instead.
 */
function glyphReach(mark: Glyph, drawing: Drawing): number {
  switch (mark.kind) {
    case 'valueText': {
      const { left, right, up, down } = drawing.extent(mark.label, CENTRED);
      return Math.max(left, right, up, down);
    }
    case 'dataLabel':
      return 0;
    case 'row': {
      const { up, down } = drawing.extent(mark.label, START);
      return Math.max(up, down);
    }
    case 'dot':
    case 'line':
    case 'polygon':
      return (mark.size ?? 0) / 2;
    default:
      return unhandled(mark.kind);
  }
}

/**
 * A dot, or a line or polygon of one point, is drawn as a marker; a line or a hollow polygon as an
 * outline; any other polygon filled.
 */
function shapeNode(
  drawing: Drawing, mark: Glyph, points: Point[], paint: Paint, key: SeedKey, style: SketchStyle,
): ChartNode {
  const first = points[0]!;
  if (mark.kind === 'dot' || points.length === 1) {
    return markerNode(drawing, mark.symbol ?? 'circle', first, mark.size ?? POINT_SIZE, solid(paint.color), key, style);
  }
  if (mark.kind === 'line' || mark.hollow) {
    const outline = { kind: 'linearPath' as const, points: mark.hollow ? [...points, first] : points };
    return drawing.outline(outline, roleStroke(mark.role, paint), key, style);
  }
  const own = mark.role === 'count' ? { ...style, ...countDensity(mark.weight ?? 1) } : style;
  return drawing.shape({ kind: 'polygon', points }, roleFill(mark.role, paint, mark.weight), key, own);
}

function drawGlyphs(
  { drawing, frame, xAxis }: MarkContext, { entry, axis }: Placed<ComputedSeries>, paint: Paint, screen: Point[][],
): void {
  entry.marks.forEach((mark, i) => {
    const points = screen[i]!;
    const first = points[0]!;
    let node: ChartNode;
    switch (mark.kind) {
      case 'valueText':
        node = drawing.textMark(mark.label, { ...CENTRED, x: first[0], y: first[1] });
        break;
      case 'dataLabel':
        node = drawing.label(mark.label, first[0], first[1], frame.plot, entry.path);
        break;
      case 'row': {
        // A stem-and-leaf display is a table: its lines run down from the top of the plot, a line
        // apart, whatever the y axis spans. A row's point is [0, -line], its line from the top.
        const line = drawing.lineHeight();
        const row = -mark.points[0]![1];
        if (drawing.width(mark.label) > frame.plot.right - frame.plot.left) fail(entry.path, 'has a row of text wider than the plot');
        if (frame.plot.top + (row + 1) * line > frame.plot.bottom) fail(entry.path, 'has more rows of text than the plot is tall enough for');
        node = drawing.textMark(mark.label, { ...START, x: frame.plot.left, y: frame.plot.top + (row + 0.5) * line });
        break;
      }
      case 'dot':
      case 'line':
      case 'polygon':
        node = shapeNode(drawing, mark, points, paint, [entry.name, mark.kind, i], entry.style);
        break;
      default:
        node = unhandled(mark.kind);
    }
    const valueAxis = mark.along === 'x' ? xAxis! : axis;
    drawing.mark(`${entry.name}, ${labelOf(mark, (value) => formatAxisValue(value, valueAxis))}`, [node]);
  });
}

function drawHistogram(
  { drawing, frame, x, xAxis }: MarkContext,
  { entry, scale, axis, spans }: Placed<Extract<CartesianSeries, { type: 'histogram' }>>,
  paint: Paint,
): void {
  entry.data.forEach((height, i) => {
    const left = entry.edges[i]!;
    const right = entry.edges[i + 1]!;
    const start = x!.at(left);
    const edges = `${formatAxisValue(left, xAxis!)}, ${formatAxisValue(right, xAxis!)}`;
    const label = `${entry.name}, [${edges}${i === entry.data.length - 1 ? ']' : ')'}: ${formatAxisValue(height, axis)}`;
    const nodes: ChartNode[] = [];
    if (height > 0) {
      const [from, to] = spans[i]!;
      const box = frame.box(start, x!.at(right) - start, scale.at(from), scale.at(to));
      nodes.push(drawing.shape(box, hatched(paint), [entry.name, 'histogram', left, right], entry.style));
    }
    drawing.mark(label, nodes);
  });
}

function drawIntervals(
  { drawing, frame, slotCount, categories }: MarkContext,
  { entry, scale, slot, axis }: Placed<Extract<CartesianSeries, { type: 'interval' }>>,
  paint: Paint,
): void {
  entry.data.forEach((pair, i) => {
    if (!pair) return;
    const { center, width } = slotIn(frame, i, slot, slotCount, entry);
    const [from, to] = pair.map((value) => scale.at(value)) as [number, number];
    const key = [entry.name, categories[i]!, 'interval'];
    const outline = { stroke: paint.color, strokeWidth: LINE_WIDTH };
    const nodes: ChartNode[] = [];
    if (entry.display === 'bar') {
      if (from !== to) nodes.push(drawing.shape(barShape(entry.shape, center - width / 2, width, from, to, frame.point, frame.box), hatched(paint), key, entry.style));
    } else if (entry.display !== 'point') {
      nodes.push(drawing.outline(frame.line([[center, from], [center, to]], 'linear'), outline, key, entry.style));
      if (entry.display === 'error') {
        for (const [end, value] of [from, to].entries()) {
          nodes.push(drawing.outline(frame.line([[center - width / 2, value], [center + width / 2, value]], 'linear'),
            outline, [...key, 'cap', end], entry.style));
        }
      }
    }
    const endpoints = [
      { symbol: entry.fromSymbol ?? (entry.display === 'point' ? 'circle' : undefined), value: from },
      { symbol: entry.toSymbol ?? (entry.display === 'point' ? 'circle' : undefined), value: to },
    ] as const;
    endpoints.forEach(({ symbol, value }, end) => {
      if (symbol) nodes.push(markerNode(drawing, symbol, frame.point([center, value]), POINT_SIZE,
        solid(paint.color), [...key, 'endpoint', end], entry.style));
    });
    if (entry.dataLabels) {
      const [x, y] = frame.point([center, to]);
      nodes.push(drawing.label(formatAxisValue(pair[1], axis), x, y, frame.plot, `${entry.path}.dataLabels`));
    }
    drawing.mark(`${entry.name}, ${categories[i]}: ${formatAxisValue(pair[0], axis)} to ${formatAxisValue(pair[1], axis)}`, nodes);
  });
}

function drawXRange(
  { drawing, frame, slotCount, categories }: MarkContext,
  { entry, scale, slot, axis }: Placed<Extract<CartesianSeries, { type: 'xRange' }>>,
  paint: Paint,
): void {
  const { horizontal } = frame;
  // Along the value axis, a label of `text` is this long: its width across a horizontal value axis,
  // its height up a vertical one.
  const lengthOf = (text: string): number => (horizontal ? drawing.width(text) : drawing.lineHeight());
  entry.data.forEach((item, i) => {
    const { center, width } = slotIn(frame, item.category, slot, slotCount, entry);
    const row = categories[item.category]!;
    const key = [entry.name, row, 'xRange', i];
    const from = scale.at(item.from);
    const named = item.label === undefined ? '' : `${item.label}, `;
    const nodes: ChartNode[] = [];
    // Centred on the item where it fits, else past its end, in the direction the item runs.
    const label = (start: number, end: number, direction: number): void => {
      if (!entry.dataLabels || item.label === undefined) return;
      const length = lengthOf(item.label);
      const at = Math.abs(end - start) >= length + 2 * LABEL_GAP ? (start + end) / 2 : end + direction * (LABEL_GAP + length / 2);
      const [x, y] = frame.point([center, at]);
      nodes.push(drawing.label(item.label, x, y, frame.plot, `${entry.path}.dataLabels`));
    };
    if (item.to === undefined) {
      const size = Math.min(MILESTONE, width);
      nodes.push(markerNode(drawing, 'diamond', frame.point([center, from]), size, solid(paint.color), key, entry.style));
      // Rightwards along a horizontal value axis, upwards along a vertical one.
      const direction = horizontal ? 1 : -1;
      label(from, from + (direction * size) / 2, direction);
      drawing.mark(`${entry.name}, ${row}: ${named}${formatAxisValue(item.from, axis)}`, nodes);
      return;
    }
    const to = scale.at(item.to);
    const bar = barShape(entry.shape, center - width / 2, width, from, to, frame.point, frame.box);
    nodes.push(drawing.shape(bar, hatched(paint), key, entry.style));
    const done = item.progress ?? 0;
    if (done > 0) {
      // Solid, half as thick, along the start of the bar.
      const part = frame.box(center - width / 4, width / 2, from, from + (to - from) * done);
      nodes.push(drawing.shape(part, solid(paint.color), [...key, 'progress'], entry.style));
    }
    label(from, to, Math.sign(to - from));
    const progress = item.progress === undefined ? '' : `, ${formatShare(item.progress)}% done`;
    const span = `${formatAxisValue(item.from, axis)} to ${formatAxisValue(item.to, axis)}`;
    drawing.mark(`${entry.name}, ${row}: ${named}${span}${progress}`, nodes);
  });
}

function drawBars(
  context: MarkContext,
  placed: Placed<Extract<CartesianSeries, { type: 'bar' }>>,
  paint: Paint,
): void {
  const { drawing, frame, slotCount } = context;
  const { entry, scale, slot } = placed;
  placed.spans.forEach((span, i) => {
    const value = entry.data[i];
    if (!span || value === null || value === undefined || (span[0] === span[1] && !entry.dataLabels)) {
      return;
    }
    const band = frame.band(i);
    const width = band.width / slotCount;
    const along = band.start + slot * width + (width * BAR_GAP) / 2;
    const category = context.categories[i]!;
    const [from, to] = [scale.at(span[0]), scale.at(span[1])];
    const thickness = width * (1 - BAR_GAP);
    const key = [entry.name, category, 'bar'];
    const nodes: ChartNode[] = span[0] === span[1] ? [] : entry.shape === 'pictorial'
      ? pictorialBar(drawing, frame, entry.symbol, along, thickness, from, to, hatched(paint), key, entry.style)
      : [drawing.shape(barShape(entry.shape, along, thickness, from, to, frame.point, frame.box), hatched(paint), key, entry.style)];
    if (entry.dataLabels) {
      // At the middle of the bar as drawn, which on a square-root axis is not its middle value.
      const [x, y] = frame.point([along + thickness / 2, (from + to) / 2]);
      nodes.push(drawing.label(formatAxisValue(value, placed.axis), x, y, frame.plot, `${entry.path}.dataLabels`));
    }
    drawing.mark(`${entry.name}, ${category}: ${formatAxisValue(value, placed.axis)}`, nodes);
  });
}

/**
 * `marker` repeated from the bar's base towards its value, each one `thickness` across and along, the
 * last cut at the value by a clip to the bar. A bar too short for any symbol draws nothing.
 */
function pictorialBar(
  drawing: Drawing, frame: Frame, marker: Marker, along: number, thickness: number, from: number, to: number,
  style: SketchStyle, key: SeedKey, own: SketchStyle,
): ChartNode[] {
  // Rounding noise must not add a symbol that the clip then cuts to nothing.
  const count = Math.ceil(Math.abs(to - from) / thickness - 1e-9);
  const step = Math.sign(to - from) * thickness;
  // One at a time, so that the drawing's limits stop a bar too long for its width before it is built.
  const symbols: ChartNode[] = [];
  for (let i = 0; i < count; i++) {
    symbols.push(markerNode(drawing, marker, frame.point([along + thickness / 2, from + (i + 0.5) * step]), thickness, style, [...key, i], own));
  }
  if (count === 0) return [];
  const [x0, y0] = frame.point([along, from]);
  const [x1, y1] = frame.point([along + thickness, to]);
  return [drawing.clip(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), symbols)];
}

function drawPoints(
  context: MarkContext,
  placed: Placed<Extract<CartesianSeries, { type: 'scatter' | 'bubble' }>>,
  paint: Paint,
): void {
  const { drawing, frame } = context;
  const { entry, scale: y } = placed;
  const x = context.x!;
  const xAxis = context.xAxis!;
  const plotSize = Math.min(frame.plot.right - frame.plot.left, frame.plot.bottom - frame.plot.top);
  const maxDiameter = bubbleDiameter(plotSize);
  entry.data.forEach((point, i) => {
    const [px, py] = point;
    const size = point[2];
    // A bubble's area, not its diameter, is proportional to its size.
    const { largestBubble } = context;
    const diameter =
      size === undefined ? POINT_SIZE : largestBubble === 0 ? 0 : maxDiameter * Math.sqrt(size / largestBubble);
    if (diameter === 0) {
      return;
    }
    const style: SketchStyle = size === undefined ? solid(paint.color) : hatched(paint);
    const sizeText = size === undefined ? '' : `, size ${formatValue(size)}`;
    drawing.mark(`${pointTitle(entry.name, px, py, xAxis, placed.axis)}${sizeText}`, [
      markerNode(drawing, entry.symbol, [x.at(px), y.at(py)], diameter, style, [entry.name, i], entry.style),
      ...(entry.dataLabels ? [drawing.label(formatAxisValue(py, placed.axis), x.at(px), y.at(py), frame.plot,
        `${entry.path}.dataLabels`)] : []),
    ]);
  });
}
