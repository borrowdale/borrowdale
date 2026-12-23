// Lays out a figure of several charts: finds the room that each column and each row needs, so that their plots
// line up, then draws every panel in its place.
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { cartesianPlot, type Asked, type CartesianPlot } from './cartesian.js';
import { encodingOf } from './color-axis.js';
import type { ColorScale } from './color-scale.js';
import { checkPanels, inPanel, labelCounter, type CheckedPanel, type CheckedPanels, type SharedAxis } from './check-panels.js';
import { Drawing } from './drawing.js';
import { aChart, evenly, furthest, GAP, PAD, type Rect } from './frame.js';
import { LAYOUT_OPTIONS, layoutSystem } from './layout.js';
import { colorItem, entryItem, noValueItem, placeLegend, type PlacedLegend } from './legend.js';
import { drawTitle, finished } from './page.js';
import { paintNames, type PaintedEntry } from './panel-names.js';
import { fail } from './read.js';
import { assertWithin, emptyExtent, scaleOf, type Scale } from './scale.js';
import type { ChartLayout, LayoutChartOptions, PanelsSpec } from './types.js';
import type { CheckedSeries } from './validate.js';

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
    const own = drawing.beside(panel.chart);
    return {
      checked: panel,
      drawing: own,
      head: panel.title === undefined ? 0 : drawing.lineHeight() + GAP,
      plot: panel.chart.system === 'cartesian' ? cartesianPlot(own, panel.chart) : undefined,
    };
  });
  const { boxes, askedOf } = fitGrid(figure, panels, legend.rest);
  panels.forEach((panel, i) => {
    const { checked: { path, title, chart }, drawing: own, plot } = panel;
    const box = boxes[i]!;
    // A panel is laid out as a chart of its own is, padding included, and then moved to its place: by hundredths of a
    // unit, as places are written, with the rest kept inside, so that panels moved differently still line up.
    const [x, y] = [hundredths(box.left - PAD), hundredths(box.top - PAD)];
    const inside: Rect = { left: box.left - x, top: box.top - y, right: box.right - x, bottom: box.bottom - y };
    const entries = names[i]!;
    const across = inPanel(panel.checked, () => {
      if (!plot) {
        layoutSystem(own, chart, inside, entries);
        return inside;
      }
      const fitted = plot.fit(inside, askedOf(panel));
      plot.draw(fitted, entries.map(({ paint }) => paint));
      return fitted.plot;
    });
    if (title !== undefined) {
      const at = { x: x + (across.left + across.right) / 2, y: box.top - panel.head, anchor: 'middle' as const, baseline: 'top' as const };
      drawing.push(drawing.text(drawing.fit(title, across.right - across.left, `${path}.title`), at));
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
  let missing = false;
  figure.panels.forEach((panel, i) => {
    for (const entry of panel.namesInLegend ? names[i]! : []) if (!entry.byValue && !entries.has(entry.name)) entries.set(entry.name, entry);
    const { color, series } = panel.chart;
    if (color && !scales.has(color)) scales.set(color, panel);
    missing ||= (series as readonly CheckedSeries[]).some((entry) => encodingOf(entry)?.missing);
  });
  const count = entries.size + scales.size + (missing ? 1 : 0);
  return placeLegend(drawing, rect, figure.legend, count >= 2 || scales.size > 0 ? 'top' : 'none', (row) => [
    ...[...entries.values()].map((entry) => entryItem(drawing, entry, row)),
    ...[...scales].map(([scale, panel]) => inPanel(panel, () => colorItem(drawing, scale, row))),
    ...(missing ? [noValueItem(drawing)] : []),
  ]);
}

/** A panel being laid out. */
interface Panel {
  checked: CheckedPanel;
  drawing: Drawing;
  /** The height of its title, with the gap under it. */
  head: number;
  /** Its plot, when it has x and y axes. */
  plot: CartesianPlot | undefined;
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

/** Which column or row of a panel each side of its plot stands in. */
const TRACK_OF = { left: 'column', right: 'lastColumn', top: 'row', bottom: 'lastRow' } as const;
const SIDES = ['left', 'right', 'top', 'bottom'] as const;

/**
 * Finds the box of each panel, and what the others ask of its plot. Each round lays the grid with the room found
 * so far, and measures how much room every plot takes in its box: labels depend on the size of the plot, so more
 * room for one can change what another needs. The room beside a column's or a row's plots is the most that any of
 * them needs, and never shrinks again, so the rounds end.
 */
function fitGrid(figure: CheckedPanels, panels: readonly Panel[], rect: Rect): { boxes: Rect[]; askedOf: (panel: Panel) => Asked } {
  const none = (tracks: readonly number[]) => tracks.map(() => 0);
  const room = { left: none(figure.columns), right: none(figure.columns), top: none(figure.rows), bottom: none(figure.rows) };
  for (const { checked, head } of panels) room.top[checked.row] = Math.max(room.top[checked.row]!, head);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    const columns = layTracks(figure, 'columns', rect.left, rect.right, room.left, room.right);
    const rows = layTracks(figure, 'rows', rect.top, rect.bottom, room.top, room.bottom);
    const boxOf = ({ checked: { column, lastColumn, row, lastRow }, head }: Panel): Rect =>
      ({ left: columns[column]!.start, right: columns[lastColumn]!.end, top: rows[row]!.start + head, bottom: rows[lastRow]!.end });
    const shared = figure.shared.map((axis) => measureShared(axis, panels, columns, rows, boxOf));
    const askedOf = (panel: Panel): Asked => {
      const { checked, head } = panel;
      const [x, y] = (['x', 'y'] as const).map((key) => shared.find((one) => one.key === key && one.members.has(checked)));
      return {
        least: {
          left: room.left[checked.column]!, right: room.right[checked.lastColumn]!,
          top: room.top[checked.row]! - head, bottom: room.bottom[checked.lastRow]!,
        },
        scales: { x: x?.scale, y: y?.scale },
        reach: { left: x?.reach.left ?? 0, right: x?.reach.right ?? 0, top: y?.reach.top ?? 0, bottom: y?.reach.bottom ?? 0 },
        bare: { x: x !== undefined && !x.members.get(checked), y: y !== undefined && !y.members.get(checked) },
      };
    };
    const count = labelCounter();
    let grew = false;
    for (const panel of panels) {
      const { checked, head, plot } = panel;
      if (!plot) continue;
      const box = localBox(boxOf(panel));
      const { plot: measured, guides } = inPanel(checked, () => plot.measure(box, askedOf(panel)));
      count(checked.path, guides.reduce((sum, { labels }) => sum + labels.length, 0));
      const needs = { left: measured.left - box.left, right: box.right - measured.right, top: measured.top - box.top + head, bottom: box.bottom - measured.bottom };
      for (const side of SIDES) {
        const track = checked[TRACK_OF[side]];
        if (needs[side] > room[side][track]! + SETTLED) {
          room[side][track] = needs[side];
          grew = true;
        }
      }
    }
    if (!grew) return { boxes: panels.map(boxOf), askedOf };
  }
  return fail('', `${aChart(figure.width, figure.height)} finds no room for the labels of its panels that suits all of them`);
}

/** Lays the columns or rows from `from` to `to`, the room beside their plots given: what is left goes to the plots, by their shares. */
function layTracks(figure: CheckedPanels, key: 'columns' | 'rows', from: number, to: number, before: readonly number[], after: readonly number[]): Track[] {
  const shares = figure[key];
  const sum = (values: readonly number[]): number => values.reduce((total, value) => total + value, 0);
  const plots = to - from - sum(before) - sum(after) - figure.gap * (shares.length - 1);
  const unit = plots / sum(shares);
  if (!(unit * Math.min(...shares) >= 1)) {
    fail('', `${aChart(figure.width, figure.height)} leaves no room for the plots of ${shares.length === 1 ? `its ${key === 'columns' ? 'column' : 'row'}` : `its ${shares.length} ${key}`}`);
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
  key: 'x' | 'y';
  /** One scale over the data of all of them; a band axis has none. */
  scale: Scale | undefined;
  /** The furthest that the marks of any of them reach: every plot keeps that room at the ends of the axis, so that equal values line up. */
  reach: Rect;
  /** The panels that share it, and whether each shows its labels: those with no other of them in the same columns below, for x, or in the same rows on the left, for y. */
  members: Map<CheckedPanel, boolean>;
}

function measureShared({ key, panels: sharing }: SharedAxis, panels: readonly Panel[], columns: readonly Track[], rows: readonly Track[], boxOf: (panel: Panel) => Rect): MeasuredAxis {
  const members = panels.filter(({ checked }) => sharing.some((one) => one === checked));
  const length = ({ checked: { column, lastColumn, row, lastRow } }: Panel): number =>
    key === 'x' ? columns[lastColumn]!.plotEnd - columns[column]!.plotStart : rows[lastRow]!.plotEnd - rows[row]!.plotStart;
  // Labels are read straight up or across, so only a panel whose axis is as long, in the same place, can show another's.
  const labelled = ({ checked }: Panel): boolean => !sharing.some((other) => (key === 'x'
    ? other.row > checked.row && other.column === checked.column && other.lastColumn === checked.lastColumn
    : other.column < checked.column && other.row === checked.row && other.lastRow === checked.lastRow));
  const first = sharing[0]!;
  const axis = first.chart[key];
  const extents = members.flatMap(({ checked, plot }) => inPanel(checked, () => {
    const extent = plot!.extent(key);
    // An end that one panel fixes holds for the data of every other, so the panel whose data pass it is named.
    if (extent && axis.type !== 'band') assertWithin(axis, extent);
    return extent ?? [];
  }));
  return {
    key,
    // Ticks are chosen for the shortest of the axes, so that their labels fit on all of them.
    scale: axis.type === 'band' ? undefined : inPanel(first, () => scaleOf(axis, extents.length > 0 ? [Math.min(...extents), Math.max(...extents)] : emptyExtent(axis), Math.min(...members.map(length)))),
    reach: furthest([evenly(0), ...members.map((member) => member.plot!.reach(localBox(boxOf(member))))]),
    members: new Map(members.map((member) => [member.checked, labelled(member)])),
  };
}
