// Draws what a panel or an inset of a figure shows, a chart or a finished drawing, into its box.
import { toSeed } from '@borrowdale/core';
import { fitPlot, type Asked, type FittedPlot } from './cartesian-fit.js';
import { drawPlot, placeChart, type PlacedChart } from './cartesian.js';
import type { CheckedPanels, NamedDrawing, PanelChart } from './check-panels.js';
import type { Drawing } from './drawing.js';
import { GAP, PAD, type Rect } from './frame.js';
import { layoutSystem, type PaintedEntry } from './layout.js';
import { inPanel } from './panel-errors.js';
import { fail, InvalidChartError, show } from './read.js';
import type { ChartLayout, ChartNode, PanelDrawing } from './types.js';

/** A figure being drawn. */
export interface Stage {
  figure: CheckedPanels;
  drawing: Drawing;
  /** The entries of each chart, painted. */
  names: ReadonlyMap<PanelChart, PaintedEntry[]>;
  /** The finished drawings that the caller has. */
  drawings: ReadonlyMap<string, PanelDrawing>;
  /** Counts the categories and ticks of the charts drawn so far, at the place of the next. */
  countLabels: (path: string, count: number) => void;
}

/** A chart of a figure, in a drawing of its own. */
interface StagedChart {
  panel: PanelChart;
  drawing: Drawing;
  /** The chart with its series placed, when it has x and y axes. */
  placed: PlacedChart | undefined;
}

/** What a panel or an inset shows, ready to be drawn. */
export interface Content {
  shows: StagedChart | NamedDrawing;
  title: string | undefined;
  /** The place of the panel or the inset in the spec. */
  path: string;
  /** The height of its title, with the gap under it. */
  head: number;
}

type Group = Extract<ChartNode, { kind: 'group' }>;

/** What a panel or an inset shows, laid out: its nodes, moved to their place in the figure, and its plot, counted from the corner of the group. */
interface PlacedContent {
  group: Group;
  plot: Rect;
  /** The nodes that the chart notes, by what they are called: a finished drawing has none. */
  noted: ReadonlyMap<ChartNode, string>;
}

/** What is drawn of a panel or an inset. */
export interface DrawnContent extends PlacedContent {
  /** What the figure holds of it: its title, if it has one, and its group. */
  nodes: readonly ChartNode[];
}

export function stageContent({ drawing }: Stage, content: PanelChart | NamedDrawing): Content {
  const { path, title } = content;
  return { shows: 'drawing' in content ? content : stageChart(drawing.beside(content.chart), content), path, title, head: title === undefined ? 0 : drawing.lineHeight() + GAP };
}

function stageChart(drawing: Drawing, panel: PanelChart): StagedChart {
  const { chart } = panel;
  return { panel, drawing, placed: chart.system === 'cartesian' ? inPanel(panel, () => placeChart(drawing, chart)) : undefined };
}

/** How many categories and ticks the axes of a fitted plot show. */
export const labelsOn = ({ guides }: Pick<FittedPlot, 'guides'>): number => guides.reduce((sum, { labels }) => sum + labels.length, 0);

/** The chart of a panel, when it has x and y axes. */
export function chartOnAxes({ shows }: Content): { panel: PanelChart; placed: PlacedChart } | undefined {
  return 'placed' in shows && shows.placed ? { panel: shows.panel, placed: shows.placed } : undefined;
}

/** Draws what a panel or an inset shows into `box`, under its title. */
export function drawContent(stage: Stage, { shows, title, path, head }: Content, box: Rect, asked: Asked): DrawnContent {
  const { drawing } = stage;
  const placed = 'placed' in shows ? drawChart(stage, shows, box, asked) : placeDrawing(stage, shows, box, asked);
  const { group, plot } = placed;
  const nodes: ChartNode[] = [group];
  if (title !== undefined) {
    const at = { x: group.x + (plot.left + plot.right) / 2, y: box.top - head, anchor: 'middle' as const, baseline: 'top' as const };
    nodes.unshift(drawing.text(drawing.fit(title, plot.right - plot.left, `${path}.title`), at));
  }
  drawing.push(...nodes);
  return { ...placed, nodes };
}

export const hundredths = (value: number): number => Math.round(value * 100) / 100;

/**
 * A chart is laid out as a chart of its own is, padding included, and then moved to its place: by hundredths of
 * a unit, as places are written, with the rest kept inside, so that panels moved differently still line up.
 */
function drawChart({ names, countLabels }: Stage, { panel, drawing, placed }: StagedChart, box: Rect, asked: Asked): PlacedContent {
  const [x, y] = [hundredths(box.left - PAD), hundredths(box.top - PAD)];
  const inside: Rect = { left: box.left - x, top: box.top - y, right: box.right - x, bottom: box.bottom - y };
  const entries = names.get(panel)!;
  const plot = inPanel(panel, () => {
    if (!placed) {
      layoutSystem(drawing, panel.chart, inside, entries);
      return inside;
    }
    const fitted = fitPlot(placed, inside, asked);
    countLabels(`${panel.path}.axes`, labelsOn(fitted));
    drawPlot(placed, fitted, entries.map(({ paint }) => paint));
    return fitted.plot;
  });
  return { group: { kind: 'group', x, y, nodes: drawing.nodes }, plot, noted: drawing.noted };
}

/**
 * A finished drawing takes the room that a plot has there: the box without what the charts in its row and column keep
 * beside their plots. It has the padding of a chart of its own around that, so that its frame lines up with the plots.
 */
function placeDrawing(stage: Stage, named: NamedDrawing, box: Rect, { least }: Asked): PlacedContent {
  const [left, top] = [box.left + least.left, box.top + least.top];
  const width = hundredths(box.right - least.right - left + 2 * PAD);
  const height = hundredths(box.bottom - least.bottom - top + 2 * PAD);
  const layout = finishedDrawing(stage, named, width, height);
  stage.drawing.adopt(layout);
  return {
    group: { kind: 'group', x: hundredths(left - PAD), y: hundredths(top - PAD), nodes: layout.nodes },
    plot: { left: PAD, top: PAD, right: width - PAD, bottom: height - PAD },
    noted: new Map(),
  };
}

/** Has the caller draw a finished drawing. A layout of another size cannot be scaled to fit: its strokes and text would change with it. */
function finishedDrawing({ figure: { font, fontSize }, drawings }: Stage, { path, drawing: name, seed }: NamedDrawing, width: number, height: number): ChartLayout {
  const layout = inDrawing(`${path}.drawing`, name, () => drawings.get(name)!({ width, height, fontSize, seed: toSeed(seed) }));
  if (layout.width !== width || layout.height !== height) {
    throw new Error(`The drawing ${show(name)} must be ${width} × ${height} units, as it is asked for, got ${layout.width} × ${layout.height}`);
  }
  if (layout.family !== font.family) {
    throw new Error(`The drawing ${show(name)} must be in the font of the figure, ${show(font.family)}, got ${show(layout.family)}`);
  }
  return layout;
}

/** Runs the caller's function for a drawing. An error in the spec of a drawing names a place in that spec, which the figure's does not have. */
function inDrawing(path: string, name: string, draw: () => ChartLayout): ChartLayout {
  try {
    return draw();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    return fail(path, `is ${show(name)}, which cannot be drawn: ${error.path === '' ? '' : `${error.path} `}${error.problem}`);
  }
}
