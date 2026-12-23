// Lays out a figure of several charts: finds the room that each column and each row needs, so that their plots
// line up, then draws every panel in its place.
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { drawPlot, placeChart, type PlacedChart } from './cartesian.js';
import { fitPlot, measurePlot, type Asked } from './cartesian-fit.js';
import type { ColorScale } from './color-scale.js';
import { checkPanels, labelCounter, sameSpan, TRACK_NAMES, type CheckedPanel, type CheckedPanels, type GridAxis, type Place, type SharedAxis } from './check-panels.js';
import { inPanel } from './panel-errors.js';
import { Drawing } from './drawing.js';
import { aChart, evenly, furthest, GAP, PAD, type Reach, type Rect } from './frame.js';
import { lacksValues, LAYOUT_OPTIONS, layoutSystem, type PaintedEntry } from './layout.js';
import { colorItem, placeEntries, type PlacedLegend } from './legend.js';
import { drawTitle, finished } from './page.js';
import { paintNames } from './panel-names.js';
import { fail } from './read.js';
import { assertWithin, emptyExtent, scaleOf, type Scale } from './scale.js';
import type { ChartLayout, LayoutChartOptions, PanelsSpec } from './types.js';

// How often the room of the rows and columns is measured. It only ever grows, and in random figures it settled
// within 5 rounds.
const MAX_ROUNDS = 20;
// Room that grows by less than this has settled: far less than the hundredth of a unit that places are written to.
const SETTLED = 1e-6;

/**
 * Validates a figure of several charts and places every part of it, as `layoutChart` does for one chart. The plots
 * of each column and each row line up, a name has one colour in every panel, and one legend shows them all. Throws an
 * error naming the place in the spec for anything that cannot be drawn.
 */
export function layoutPanels(spec: PanelsSpec, options: LayoutChartOptions = {}): ChartLayout {
  const { font = excalifont } = ownOptions(options, LAYOUT_OPTIONS);
  const figure = checkPanels(spec, font);
  const drawing = new Drawing(figure);
  const names = paintNames(figure.panels);
  const legend = placeFigureLegend(drawing, figure, names, drawTitle(drawing, figure));
  legend.draw();

  const panels = figure.panels.map((panel): Panel => {
    const { chart } = panel;
    const own = drawing.beside(chart);
    return {
      checked: panel,
      drawing: own,
      head: panel.title === undefined ? 0 : drawing.lineHeight() + GAP,
      placed: chart.system === 'cartesian' ? inPanel(panel, () => placeChart(own, chart)) : undefined,
    };
  });
  const cells = fitGrid(figure, panels, legend.rest);
  panels.forEach((panel, i) => {
    const { checked: { path, title, chart }, drawing: own, placed } = panel;
    const { box, asked } = cells[i]!;
    // A panel is laid out as a chart of its own is, padding included, and then moved to its place: by hundredths of a
    // unit, as places are written, with the rest kept inside, so that panels moved differently still line up.
    const [x, y] = [hundredths(box.left - PAD), hundredths(box.top - PAD)];
    const inside: Rect = { left: box.left - x, top: box.top - y, right: box.right - x, bottom: box.bottom - y };
    const entries = names[i]!;
    // What the panel's title stands over.
    const titled = inPanel(panel.checked, () => {
      if (!placed) {
        layoutSystem(own, chart, inside, entries);
        return inside;
      }
      const fitted = fitPlot(placed, inside, asked);
      drawPlot(placed, fitted, entries.map(({ paint }) => paint));
      return fitted.plot;
    });
    if (title !== undefined) {
      const at = { x: x + (titled.left + titled.right) / 2, y: box.top - panel.head, anchor: 'middle' as const, baseline: 'top' as const };
      drawing.push(drawing.text(drawing.fit(title, titled.right - titled.left, `${path}.title`), at));
    }
    drawing.push({ kind: 'group', x, y, nodes: own.nodes });
  });
  return finished(drawing, figure);
}

/**
 * Places the one legend of a figure: each name once, as the first panel that has it draws it, then each colour scale,
 * then a "no value" swatch where some cell has none. A panel can keep its names out, but not its colours, which
 * nothing else would explain. It stands where a chart's does by default.
 */
function placeFigureLegend(drawing: Drawing, figure: CheckedPanels, names: readonly PaintedEntry[][], rect: Rect): PlacedLegend {
  const entries = new Map<string, PaintedEntry>();
  // Panels that share their colours have the same scale: the first of them stands for it.
  const scales = new Map<ColorScale, CheckedPanel>();
  figure.panels.forEach((panel, i) => {
    const listed = panel.namesInLegend ? names[i]!.filter(({ byValue }) => !byValue) : [];
    for (const entry of listed) {
      if (!entries.has(entry.name)) entries.set(entry.name, entry);
    }
    const { color } = panel.chart;
    if (color && !scales.has(color)) scales.set(color, panel);
  });
  const colorItems = [...scales].map(([scale, panel]) => (row: number) => inPanel(panel, () => colorItem(drawing, scale, row)));
  return placeEntries(drawing, rect, figure.legend, [...entries.values()], colorItems, figure.panels.some(({ chart }) => lacksValues(chart)));
}

/** A panel being laid out. */
interface Panel {
  checked: CheckedPanel;
  drawing: Drawing;
  /** The height of its title, with the gap under it. */
  head: number;
  /** Its chart with its series placed, when it has x and y axes. */
  placed: PlacedChart | undefined;
}

const hundredths = (value: number): number => Math.round(value * 100) / 100;

/** A box of the same size where a chart of its own would have it: inside the padding. */
const localBox = ({ left, top, right, bottom }: Rect): Rect => ({ left: PAD, top: PAD, right: PAD + right - left, bottom: PAD + bottom - top });

/** One column or row of the grid: its edges, and those of its plots. */
interface Track {
  start: number;
  plotStart: number;
  plotEnd: number;
  end: number;
}

type Tracks = Record<GridAxis, Track[]>;

/** The room beside the plots of each column, on their left and right, and of each row, above and below them. */
type Room = Record<keyof Rect, number[]>;

/** Which of its columns or rows a panel's plot has each side in. */
const TRACK_AT: Record<keyof Rect, (at: Place) => number> = { left: ({ x }) => x.first, right: ({ x }) => x.last, top: ({ y }) => y.first, bottom: ({ y }) => y.last };
const SIDES = ['left', 'right', 'top', 'bottom'] as const;

/** Where a panel goes: its box, and what the others ask of its plot. */
interface Cell {
  box: Rect;
  asked: Asked;
}

/**
 * Finds the cell of each panel. Each round lays the grid with the room found so far, and measures how much room
 * every plot takes in its box: labels depend on the size of the plot, so more room for one can change what another
 * needs. The room beside a column's or a row's plots is the most that any of them needs, and never shrinks again, so
 * the rounds end.
 */
function fitGrid(figure: CheckedPanels, panels: readonly Panel[], rect: Rect): Cell[] {
  const none = (key: GridAxis) => figure.shares[key].map(() => 0);
  const room: Room = { left: none('x'), right: none('x'), top: none('y'), bottom: none('y') };
  for (const { checked: { at }, head } of panels) room.top[at.y.first] = Math.max(room.top[at.y.first]!, head);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const cells = layGrid(figure, panels, rect, room);
    const count = labelCounter();
    let grew = false;
    panels.forEach(({ checked, head, placed }, i) => {
      if (!placed) return;
      const box = localBox(cells[i]!.box);
      const { plot, guides } = inPanel(checked, () => measurePlot(placed, box, cells[i]!.asked));
      count(checked.path, guides.reduce((sum, { labels }) => sum + labels.length, 0));
      const needs: Rect = { left: plot.left - box.left, right: box.right - plot.right, top: plot.top - box.top + head, bottom: box.bottom - plot.bottom };
      for (const side of SIDES) {
        const track = TRACK_AT[side](checked.at);
        if (needs[side] > room[side][track]! + SETTLED) {
          room[side][track] = needs[side];
          grew = true;
        }
      }
    });
    if (!grew) return cells;
  }
  return fail('', `${aChart(figure.width, figure.height, 'figure')} finds no layout with room for the labels of all its panels`);
}

/** Lays the grid once, with this room beside its plots. */
function layGrid(figure: CheckedPanels, panels: readonly Panel[], rect: Rect, room: Room): Cell[] {
  const tracks: Tracks = { x: layTracks(figure, 'x', rect.left, rect.right, room.left, room.right), y: layTracks(figure, 'y', rect.top, rect.bottom, room.top, room.bottom) };
  const boxes = panels.map(({ checked: { at: { x, y } }, head }): Rect =>
    ({ left: tracks.x[x.first]!.start, right: tracks.x[x.last]!.end, top: tracks.y[y.first]!.start + head, bottom: tracks.y[y.last]!.end }));
  const shared = figure.shared.map((axis) => measureShared(axis, panels, boxes, tracks));
  return panels.map(({ checked: { at }, head }, i) => {
    const [x, y] = (['x', 'y'] as const).map((key) => shared.find((one) => one.key === key && one.labelled.has(i)));
    const roomOn = (side: keyof Rect): number => room[side][TRACK_AT[side](at)]!;
    return {
      box: boxes[i]!,
      asked: {
        least: { left: roomOn('left'), right: roomOn('right'), top: roomOn('top') - head, bottom: roomOn('bottom') },
        reach: { left: x?.reach.left ?? 0, right: x?.reach.right ?? 0, top: y?.reach.top ?? 0, bottom: y?.reach.bottom ?? 0 },
        reaches: () => [x, y].flatMap((axis) => axis?.reachesBeside(i) ?? []),
        shared: { x: x && { scale: x.scale, bare: !x.labelled.get(i) }, y: y && { scale: y.scale, bare: !y.labelled.get(i) } },
      },
    };
  });
}

/** Lays the columns, along x, or the rows, along y, from `from` to `to`, the room beside their plots given: what is left goes to the plots, by their shares. */
function layTracks(figure: CheckedPanels, key: GridAxis, from: number, to: number, before: readonly number[], after: readonly number[]): Track[] {
  const shares = figure.shares[key];
  const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
  const plots = to - from - sum(before) - sum(after) - figure.gap * (shares.length - 1);
  const unit = plots / sum(shares);
  if (!(unit * Math.min(...shares) >= 1)) {
    const { one, many } = TRACK_NAMES[key];
    fail('', `${aChart(figure.width, figure.height, 'figure')} leaves no room for the plots of ${shares.length === 1 ? `its ${one}` : `its ${shares.length} ${many}`}`);
  }
  let start = from;
  return shares.map((share, i) => {
    const plotStart = start + before[i]!;
    const plotEnd = plotStart + share * unit;
    const track = { start, plotStart, plotEnd, end: plotEnd + after[i]! };
    start = track.end + figure.gap;
    return track;
  });
}

/** An axis that several panels share, on the grid as it is laid. */
interface MeasuredAxis {
  key: GridAxis;
  /** One scale over the data of all of them; a band axis has none. */
  scale: Scale | undefined;
  /** The furthest that the marks of any of them reach: every plot keeps that room at the ends of the axis, so that equal values line up. */
  reach: Rect;
  /** How far the marks of each of them but panel `i` reach at the ends of the axis. */
  reachesBeside: (i: number) => Reach[];
  /** Whether each panel that shares it shows its labels: those with no other of them that shows the axis in the same columns below, for x, or in the same rows on the left, for y. */
  labelled: ReadonlyMap<number, boolean>;
}

/** The reach of a panel's marks at the ends of one axis. The option that sets it is named in its own panel, whichever has no room. */
function atEndsOf(key: GridAxis, { path }: CheckedPanel, { set, ...reach }: Reach): Reach {
  const ends = ({ left, top, right, bottom }: Readonly<Rect>): Rect => ({ ...evenly(0), ...(key === 'x' ? { left, right } : { top, bottom }) });
  return { ...ends(reach), set: set && { by: { ...set.by, path: `${path}.${set.by.path}` }, least: () => ends(set.least()) } };
}

function measureShared({ key, members }: SharedAxis, panels: readonly Panel[], boxes: readonly Rect[], tracks: Tracks): MeasuredAxis {
  // Only a chart with x and y axes, and so one that is placed, passes its checks with an axis called x or y.
  const sharing = members.map((i) => {
    const { checked, placed } = panels[i]!;
    return { i, checked, placed: placed!, reaches: placed!.reaches(localBox(boxes[i]!)) };
  });
  // Labels are read straight up or across, so only a panel whose axis is as long, in the same place, can show another's.
  const labelled = ({ at }: CheckedPanel): boolean => !sharing.some(({ checked: { at: other }, placed }) =>
    !placed.chart[key].hidden && sameSpan(other[key], at[key]) && (key === 'x' ? other.y.first > at.y.first : other.x.first < at.x.first));
  const axis = sharing[0]!.placed.chart[key];
  const extents = sharing.flatMap(({ checked, placed }) => inPanel(checked, () => {
    const extent = placed.extents[key];
    // An end that one panel fixes holds for the data of every other, so the panel whose data pass it is named.
    if (extent && axis.type !== 'band') assertWithin(axis, extent);
    return extent ?? [];
  }));
  // Ticks are chosen for the shortest of the axes, so that their labels fit on all of them.
  const shortest = Math.min(...sharing.map(({ checked: { at } }) => tracks[key][at[key].last]!.plotEnd - tracks[key][at[key].first]!.plotStart));
  return {
    key,
    scale: axis.type === 'band' ? undefined
      : inPanel(sharing[0]!.checked, () => scaleOf(axis, extents.length > 0 ? [Math.min(...extents), Math.max(...extents)] : emptyExtent(axis), shortest)),
    reach: furthest(sharing.flatMap(({ reaches }) => reaches)),
    reachesBeside: (i) => sharing.filter((other) => other.i !== i).flatMap(({ checked, reaches }) => reaches.map((reach) => atEndsOf(key, checked, reach))),
    labelled: new Map(sharing.map(({ i, checked }) => [i, labelled(checked)])),
  };
}
