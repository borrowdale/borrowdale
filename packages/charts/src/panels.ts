// Lays out a figure of several charts: finds the room that each column and each row needs, so that their plots
// line up, then draws every panel in its place.
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { measurePlot, type Asked } from './cartesian-fit.js';
import type { ColorScale } from './color-scale.js';
import { checkPanels, labelCounter, sameSpan, TRACK_NAMES, type CheckedInset, type CheckedPanels, type GridAxis, type PanelChart, type Place, type SharedAxis } from './check-panels.js';
import { Drawing } from './drawing.js';
import { aChart, evenly, furthest, PAD, SAME_ROOM, SIDES, type Reach, type Rect } from './frame.js';
import { drawInsets } from './insets.js';
import { lacksValues, LAYOUT_OPTIONS, type PaintedEntry } from './layout.js';
import { colorItem, placeEntries, type PlacedLegend } from './legend.js';
import { drawTitle, finished } from './page.js';
import { drawContent, labelsOn, stageContent, type Content, type Stage } from './panel-content.js';
import { inPanel } from './panel-errors.js';
import { paintNames } from './panel-names.js';
import type { LayoutPanelsOptions, PanelsSpec } from './panel-spec.js';
import { fail, show } from './read.js';
import { assertWithin, emptyExtent, scaleOf, type Scale } from './scale.js';
import type { ChartLayout } from './types.js';

// How often the room of the rows and columns is measured. It only ever grows, and in random figures it settled
// within 10 rounds.
const MAX_ROUNDS = 20;

const PANELS_OPTIONS: Record<keyof LayoutPanelsOptions, true> = { ...LAYOUT_OPTIONS, drawings: true };

/**
 * Validates a figure of several charts and places every part of it, as `layoutChart` does for one chart. The plots
 * of each column and each row line up, a name has one colour in every panel, and one legend shows them all. A panel can
 * also hold a finished drawing, such as a map, which `options.drawings` lays out in the size of its place, and insets on
 * its plot. Throws an error naming the place in the spec for anything that cannot be drawn.
 */
export function layoutPanels(spec: PanelsSpec, options: LayoutPanelsOptions = {}): ChartLayout {
  const { font = excalifont, drawings = new Map() } = ownOptions(options, PANELS_OPTIONS);
  if (typeof drawings?.get !== 'function' || typeof drawings.has !== 'function') throw new Error(`The option drawings must be a Map of functions by name, got ${show(drawings)}`);
  const figure = checkPanels(spec, font, drawings);
  const drawing = new Drawing(figure);
  const stage: Stage = { figure, drawing, names: paintNames(figure.charts), drawings, countLabels: labelCounter() };
  const legend = placeFigureLegend(stage, drawTitle(drawing, figure));
  legend.draw();

  const panels = figure.panels.map(({ at, shows, insets }): Panel => ({ at, insets, content: stageContent(stage, shows) }));
  const cells = fitGrid(figure, panels, legend.rest);
  panels.forEach(({ content, insets }, i) => {
    const { box, asked } = cells[i]!;
    drawInsets(stage, drawContent(stage, content, box, asked), insets);
  });
  return finished(drawing, figure);
}

/**
 * Places the one legend of a figure: each name once, as the first panel that has it draws it, then each colour scale,
 * then a "no value" swatch where some cell has none. A panel can keep its names out, but not its colours, which
 * nothing else would explain. It stands where a chart's does by default.
 */
function placeFigureLegend({ drawing, figure: { charts, legend }, names }: Stage, rect: Rect): PlacedLegend {
  const entries = new Map<string, PaintedEntry>();
  // Panels that share their colours have the same scale: the first of them stands for it.
  const scales = new Map<ColorScale, PanelChart>();
  for (const panel of charts) {
    const listed = panel.namesInLegend ? names.get(panel)!.filter(({ byValue }) => !byValue) : [];
    for (const entry of listed) {
      if (!entries.has(entry.name)) entries.set(entry.name, entry);
    }
    const { color } = panel.chart;
    if (color && !scales.has(color)) scales.set(color, panel);
  }
  const colorItems = [...scales].map(([scale, panel]) => (row: number) => inPanel(panel, () => colorItem(drawing, scale, row)));
  return placeEntries(drawing, rect, legend, [...entries.values()], colorItems, charts.some(({ chart }) => lacksValues(chart)));
}

/** A panel being laid out. */
interface Panel {
  at: Place;
  content: Content;
  insets: readonly CheckedInset[];
}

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
  for (const { at, content: { head } } of panels) room.top[at.y.first] = Math.max(room.top[at.y.first]!, head);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const cells = layGrid(figure, panels, rect, room);
    const count = labelCounter();
    let grew = false;
    panels.forEach(({ at, content: { head, onAxes } }, i) => {
      if (!onAxes) return;
      const { panel, placed } = onAxes;
      const box = localBox(cells[i]!.box);
      const measured = inPanel(panel, () => measurePlot(placed, box, cells[i]!.asked));
      count(`${panel.path}.axes`, labelsOn(measured));
      const { plot } = measured;
      const needs: Rect = { left: plot.left - box.left, right: box.right - plot.right, top: plot.top - box.top + head, bottom: box.bottom - plot.bottom };
      for (const side of SIDES) {
        const track = TRACK_AT[side](at);
        if (needs[side] > room[side][track]! + SAME_ROOM) {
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
  const boxes = panels.map(({ at: { x, y }, content: { head } }): Rect =>
    ({ left: tracks.x[x.first]!.start, right: tracks.x[x.last]!.end, top: tracks.y[y.first]!.start + head, bottom: tracks.y[y.last]!.end }));
  const shared = figure.shared.map((axis) => measureShared(axis, panels, boxes, tracks));
  return panels.map(({ at, content: { head } }, i) => {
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
function atEndsOf(key: GridAxis, { path }: PanelChart, { set, ...reach }: Reach): Reach {
  const ends = ({ left, top, right, bottom }: Readonly<Rect>): Rect => ({ ...evenly(0), ...(key === 'x' ? { left, right } : { top, bottom }) });
  return { ...ends(reach), set: set && { by: { ...set.by, path: `${path}.${set.by.path}` }, least: () => ends(set.least()) } };
}

function measureShared({ key, members }: SharedAxis, panels: readonly Panel[], boxes: readonly Rect[], tracks: Tracks): MeasuredAxis {
  // Only a chart on a plot, and so one that is placed, comes here with an axis called x or y: `refuseSpace` has stopped
  // one in space.
  const sharing = members.map((i) => {
    const { at, content } = panels[i]!;
    const { panel, placed } = content.onAxes!;
    return { i, at, panel, placed, reaches: placed.reaches(localBox(boxes[i]!)) };
  });
  // Labels are read straight up or across, so only a panel whose axis is as long, in the same place, can show another's.
  const labelled = (at: Place): boolean => !sharing.some(({ at: other, placed }) =>
    !placed.chart[key].hidden && sameSpan(other[key], at[key]) && (key === 'x' ? other.y.first > at.y.first : other.x.first < at.x.first));
  const axis = sharing[0]!.placed.chart[key];
  const extents = sharing.flatMap(({ panel, placed }) => inPanel(panel, () => {
    const extent = placed.extents[key];
    // An end that one panel fixes holds for the data of every other, so the panel whose data pass it is named.
    if (extent && axis.type !== 'band') assertWithin(axis, extent);
    return extent ?? [];
  }));
  // Ticks are chosen for the shortest of the axes, so that their labels fit on all of them.
  const shortest = Math.min(...sharing.map(({ at }) => tracks[key][at[key].last]!.plotEnd - tracks[key][at[key].first]!.plotStart));
  return {
    key,
    scale: axis.type === 'band' ? undefined
      // Over the data of all of them, so no panel is where an option does not suit.
      : inPanel(sharing[0]!.panel, () => scaleOf(axis, extents.length > 0 ? [Math.min(...extents), Math.max(...extents)] : emptyExtent(axis), shortest), ''),
    reach: furthest(sharing.flatMap(({ reaches }) => reaches)),
    reachesBeside: (i) => sharing.filter((other) => other.i !== i).flatMap(({ panel, reaches }) => reaches.map((reach) => atEndsOf(key, panel, reach))),
    labelled: new Map(sharing.map(({ i, at }) => [i, labelled(at)])),
  };
}
