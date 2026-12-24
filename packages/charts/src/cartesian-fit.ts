// Finds the plot of a chart with x and y axes: what is left of its box once the labels of its axes and its marks
// have their room. It only measures, and draws nothing, so a figure can fit all its panels before it draws one.
import {
  fitBandEnds,
  guide,
  reserveFor,
  type AxisKey,
  type Guide,
  type Guides,
  type Reserve,
  type ScaledAxis,
  type ScaledLinearAxis,
} from './cartesian-axes.js';
import type { CheckedAxis, CheckedLinearAxis } from './check-axis.js';
import type { Drawing } from './drawing.js';
import { evenly, fitReaches, furthest, hasRoom, NO_PLOT, SAME_ROOM, type NoRoom, type Reach, type Rect } from './frame.js';
import { emptyExtent, scaleOf, type Scale } from './scale.js';
import type { CheckedCartesianChart } from './validate.js';

/** A chart to fit, with what its series need of a plot. */
export interface FittableChart {
  drawing: Drawing;
  chart: CheckedCartesianChart;
  /** The least and the largest value that each continuous axis has to show: none where nothing is on it. */
  extents: Readonly<Record<AxisKey, [number, number] | undefined>>;
  /** How far the marks of each series reach past their values in a box of this size. */
  reaches: (rect: Rect) => Reach[];
}

/** A plot that leaves room in `rect` for its axes' labels and its marks, with its axes as they are along it. */
export interface FittedPlot {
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
  /** How far the marks of the panels it shares an axis with reach past their values, at the ends of that axis. */
  reach: Readonly<Rect>;
  /** The reaches of the other panels one by one: worked out only for an error to name the option that leaves no room. */
  reaches: () => readonly Reach[];
  /** Each axis it shares: its scale over the data of every panel that does, and whether another of them shows its labels. */
  shared: { readonly [K in AxisKey]?: { scale: Scale | undefined; bare: boolean } | undefined };
}

/** What a chart of its own is asked. */
export const NOTHING_ASKED: Asked = { least: evenly(0), reach: evenly(0), reaches: () => [], shared: {} };

/** The plot a chart takes in a box, or would take, with its axes: one without room for it is not an error yet. */
export function measurePlot(chart: FittableChart, rect: Rect, asked: Asked): Pick<FittedPlot, 'plot' | 'guides'> {
  return findPlot(chart, rect, asked, furthest([...chart.reaches(rect), asked.reach]));
}

/** The plot a chart takes in a box, or an error where it has no room. */
export function fitPlot(chart: FittableChart, rect: Rect, asked: Asked): FittedPlot {
  const own = chart.reaches(rect);
  const fitted = findPlot(chart, rect, asked, furthest([...own, asked.reach]));
  if (fitted.lacks === undefined) return fitted;
  const { width, height } = chart.chart;
  return fitReaches([...own, ...asked.reaches()], (reach) => {
    const found = findPlot(chart, rect, asked, reach);
    return found.lacks ?? found;
  }, width, height);
}

/** A plot found in a box, and what the box has no room for: a plot without room is only for measuring. */
interface FoundPlot extends FittedPlot {
  lacks: NoRoom | undefined;
}

/** The plot in `rect` of a chart whose marks reach so far past their values. */
function findPlot({ drawing, chart, extents }: FittableChart, rect: Rect, { least, shared }: Asked, reach: Readonly<Rect>): FoundPlot {
  const line = drawing.lineHeight();
  // A linear axis with nothing drawn on it spans its listed ticks, or starts at its fixed end, at 0,
  // or at 1 on a log axis. A plot without room is measured as one of a single unit.
  const scaledLinear = (key: AxisKey, axis: CheckedLinearAxis, length: number): ScaledLinearAxis =>
    ({ type: 'linear', axis, scale: shared[key]?.scale ?? scaleOf(axis, extents[key] ?? emptyExtent(axis), Math.max(1, length)) });
  const scaled = (key: AxisKey, axis: CheckedAxis, length: number): ScaledAxis =>
    (axis.type === 'band' ? { type: 'band', axis } : scaledLinear(key, axis, length));
  const measured = (key: AxisKey, axis: ScaledAxis): Guide => guide(key, axis, drawing, line, shared[key]?.bare ?? false);

  const { outside, inside } = marksRoom(chart, reach);
  const kept = furthest([outside, least]);
  // The plot is what is left once the axes have their room: below it the x axis' labels and title,
  // above and below its ends the y axes' end labels, and beside it the y axes' labels and titles.
  const plotFor = (reserve: Reserve): FoundPlot => {
    const top = rect.top + Math.max(reserve.up, kept.top);
    const bottom = rect.bottom - Math.max(reserve.bottom, reserve.down, kept.bottom);
    const y = scaled('y', chart.y, bottom - top);
    const y2 = chart.y2 && scaledLinear('y2', chart.y2, bottom - top);
    const left = measured('y', y);
    const right = y2 && measured('y2', y2);
    const [before, after] = [left.depth, right?.depth ?? 0];
    const xBetween = (from: number, to: number): [ScaledAxis, Guide] => {
      const axis = scaled('x', chart.x, rect.right - to - (rect.left + from));
      return [axis, measured('x', axis)];
    };
    // The ticks of x are those that suit the room between the y axes. Where the column has more room at a side than this
    // panel takes, its labels' reach past the end included, they are those that suit what is left. The room is mostly
    // another panel's, but can be this one's own from an earlier round, as it never shrinks.
    let [x, below] = xBetween(before, after);
    const [ownLeft, ownRight] = [Math.max(before, below.ends.left, outside.left), Math.max(after, below.ends.right, outside.right)];
    if (least.left > ownLeft + SAME_ROOM || least.right > ownRight + SAME_ROOM) [x, below] = xBetween(Math.max(before, least.left), Math.max(after, least.right));
    // The first and last x labels reach past the ends of the axis.
    const between: Rect = {
      left: rect.left + Math.max(before, below.ends.left, kept.left),
      top,
      right: rect.right - Math.max(after, below.ends.right, kept.right),
      bottom,
    };
    // Either axis may be a band axis, and with cells both are: each keeps its end labels on the chart.
    const across = fitBandEnds(between, below, rect);
    const along = fitBandEnds(across.plot, left, rect);
    const { plot } = along;
    const data: Rect = {
      left: plot.left + inside.left,
      top: plot.top + inside.top,
      right: plot.right - inside.right,
      bottom: plot.bottom - inside.bottom,
    };
    const lacks = across.lacks ?? along.lacks ?? (hasRoom(data) ? undefined : NO_PLOT);
    return { rect, plot, data, x, y, y2, guides: [below, left, ...(right ? [right] : [])], lacks };
  };
  // A linear axis' labels are its ticks', and those depend on the plot's size. So room is reserved
  // for ticks over the whole box first, then again, once, for the plot's own ticks should they
  // reach further, which only rotated labels can.
  const [width, height] = [rect.right - rect.left, rect.bottom - rect.top];
  const first = reserveFor([
    measured('x', scaled('x', chart.x, width)),
    measured('y', scaled('y', chart.y, height)),
    ...(chart.y2 ? [measured('y2', scaledLinear('y2', chart.y2, height))] : []),
  ]);
  const fitted = plotFor(first);
  const needed = reserveFor(fitted.guides);
  if (fitted.lacks !== undefined || (needed.bottom <= first.bottom && needed.up <= first.up && needed.down <= first.down)) return fitted;
  return plotFor({
    bottom: Math.max(first.bottom, needed.bottom),
    up: Math.max(first.up, needed.up),
    down: Math.max(first.down, needed.down),
  });
}

/**
 * The room that marks reaching `reach` past their values need at the ends of x and y: none on a band axis. A
 * free end of a linear axis is widened, inside the plot, keeping its ticks; at an end fixed with `min`
 * or `max` the plot keeps the room outside it instead, from the edge of the chart, so a mark there
 * stays on the chart.
 */
function marksRoom({ x, y }: CheckedCartesianChart, reach: Readonly<Rect>): { outside: Rect; inside: Rect } {
  const [outside, inside]: [Rect, Rect] = [{ ...evenly(0) }, { ...evenly(0) }];
  const ends = [['left', x, 'min'], ['right', x, 'max'], ['bottom', y, 'min'], ['top', y, 'max']] as const;
  for (const [side, axis, end] of ends) {
    if (axis.type !== 'band') (axis[end] === undefined ? inside : outside)[side] = reach[side];
  }
  return { outside, inside };
}
