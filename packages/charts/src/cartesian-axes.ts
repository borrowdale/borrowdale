// The axes of a chart with x and y axes: their labels measured, the room they take beside the plot,
// and their lines, ticks, gridlines, labels and titles.
import type { Shape } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import type { TextAnchor, TextBaseline } from '@borrowdale/text';
import type { CheckedAxis, CheckedBandAxis, CheckedLinearAxis } from './check-axis.js';
import type { Drawing, Extent } from './drawing.js';
import { BAND_PADDING, GAP, hasRoom, NO_PLOT, TICK, type NoRoom, type Rect } from './frame.js';
import { GRID, GRID_WIDTH, INK } from './palette.js';
import { bandScale, place, type BandScale, type PlacedScale, type Scale } from './scale.js';

/** A cartesian chart's axes: the x axis, the y axis and the second y axis. */
export type AxisKey = 'x' | 'y' | 'y2';

/** A continuous axis with its scale over the data. */
export interface ScaledLinearAxis {
  type: 'linear';
  axis: CheckedLinearAxis;
  scale: Scale;
}

/** An axis before the plot is known: a band axis' bands wait for it. */
export type ScaledAxis = { type: 'band'; axis: CheckedBandAxis } | ScaledLinearAxis;

/** A band axis with its bands laid along the plot. */
export interface PlacedBandAxis {
  type: 'band';
  axis: CheckedBandAxis;
  bands: BandScale;
}

/** A continuous axis with its values laid along the plot. */
export interface PlacedLinearAxis {
  type: 'linear';
  axis: CheckedLinearAxis;
  scale: PlacedScale;
}

export type PlacedAxis = PlacedBandAxis | PlacedLinearAxis;

/** `scaled` with its values running from one position to the other. */
export function placeLinear({ axis, scale }: ScaledLinearAxis, along: [number, number]): PlacedLinearAxis {
  return { type: 'linear', axis, scale: place(scale, along) };
}

/**
 * `scaled` along the plot: a band axis fills `plot`, and a continuous one runs over `data`, the plot
 * less the room kept inside it for the marks at its ends.
 */
export function placeAxis(scaled: ScaledAxis, plot: [number, number], data: [number, number]): PlacedAxis {
  if (scaled.type === 'linear') {
    return placeLinear(scaled, data);
  }
  const { axis } = scaled;
  return { type: 'band', axis, bands: bandScale(axis.categories.length, plot, BAND_PADDING, axis.weights) };
}

type Side = 'bottom' | 'left' | 'right';

/** An axis as drawn at one side of the plot: its labels, measured once. */
export interface Guide {
  side: Side;
  key: AxisKey;
  axis: CheckedAxis;
  /** Drawn as its line alone: another panel of the figure shows the labels, ticks and title of the scale they share. */
  bare: boolean;
  /** Tick labels of a linear axis, or the categories of a band axis. */
  labels: readonly string[];
  /** How far its labels reach out from the axis, beyond the tick and the gap. */
  reach: number;
  /** How much room a label needs along the axis, to thin out labels that would overlap. */
  room: number;
  /** How far its end labels reach past the ends of the axis: left and right, or up and down. */
  ends: Extent;
  /** How far each label reaches along the axis from its tick, the further way. */
  halves: readonly number[];
  /** How a label sits at its tick, over the side's own placing: rotated labels' anchor and turn. */
  style: Partial<ReturnType<typeof labelStyle>>;
  /** How far the axis reaches out from the plot: tick, gap, labels and title. */
  depth: number;
}

/** A chart's axes as drawn: x below the plot, y on its left, and any second y axis on its right. */
export type Guides = [below: Guide, left: Guide, ...right: Guide[]];

/** The room an axis' labels need below the plot and above and below its ends. */
export interface Reserve {
  bottom: number;
  up: number;
  down: number;
}

export function reserveFor([below, ...sides]: Guides): Reserve {
  const shown = sides.filter((side) => !side.axis.hidden);
  return {
    bottom: below.axis.hidden ? 0 : below.depth,
    up: Math.max(0, ...shown.map((side) => side.ends.up)),
    down: Math.max(0, ...shown.map((side) => side.ends.down)),
  };
}

const NO_ENDS: Extent = { left: 0, right: 0, up: 0, down: 0 };

/**
 * An axis at one side of the plot with its labels measured. Flat labels take one line below the plot
 * and the widest label's width beside it; a linear axis' end labels, centred on its end ticks, reach
 * half their width past the ends below the plot, and half a line beside it, while a band axis' sit
 * inside. Rotated labels take their rotated bounds. Every label's tick is within the plot, so the
 * plot leaves room past its ends for the furthest any label reaches either way: the most a label may
 * need, which leaves room to spare for all but the end ones. A `bare` axis has no labels and takes no room.
 */
export function guide(
  side: Side,
  key: AxisKey,
  scaled: ScaledAxis,
  drawing: Drawing,
  line: number,
  bare: boolean,
): Guide {
  const axis: CheckedAxis = scaled.axis;
  if (bare) return { side, key, axis, bare, labels: [], reach: 0, room: 0, ends: NO_ENDS, halves: [], style: {}, depth: 0 };
  const labels = scaled.type === 'band' ? scaled.axis.categories : scaled.scale.labels;
  const angle = axis.labelAngle;
  const [first, last] = [labels[0] ?? '', labels.at(-1) ?? ''];
  const shown = (ends: Extent): Extent => (axis.hidden ? NO_ENDS : ends);
  if (angle === 0) {
    const widest = Math.max(0, ...labels.map((label) => drawing.width(label)));
    const reach = side === 'bottom' ? line : widest;
    const ends =
      axis.type === 'band'
        ? NO_ENDS
        : side === 'bottom'
          ? { ...NO_ENDS, left: drawing.width(first) / 2, right: drawing.width(last) / 2 }
          : { ...NO_ENDS, up: line / 2, down: line / 2 };
    const room = SIDES[side].room(widest, line);
    const halves = labels.map((label) => (side === 'bottom' ? drawing.width(label) / 2 : line / 2));
    const depth = depthOf(reach, axis, line);
    return { side, key, axis, bare, labels, reach, room, ends: shown(ends), halves, style: {}, depth };
  }
  const style = labelStyle(side, angle);
  const extents = labels.map((label) => drawing.extent(label, style));
  const most = (of: (extent: Extent) => number): number => Math.max(0, ...extents.map(of));
  const reach = most((extent) => (side === 'bottom' ? extent.down : side === 'left' ? extent.left : extent.right));
  // Along the axis, a slanted label needs its line height divided by the sine of its slant to clear
  // the next one, or its whole extent, whichever is less.
  const radians = (angle * Math.PI) / 180;
  const room =
    side === 'bottom'
      ? Math.min(
          most((extent) => extent.left + extent.right),
          line / Math.abs(sin(radians)),
        ) + GAP
      : Math.min(
          most((extent) => extent.up + extent.down),
          line / Math.abs(cos(radians)),
        ) +
        GAP / 2;
  const ends =
    side === 'bottom'
      ? { ...NO_ENDS, left: most((extent) => extent.left), right: most((extent) => extent.right) }
      : { ...NO_ENDS, up: most((extent) => extent.up), down: most((extent) => extent.down) };
  const halves = extents.map((extent) =>
    side === 'bottom' ? Math.max(extent.left, extent.right) : Math.max(extent.up, extent.down),
  );
  return { side, key, axis, bare, labels, reach, room, ends: shown(ends), halves, style, depth: depthOf(reach, axis, line) };
}

/** How a rotated label is anchored at its tick: ending there on the left of it, starting there on the right. */
function labelStyle(side: Side, angle: number): { anchor: TextAnchor; baseline: TextBaseline; rotate: number } {
  switch (side) {
    case 'bottom':
      return { anchor: angle < 0 ? 'end' : 'start', baseline: 'top', rotate: angle };
    case 'left':
      return { anchor: 'end', baseline: 'middle', rotate: angle };
    case 'right':
      return { anchor: 'start', baseline: 'middle', rotate: angle };
  }
}

// How far an axis reaches out from the plot: tick, gap, its labels' `reach` and its title.
function depthOf(reach: number, axis: CheckedAxis, line: number): number {
  return TICK + GAP + reach + titleDepth(axis, line);
}

function titleDepth(axis: CheckedAxis, line: number): number {
  return axis.title === undefined ? 0 : GAP + line;
}

interface SideRules {
  /** The axis line, along the plot's edge. */
  edge: (plot: Rect) => [number, number, number, number];
  /** A tick mark at position `at` on the axis. */
  tick: (plot: Rect, at: number) => [number, number, number, number];
  /** A gridline across the plot at `at`. */
  grid: (plot: Rect, at: number) => [number, number, number, number];
  /** Where a label goes, at position `at`. */
  label: (plot: Rect, at: number) => { x: number; y: number; anchor: TextAnchor; baseline: TextBaseline };
  /** How much room a label needs along the axis, to thin out labels that would overlap. */
  room: (widest: number, line: number) => number;
  /** Where the title goes, beyond the labels; side titles are rotated to read along the axis. */
  title: (plot: Rect, reach: number, line: number) => { x: number; y: number; rotate: number };
}

const SIDES: Record<Side, SideRules> = {
  bottom: {
    edge: (p) => [p.left, p.bottom, p.right, p.bottom],
    tick: (p, at) => [at, p.bottom, at, p.bottom + TICK],
    grid: (p, at) => [at, p.bottom, at, p.top],
    label: (p, at) => ({ x: at, y: p.bottom + TICK + GAP, anchor: 'middle', baseline: 'top' }),
    room: (widest) => widest + GAP,
    title: (p, reach) => ({ x: (p.left + p.right) / 2, y: p.bottom + TICK + GAP + reach + GAP, rotate: 0 }),
  },
  left: {
    edge: (p) => [p.left, p.top, p.left, p.bottom],
    tick: (p, at) => [p.left, at, p.left - TICK, at],
    grid: (p, at) => [p.left, at, p.right, at],
    label: (p, at) => ({ x: p.left - TICK - GAP, y: at, anchor: 'end', baseline: 'middle' }),
    room: (_widest, line) => line + GAP / 2,
    // Read from bottom to top; once rotated its line height is its width.
    title: (p, reach, line) => ({
      x: p.left - TICK - GAP - reach - GAP - line,
      y: (p.top + p.bottom) / 2,
      rotate: -90,
    }),
  },
  right: {
    edge: (p) => [p.right, p.top, p.right, p.bottom],
    tick: (p, at) => [p.right, at, p.right + TICK, at],
    grid: (p, at) => [p.left, at, p.right, at],
    label: (p, at) => ({ x: p.right + TICK + GAP, y: at, anchor: 'start', baseline: 'middle' }),
    room: (_widest, line) => line + GAP / 2,
    title: (p, reach, line) => ({
      x: p.right + TICK + GAP + reach + GAP + line,
      y: (p.top + p.bottom) / 2,
      rotate: 90,
    }),
  },
};

function lineShape([x1, y1, x2, y2]: [number, number, number, number]): Shape {
  return { kind: 'line', x1, y1, x2, y2 };
}

export function drawGrid(
  drawing: Drawing,
  plot: Rect,
  { side, key }: Guide,
  placed: PlacedAxis,
): void {
  if (placed.type !== 'linear' || placed.axis.hidden || !placed.axis.grid) {
    return;
  }
  const { scale } = placed;
  for (const tick of scale.ticks) {
    const shape = lineShape(SIDES[side].grid(plot, scale.at(tick)));
    drawing.push(drawing.outline(shape, { stroke: GRID, strokeWidth: GRID_WIDTH }, ['grid', key, tick]));
  }
}

export function drawGuide(
  drawing: Drawing,
  plot: Rect,
  rect: Rect,
  guide: Guide,
  placed: PlacedAxis,
  line: number,
): void {
  const { side, key, axis, labels, halves, reach, room } = guide;
  if (axis.hidden) {
    return;
  }
  const rules = SIDES[side];
  const ink = { stroke: INK, strokeWidth: 1 };
  const label = (at: number) => ({ ...rules.label(plot, at), ...guide.style });
  drawing.push(drawing.outline(lineShape(rules.edge(plot)), ink, ['axis', key]));
  if (guide.bare) return;
  if (placed.type === 'linear') {
    const { scale, axis: { ticks } } = placed;
    const shown = new Set(scale.labelled(room, scale.at));
    // A flat label below the plot is centred on its tick, and has twice the way to the nearer side
    // of the chart: the room past the ends holds the end labels, but a label labelled alone, or one
    // wider than the chart, can need more, and is cut short. Beside the plot every label has room.
    const fitted = (i: number, at: number): string => {
      const way = Math.min(at - rect.left, rect.right - at);
      if (side !== 'bottom' || axis.labelAngle !== 0 || halves[i]! <= way + LABEL_ROUNDING) {
        return labels[i]!;
      }
      return drawing.fit(labels[i]!, 2 * way, ticks === undefined ? axis.path : `${axis.path}.ticks[${i}]`);
    };
    scale.ticks.forEach((tick, i) => {
      const at = scale.at(tick);
      drawing.push(drawing.outline(lineShape(rules.tick(plot, at)), ink, ['tick', key, tick]));
      if (shown.has(i)) {
        drawing.push(drawing.text(fitted(i, at), label(at)));
      }
    });
  } else {
    const { bands, axis: { weights } } = placed;
    for (const i of shownBands(bands, labels.length, room, weights !== undefined)) {
      drawing.push(drawing.text(labels[i]!, label(bands.start(i) + bands.width(i) / 2)));
    }
  }
  if (axis.title !== undefined) {
    // Along the side it is on, as long as the plot.
    const room = side === 'bottom' ? plot.right - plot.left : plot.bottom - plot.top;
    const title = drawing.fit(axis.title, room, `${axis.path}.title`);
    drawing.push(drawing.text(title, { ...rules.title(plot, reach, line), anchor: 'middle', baseline: 'top' }));
  }
}

// How many times the plot is narrowed to keep a band axis' end labels on the chart.
const MAX_REFITS = 20;
// How far a label may reach past the chart's padding through rounding: positions are written with
// two decimals.
const LABEL_ROUNDING = 0.005;

/**
 * The plot narrowed so that the end labels of `guide`, a flat band axis, stay inside `rect`. Band labels are
 * centred on their bands, so the first and last shown can reach past the ends of the axis. Each time
 * the plot is narrowed by what they still reach out, which narrows the bands and moves the labels out
 * again, but by less, until they fit. `lacks` says what there is no room for: the labels, where they never
 * fit, or the plot, which a lone label wider than the chart leaves none first.
 */
export function fitBandEnds(plot: Rect, guide: Guide, rect: Rect): { plot: Rect; lacks: NoRoom | undefined } {
  const { axis, labels, halves, room, side } = guide;
  // Rotated labels already reserve their whole reach past the ends, as `ends`.
  if (axis.type !== 'band' || axis.hidden || guide.bare || axis.labelAngle !== 0) {
    return { plot, lacks: undefined };
  }
  const [start, end] = side === 'bottom' ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
  let fitted = plot;
  for (let refit = 0; refit <= MAX_REFITS; refit++) {
    if (!hasRoom(fitted)) return { plot: fitted, lacks: NO_PLOT };
    const bands = bandScale(labels.length, [fitted[start], fitted[end]], BAND_PADDING, axis.weights);
    const last = shownBands(bands, labels.length, room, axis.weights !== undefined).at(-1)!;
    const center = (i: number): number => bands.start(i) + bands.width(i) / 2;
    const before = rect[start] - (center(0) - halves[0]!);
    const after = center(last) + halves[last]! - rect[end];
    if (before <= LABEL_ROUNDING && after <= LABEL_ROUNDING) {
      return { plot: fitted, lacks: undefined };
    }
    fitted = { ...fitted, [start]: fitted[start] + Math.max(0, before), [end]: fitted[end] - Math.max(0, after) };
  }
  return { plot: fitted, lacks: `the end labels of ${axis.path}` };
}

/**
 * The bands whose labels are drawn: from the first, each centred at least `room` past the last one
 * kept. Equal bands keep every nth; weighted bands are measured one by one.
 */
function shownBands(bands: BandScale, count: number, room: number, weighted: boolean): number[] {
  const indices = [...Array(count).keys()];
  if (!weighted) {
    const every = labelEvery(room, bands.step);
    return indices.filter((i) => i % every === 0);
  }
  const center = (i: number): number => bands.start(i) + bands.width(i) / 2;
  const shown = [0];
  for (const i of indices) {
    if (center(i) - center(shown.at(-1)!) >= room) shown.push(i);
  }
  return shown;
}

/** How many labels `spacing` apart to step over, to keep one that does not overlap the last. */
function labelEvery(room: number, spacing: number): number {
  return Math.max(1, Math.ceil(room / spacing));
}
