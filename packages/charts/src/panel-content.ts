// Draws what a panel or an inset of a figure shows, a chart or a finished drawing, into its box.
import { toSeed } from '@borrowdale/core';
import { fitPlot, type Asked, type FittedPlot } from './cartesian-fit.js';
import { drawPlot, placeChart, type PlacedChart } from './cartesian.js';
import type { CheckedPanels, NamedDrawing, PanelChart } from './check-panels.js';
import { once, visibleIn, type Visible } from './covered.js';
import type { Drawing } from './drawing.js';
import { aChart, GAP, hasRoom, PAD, type Rect } from './frame.js';
import { layoutSystem, type PaintedEntry } from './layout.js';
import { inPanel } from './panel-errors.js';
import type { PanelDrawing } from './panel-spec.js';
import { fail, InvalidChartError, show } from './read.js';
import type { ChartLayout, ChartNode } from './types.js';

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

type Group = Extract<ChartNode, { kind: 'group' }>;

/** What a panel or an inset shows, laid out: its nodes, moved to their place in the figure, and its plot, counted from the corner of the group. */
interface PlacedContent {
  group: Group;
  plot: Rect;
}

/** Lays out what a panel or an inset shows in a box of the figure. */
type PlaceIn = (box: Rect, asked: Asked) => PlacedContent;

/** What a panel or an inset shows, ready to be drawn. */
export interface Content {
  /** The place of the panel or the inset in the spec. */
  path: string;
  title: string | undefined;
  /** The height of its title, with the gap under it. */
  head: number;
  /** Whether it is a finished drawing, whose data the figure cannot tell from the rest of it. */
  finished: boolean;
  /** Its chart, when that is drawn on a plot with x and y axes. */
  onAxes: { panel: PanelChart; placed: PlacedChart } | undefined;
  placeIn: PlaceIn;
}

/** What is drawn of a panel or an inset. */
export interface DrawnContent extends PlacedContent, Pick<Content, 'path' | 'finished'> {
  /** What of it an inset may not cover unasked, its title among it. */
  visible: () => readonly Visible[];
}

/** Gets what a panel or an inset shows ready to be drawn. Whether that is a chart or a finished drawing is decided here. */
export function stageContent(stage: Stage, shows: PanelChart | NamedDrawing): Content {
  const { path, title } = shows;
  const titled = { path, title, head: title === undefined ? 0 : stage.drawing.lineHeight() + GAP };
  if ('drawing' in shows) return { ...titled, finished: true, onAxes: undefined, placeIn: drawingPlacer(stage, shows) };
  const { chart } = shows;
  const drawing = stage.drawing.beside(chart);
  const placed = chart.system === 'cartesian' ? inPanel(shows, () => placeChart(drawing, chart)) : undefined;
  return { ...titled, finished: false, onAxes: placed && { panel: shows, placed }, placeIn: chartPlacer(stage, shows, drawing, placed) };
}

/** How many categories and ticks the axes of a fitted plot show. */
export const labelsOn = ({ guides }: Pick<FittedPlot, 'guides'>): number => guides.reduce((sum, { labels }) => sum + labels.length, 0);

/** Draws what a panel or an inset shows into `box`, under its title, and nothing of it outside `within`, where that is given. */
export function drawContent({ drawing }: Stage, { path, title, head, finished, placeIn }: Content, box: Rect, asked: Asked, within?: Rect): DrawnContent {
  const { group, plot } = placeIn(box, asked);
  const shown: ChartNode[] = [group];
  if (title !== undefined) {
    const at = { x: group.x + (plot.left + plot.right) / 2, y: box.top - head, anchor: 'middle' as const, baseline: 'top' as const };
    shown.unshift(drawing.text(drawing.fit(title, plot.right - plot.left, `${path}.title`), at));
  }
  const nodes = within ? [drawing.clip(within.left, within.top, hundredths(within.right - within.left), hundredths(within.bottom - within.top), shown)] : shown;
  drawing.push(...nodes);
  return { path, finished, group, plot, visible: once(() => visibleIn(nodes, drawing.noted, drawing.covering)) };
}

export const hundredths = (value: number): number => Math.round(value * 100) / 100;

/**
 * A chart is laid out as a chart of its own is, padding included, and then moved to its place: by hundredths of
 * a unit, as places are written, with the rest kept inside, so that panels moved differently still line up.
 */
const chartPlacer = ({ names, countLabels }: Stage, panel: PanelChart, drawing: Drawing, placed: PlacedChart | undefined): PlaceIn => (box, asked) => {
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
  return { group: { kind: 'group', x, y, nodes: drawing.nodes }, plot };
};

/**
 * A finished drawing takes the room that a plot has there: the box without what the charts in its row and column keep
 * beside their plots. It has the padding of a chart of its own around that, so that a map which fills it lines up with the plots.
 */
const drawingPlacer = (stage: Stage, named: NamedDrawing): PlaceIn => (box, { least }) => {
  const room: Rect = { left: box.left + least.left, top: box.top + least.top, right: box.right - least.right, bottom: box.bottom - least.bottom };
  const { figure } = stage;
  if (!hasRoom(room)) fail(named.path, `cannot be drawn: ${aChart(figure.width, figure.height, 'figure')} leaves no room for the drawing ${show(named.drawing)}`);
  const width = hundredths(room.right - room.left + 2 * PAD);
  const height = hundredths(room.bottom - room.top + 2 * PAD);
  const layout = finishedDrawing(stage, named, width, height);
  stage.drawing.adopt(layout);
  return {
    group: { kind: 'group', x: hundredths(room.left - PAD), y: hundredths(room.top - PAD), nodes: layout.nodes },
    plot: { left: PAD, top: PAD, right: width - PAD, bottom: height - PAD },
  };
};

/** Has the caller draw a finished drawing. A layout of another size cannot be scaled to fit: its strokes and text would change with it. */
function finishedDrawing({ figure: { font, fontSize }, drawings }: Stage, { path, drawing: name, seed }: NamedDrawing, width: number, height: number): ChartLayout {
  const draw = drawings.get(name);
  if (typeof draw !== 'function') throw new Error(`The drawing ${show(name)} must be a function that returns a layout, got ${show(draw)}`);
  const layout = inDrawing(`${path}.drawing`, name, () => draw({ width, height, fontSize, seed: toSeed(seed) }));
  if (!isLayout(layout)) {
    throw new Error(`The function of the drawing ${show(name)} must return a layout, as layoutChart and layoutMap do, got ${show(layout)}`);
  }
  if (layout.width !== width || layout.height !== height) {
    throw new Error(`The drawing ${show(name)} must be ${width} × ${height} units, as it is asked for, got ${layout.width} × ${layout.height}`);
  }
  if (layout.family !== font.family) {
    throw new Error(`The drawing ${show(name)} must be in the font of the figure, ${show(font.family)}, got ${show(layout.family)}`);
  }
  return layout;
}

/** Whether a function gave a layout: one written in JavaScript can return nothing, or a promise. */
const isLayout = (given: Partial<ChartLayout> | undefined): boolean => [given?.nodes, given?.labels, given?.missing].every(Array.isArray);

/** Runs the caller's function for a drawing. An error in the spec of a drawing names a place in that spec, which the figure's does not have. */
function inDrawing(path: string, name: string, draw: () => ChartLayout): ChartLayout {
  try {
    return draw();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    return fail(path, `is ${show(name)}, which cannot be drawn: ${error.path === '' ? '' : `${error.path} `}${error.problem}`);
  }
}
