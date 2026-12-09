// Draws parallel coordinates and parallel sets: the dimensions as vertical axes evenly spaced from left to
// right, each titled with its name above it and labelled on its left; across them the rows of parallel
// coordinates as lines, or the bars and ribbons of parallel sets, laid out as a sankey's columns and
// edges are. The labels of every axis after the first sit where lines and ribbons run, so each is drawn
// on a white plate, above the marks.
import type { Point } from '@borrowdale/core';
import type { Drawing } from './drawing.js';
import { assertRoom, BAND_PADDING, GAP, rectangle, TICK, type Rect } from './frame.js';
import { loneDot, NO_VALUE, runsOf } from './marks.js';
import { DEFAULT_PADDING } from './graph-series.js';
import { BAR_FILL, hatchable, hatched, hatchedLightly, INK, type Paint } from './palette.js';
import {
  countsOn,
  type BandDimension,
  type CheckedDimension,
  type CheckedParallelCoordinatesChart,
  type CheckedParallelSetsChart,
  type PlacedSet,
} from './parallel-series.js';
import { band } from './sankey.js';
import { sankey, type SankeyLink, type SankeyNode } from './sankey-geometry.js';
import { bandScale, emptyExtent, formatAxisValue, formatValue, keptApart, place, scaleOf } from './scale.js';
import type { ChartNode } from './types.js';

/** How wide a row of parallel coordinates is drawn: thinner than a line series, as rows run in hundreds. */
const ROW_WIDTH = 1;
/** How wide each bar of parallel sets is, across the axis. */
const BAR_WIDTH = 12;
/** How far a label's plate reaches past its text, either side. */
const PLATE_PAD = 2;
// How often `across` halves the spacing it searches: 32 times leaves it short of the widest that fits
// by less than a billionth of the spacing it starts from.
const HALVINGS = 32;

/** A label on an axis: its text, where it is along the axis, and where in the spec it comes from. */
interface AxisLabel {
  text: string;
  at: number;
  path: string;
}

/** An axis of parallel coordinates: where each value lies along it, its ticks, and the labels it shows. */
interface LineAxis {
  dimension: CheckedDimension;
  /** Where a row's value lies along the axis: a number, or a category's index on a band dimension. */
  y: (value: number) => number;
  /** Tick marks, along the axis; none on a band dimension. */
  ticks: { value: number; at: number }[];
  labels: AxisLabel[];
}

/** How far a chart's marks reach either side of each axis. */
interface Reach {
  left: number;
  right: number;
}

/** A tick, on the left of a line's axis. */
const LINE_REACH: Reach = { left: TICK, right: 0 };
/** Half a bar, either side of a set's axis. */
const SET_REACH: Reach = { left: BAR_WIDTH / 2, right: BAR_WIDTH / 2 };

/** Each row of parallel coordinates as a line across the axes, in its series' paint. */
export function layoutParallelCoordinates(drawing: Drawing, chart: CheckedParallelCoordinatesChart, rect: Rect, paints: readonly Paint[]): void {
  const [top, bottom] = span(drawing, chart, rect);
  const axes = chart.dimensions.map((_, k) => lineAxis(chart, k, top, bottom, labelRoom(drawing)));
  const { x, nameRoom } = across(drawing, chart, rect, axes[0]!.labels, LINE_REACH);
  drawLines(drawing, chart, axes, x, paints);
  axes.forEach((axis, k) => {
    drawAxis(drawing, axis, x[k]!, top, bottom);
    drawLabels(drawing, axis.dimension, axis.labels, x, k, LINE_REACH);
  });
  drawNames(drawing, chart.dimensions, x, nameRoom, rect.top);
}

/**
 * The rows of parallel sets counted into bars on each dimension and joined by ribbons between adjacent
 * ones, each ribbon coloured by `paintOf` for its category of the first dimension.
 */
export function layoutParallelSets(drawing: Drawing, chart: CheckedParallelSetsChart, rect: Rect, paintOf: ReadonlyMap<string, Paint>): void {
  const [top, bottom] = span(drawing, chart, rect);
  const flows = setFlows(chart, top, bottom);
  const labels = chart.dimensions.map((dimension, k) => setLabels(dimension, flows.bars[k]!, labelRoom(drawing)));
  const { x, nameRoom } = across(drawing, chart, rect, labels[0]!, SET_REACH);
  drawSets(drawing, chart, flows, x, paintOf);
  labels.forEach((shown, k) => drawLabels(drawing, chart.dimensions[k]!, shown, x, k, SET_REACH));
  drawNames(drawing, chart.dimensions, x, nameRoom, rect.top);
}

/**
 * The top and foot of the axes: below a line of names and a gap, and half a line in from both ends, as
 * every kind of axis can centre a label at an end: a continuous one its end tick's, a band one its end
 * category's, a dimension of sets its end bar's.
 */
function span(drawing: Drawing, chart: { width: number; height: number }, rect: Rect): [number, number] {
  const ends = drawing.lineHeight() / 2;
  const top = rect.top + drawing.lineHeight() + GAP + ends;
  const bottom = rect.bottom - ends;
  assertRoom({ ...rect, top, bottom }, chart.width, chart.height);
  return [top, bottom];
}

/** How far apart labels must be along an axis: a line and half a gap, as a cartesian side axis keeps them. */
function labelRoom(drawing: Drawing): number {
  return drawing.lineHeight() + GAP / 2;
}

/**
 * Where each axis stands, evenly spaced, and the room every name is fitted to: the spacing less a gap. The
 * first axis stands in from the left of `rect` by its reach, a gap and the widest of its labels, `first`,
 * or half its name where that is more, and the last in from the right by its reach, or half its name.
 * The spacing is the widest those ends leave with their names fitted to it, found by halving: a wider
 * spacing fits longer names, which can only move the ends in.
 */
function across(
  drawing: Drawing,
  chart: { dimensions: readonly CheckedDimension[]; width: number; height: number },
  rect: Rect,
  first: readonly AxisLabel[],
  reach: Reach,
): { x: number[]; nameRoom: number } {
  const count = chart.dimensions.length;
  const left = reach.left + GAP + Math.max(0, ...first.map((label) => drawing.width(label.text)));
  // Half a name as `drawNames` draws it, "…" where nothing more fits. Where not even that does, it draws
  // nothing or throws, and the name is measured as the narrower of itself and "…", so a wider spacing never
  // measures it narrower.
  const half = (k: number, spacing: number): number => {
    const name = chart.dimensions[k]!.name;
    const drawn = drawing.fittedName(name, spacing - GAP);
    return (drawn === undefined ? Math.min(drawing.width(name), drawing.width('…')) : drawing.width(drawn)) / 2;
  };
  const ends = (spacing: number): [number, number] =>
    [rect.left + Math.max(left, half(0, spacing)), rect.right - Math.max(reach.right, half(count - 1, spacing))];
  const leaves = (spacing: number): boolean => {
    const [start, end] = ends(spacing);
    return end - start >= spacing * (count - 1);
  };
  let fits = 0;
  let wide = (rect.right - rect.left - left - reach.right) / (count - 1);
  for (let i = 0; i < HALVINGS; i++) {
    const spacing = (fits + wide) / 2;
    if (leaves(spacing)) fits = spacing;
    else wide = spacing;
  }
  // The halving ends just short of the widest spacing. That spacing is often exactly the one the ends leave
  // with the names fitted to `wide`, so that one is tried too.
  const [low, high] = ends(wide);
  const exact = (high - low) / (count - 1);
  const spacing = exact > fits && leaves(exact) ? exact : fits;
  const [start, end] = ends(spacing);
  const x = chart.dimensions.map((_, k) => start + ((end - start) / (count - 1)) * k);
  assertRoom({ ...rect, left: x[0]!, right: x.at(-1)! }, chart.width, chart.height);
  return { x, nameRoom: spacing - GAP };
}

/**
 * The axis of dimension `k` of parallel coordinates: a continuous one over the values of every series
 * on it, rounded out to ticks, the lowest at the foot; a band one's categories from the top down, each
 * centred in its band.
 */
function lineAxis(chart: CheckedParallelCoordinatesChart, k: number, top: number, bottom: number, room: number): LineAxis {
  const dimension = chart.dimensions[k]!;
  if (dimension.type === 'band') {
    const bands = bandScale(dimension.categories.length, [top, bottom], BAND_PADDING);
    const y = (index: number): number => bands.start(index) + bands.width(index) / 2;
    const indices = dimension.categories.map((_, i) => i);
    const labels = keptApart(indices, room, y).map((i) => ({ text: dimension.categories[i]!, at: y(i), path: `${dimension.path}.categories[${i}]` }));
    return { dimension, y, ticks: [], labels };
  }
  const extent = extentOf(chart, k) ?? emptyExtent(dimension);
  const scale = place(scaleOf(dimension, extent, bottom - top), [bottom, top]);
  const ticks = scale.ticks.map((value) => ({ value, at: scale.at(value) }));
  const labels = scale.labelled(room, scale.at).map((i) => ({
    text: scale.labels[i]!,
    at: ticks[i]!.at,
    path: dimension.ticks === undefined ? dimension.path : `${dimension.path}.ticks[${i}]`,
  }));
  return { dimension, y: scale.at, ticks, labels };
}

/**
 * The least and greatest value of dimension `k` over every row, or none where every row has `null`
 * there. A loop rather than `Math.min(...values)`: spread arguments are held on the stack, and a
 * dimension's 50,000 values are within three times of where an engine runs out of it.
 */
function extentOf(chart: CheckedParallelCoordinatesChart, k: number): [number, number] | undefined {
  let [least, greatest] = [Infinity, -Infinity];
  for (const rows of chart.lines) {
    for (const row of rows) {
      const value = row.values[k]!;
      if (value !== null) [least, greatest] = [Math.min(least, value), Math.max(greatest, value)];
    }
  }
  return least <= greatest ? [least, greatest] : undefined;
}

/** How a dimension writes a row's value in a tooltip: its category, its number, or "no value". */
function written(dimension: CheckedDimension, value: number | null): string {
  if (value === null) return NO_VALUE;
  return dimension.type === 'band' ? dimension.categories[value]! : formatAxisValue(value, dimension);
}

/**
 * Each row of parallel coordinates as a line through its values, in its series' paint: a value of
 * `null` breaks it, and a value alone between breaks is a dot. Its tooltip names the row and every
 * value. Series draw in order, and each series' rows in order, later over earlier.
 */
function drawLines(drawing: Drawing, chart: CheckedParallelCoordinatesChart, axes: readonly LineAxis[], x: readonly number[], paints: readonly Paint[]): void {
  chart.series.forEach((entry, s) => {
    const paint = paints[s]!;
    chart.lines[s]!.forEach((row, index) => {
      const points = row.values.map((value, k): Point | null => (value === null ? null : [x[k]!, axes[k]!.y(value)]));
      const nodes = runsOf(points).map((run, r): ChartNode => {
        const key = [entry.name, 'row', index, r];
        return run.length === 1
          ? loneDot(drawing, run[0]!, paint.color, key, entry.style)
          : drawing.outline({ kind: 'linearPath', points: run }, { stroke: paint.color, strokeWidth: ROW_WIDTH }, key, entry.style);
      });
      const values = chart.dimensions.map((dimension, k) => `${dimension.name} ${written(dimension, row.values[k]!)}`).join(', ');
      drawing.mark(`${entry.name}, ${row.name ?? `Row ${index + 1}`}: ${values}`, nodes);
    });
  });
}

/** Rows of parallel sets grouped into a ribbon: from category `from` of a dimension to `to` of the next. */
interface Ribbon {
  /** The category of the first dimension, which colours it. */
  first: number;
  from: number;
  to: number;
  count: number;
  /** Its edge in the sankey layout; none for a ribbon of no count. */
  link: SankeyLink | undefined;
}

/** A bar of parallel sets: a category of a dimension whose rows add up to more than 0, `count`, and its node. */
interface Bar {
  category: number;
  count: number;
  node: SankeyNode;
}

/** The bars of each dimension, and the ribbons from each dimension to the next, placed. */
interface SetFlows {
  bars: Bar[][];
  ribbons: Ribbon[][];
}

/**
 * The bars and ribbons of parallel sets, laid out as a sankey that keeps its columns in order: a column
 * per dimension, a node per category whose rows add up to more than 0, in the dimension's order, and an
 * edge per ribbon of a count above 0. So the room between bars is a sankey's, at most half the axis, one
 * height per count holds for every dimension, and a bar's ribbons stack from its top in the order of the
 * categories at their other ends, then of the first dimension's. It runs no rounds: they would reorder
 * the columns, and they run before the drawing budget counts a stroke.
 */
function setFlows(chart: CheckedParallelSetsChart, top: number, bottom: number): SetFlows {
  const counts = chart.dimensions.map((dimension, k) => countsOn(dimension.categories.length, chart.sets, k));
  let nodes = 0;
  const nodeOf = counts.map((row) => row.map((sum) => (sum > 0 ? nodes++ : -1)));
  const ribbons = chart.dimensions.slice(1).map((_, k) => ribbonsBetween(chart.sets, k));
  // With no rounds, a node's edges leave it in the order they are made, as its next column has no places
  // yet when they are sorted, and reach a node in their sources' order, ties in the order made: so each
  // gap's edges are made in the next dimension's category order, then the first dimension's.
  const edges = ribbons
    .flatMap((gap, k) => gap.filter((ribbon) => ribbon.count > 0).map((ribbon) => ({ ribbon, k })))
    .sort((a, b) => a.k - b.k || a.ribbon.to - b.ribbon.to || a.ribbon.first - b.ribbon.first);
  const layout = sankey({
    nodes,
    links: edges.map(({ ribbon, k }) => ({ source: nodeOf[k]![ribbon.from]!, target: nodeOf[k + 1]![ribbon.to]!, value: ribbon.count })),
    align: 'start',
    extent: [0, top, 1, bottom],
    nodeWidth: 0,
    nodePadding: DEFAULT_PADDING.sankey,
    iterations: 0,
  });
  edges.forEach(({ ribbon }, i) => {
    ribbon.link = layout.links[i];
  });
  // A bar's count is its rows' sum, as the legend and the checks add it, not its edges' in another order.
  const bars = nodeOf.map((row, k) =>
    row.flatMap((node, category) => (node < 0 ? [] : [{ category, count: counts[k]![category]!, node: layout.nodes[node]! }])));
  return { bars, ribbons };
}

/**
 * The ribbons from dimension `k` to the next: the rows grouped by their categories of the first
 * dimension, of `k` and of the next, in the order each group first appears.
 */
function ribbonsBetween(sets: readonly PlacedSet[], k: number): Ribbon[] {
  const groups = new Map<string, Ribbon>();
  for (const set of sets) {
    const [first, from, to] = [set.categories[0]!, set.categories[k]!, set.categories[k + 1]!];
    const key = `${first} ${from} ${to}`;
    const group = groups.get(key);
    if (group) {
      group.count += set.count;
    } else {
      groups.set(key, { first, from, to, count: set.count, link: undefined });
    }
  }
  return [...groups.values()];
}

/** The labels of a dimension of parallel sets: its bars' categories, each at its bar's middle. */
function setLabels(dimension: BandDimension, bars: readonly Bar[], room: number): AxisLabel[] {
  const middles = bars.map(({ node }) => (node.y0 + node.y1) / 2);
  return keptApart(middles, room, (at) => at).map((i) => ({
    text: dimension.categories[bars[i]!.category]!,
    at: middles[i]!,
    path: `${dimension.path}.categories[${bars[i]!.category}]`,
  }));
}

/**
 * The ribbons between each pair of adjacent dimensions, each as wide as its count and coloured by its
 * category of the first dimension, then the bars: the first dimension's hatched in their category's
 * paint, the others filled pale and outlined.
 */
function drawSets(drawing: Drawing, chart: CheckedParallelSetsChart, { bars, ribbons }: SetFlows, x: readonly number[], paintOf: ReadonlyMap<string, Paint>): void {
  const [entry] = chart.series;
  const { dimensions } = chart;
  const nameOf = (k: number, category: number): string => dimensions[k]!.categories[category]!;
  const paintOfFirst = (category: number): Paint => paintOf.get(nameOf(0, category))!;
  const project = (acrossAt: number, along: number): Point => [along, acrossAt];
  ribbons.forEach((gap, k) => {
    for (const { first, from, to, count, link } of gap) {
      const through = k === 0 ? '' : ` (${dimensions[0]!.name} ${nameOf(0, first)})`;
      const title = `${dimensions[k]!.name} ${nameOf(k, from)} → ${dimensions[k + 1]!.name} ${nameOf(k + 1, to)}${through}: ${formatValue(count)}`;
      // A ribbon of no count has no width to draw, only its tooltip, as a sankey's edge of no value.
      if (link === undefined) {
        drawing.mark(title, []);
        continue;
      }
      const { shape, corners } = band({ from: x[k]! + BAR_WIDTH / 2, to: x[k + 1]! - BAR_WIDTH / 2, y0: link.y0, y1: link.y1, width: link.width }, project);
      const paint = paintOfFirst(first);
      const style = hatchable(corners) ? hatchedLightly(paint) : { stroke: paint.color, fill: 'none' };
      const key = [entry.name, 'ribbon', dimensions[k]!.name, nameOf(0, first), nameOf(k, from), nameOf(k + 1, to)];
      drawing.mark(title, [drawing.shape(shape, style, key, entry.style)]);
    }
  });
  bars.forEach((row, k) => {
    for (const { category, count, node } of row) {
      const box = { left: x[k]! - BAR_WIDTH / 2, right: x[k]! + BAR_WIDTH / 2, top: node.y0, bottom: node.y1 };
      const key = [entry.name, 'bar', dimensions[k]!.name, nameOf(k, category)];
      const shape = k === 0
        ? drawing.shape(rectangle(box), hatched(paintOfFirst(category)), key, entry.style)
        : drawing.shape(rectangle(box), { stroke: INK, strokeWidth: 1, fill: BAR_FILL, fillStyle: 'solid' }, key, entry.style);
      drawing.mark(`${dimensions[k]!.name} ${nameOf(k, category)}: ${formatValue(count)}`, [shape]);
    }
  });
}

/** The line of an axis of parallel coordinates, from `top` to `bottom`, and its ticks, on its left. */
function drawAxis(drawing: Drawing, { dimension, ticks }: LineAxis, at: number, top: number, bottom: number): void {
  const ink = { stroke: INK, strokeWidth: 1 };
  drawing.push(drawing.outline({ kind: 'line', x1: at, y1: top, x2: at, y2: bottom }, ink, ['axis', dimension.name]));
  for (const tick of ticks) {
    drawing.push(drawing.outline({ kind: 'line', x1: at, y1: tick.at, x2: at - TICK, y2: tick.at }, ink, ['tick', dimension.name, tick.value]));
  }
}

/**
 * The labels of axis `k`, left of it by its reach and a gap. The first axis' labels have the room kept
 * for them; the others' are cut short to the room before their axis and drawn on white plates, over the
 * lines and ribbons that run there.
 */
function drawLabels(drawing: Drawing, dimension: CheckedDimension, labels: readonly AxisLabel[], x: readonly number[], k: number, reach: Reach): void {
  const right = x[k]! - reach.left - GAP;
  const line = drawing.lineHeight();
  const room = k === 0 ? undefined : x[k]! - x[k - 1]! - reach.left - reach.right - 2 * GAP;
  labels.forEach((label, i) => {
    // An empty label, as a listed tick's `label: ''`, draws nothing, so it has no plate to hide lines under.
    if (label.text === '') return;
    const spot = { x: right, y: label.at, anchor: 'end' as const, baseline: 'middle' as const };
    if (room === undefined) {
      drawing.push(drawing.text(label.text, spot));
      return;
    }
    const text = drawing.fit(label.text, room, label.path);
    const box = { left: right - drawing.width(text) - PLATE_PAD, right: right + PLATE_PAD, top: label.at - line / 2, bottom: label.at + line / 2 };
    drawing.push(drawing.plate(box, ['plate', dimension.name, i]), drawing.text(text, spot));
  });
}

/** Each dimension's name above its axis, cut short to `nameRoom`. */
function drawNames(drawing: Drawing, dimensions: readonly CheckedDimension[], x: readonly number[], nameRoom: number, top: number): void {
  dimensions.forEach((dimension, k) => {
    const name = drawing.fit(dimension.name, nameRoom, `${dimension.path}.name`);
    drawing.push(drawing.text(name, { x: x[k]!, y: top, anchor: 'middle', baseline: 'top' }));
  });
}
