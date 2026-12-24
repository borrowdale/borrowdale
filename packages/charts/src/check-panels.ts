// Reads the spec of a figure of several charts: the grid, and each panel's place and chart.
import type { SketchStyle } from '@borrowdale/core';
import type { Font } from '@borrowdale/text';
import { BASE_KEYS, checkStyle, readChartBase, type CheckedChartBase } from './chart-base.js';
import { MAX_WEIGHT, MIN_WEIGHT } from './check-axis.js';
import { inPanel, type PanelSource } from './panel-errors.js';
import { MAX_DIMENSIONS } from './parallel-series.js';
import { assertSameWeights, assertTitledScales, checkShare, groupsOf, PLAIN_COLORS, shareColors, shareOptions, type Share } from './panel-sharing.js';
import { fail, fields, integer, list, number, show, text, type Fields } from './read.js';
import type { PanelsSpec } from './types.js';
import { checkContents, CONTENT_KEYS, pointCounter, type CheckedChart, type ReservePoints } from './validate.js';

/** The most panels a figure may have, and so the most rows and columns. */
const MAX_PANELS = 100;
const MAX_GAP = 1_000;
const DEFAULT_GAP = 12;
// The categories and ticks that the axes of a figure's panels may have in all. Measuring their labels is work that
// no other limit sees: measured, 12,000 of 100 characters take about 0.8 s. A chart with x and y axes can have 3,000,
// and one of parallel axes 12,000, more than a figure takes.
const MAX_LABELS = 10_000;
// The nodes that the networks of a figure may have in all. Their layout is work that no other limit sees: measured,
// at most 0.7 ms a node however they are joined, so about 5 s for 7,500. A chart has one network, of at most 300.
const MAX_NETWORK_NODES = 7_500;

const PANEL_KEYS = ['column', 'row', 'columnSpan', 'rowSpan', 'title', 'legend', 'style'] as const;
/** What a chart sets and a panel may not. */
const FIGURE_KEYS = ['width', 'height', 'seed', 'fontSize'] as const;

/** The first and the last of the columns, or of the rows, that a panel takes. */
interface Span {
  first: number;
  last: number;
}

/** The two ways across a grid: its columns lie along x, and its rows along y. */
export type GridAxis = 'x' | 'y';

/** A panel's place in the grid: its columns and its rows. */
export type Place = Record<GridAxis, Span>;

/** What the spec calls the tracks along each axis. */
export const TRACK_NAMES = { x: { one: 'column', many: 'columns' }, y: { one: 'row', many: 'rows' } } as const;

/** What a panel's chart shows, not yet checked. */
type GivenContents = Partial<Record<(typeof CONTENT_KEYS)[number], unknown>>;

/** A panel as the spec gives it: its place is checked, its chart is not yet. */
export interface GivenPanel extends PanelSource {
  at: Place;
  title: string | undefined;
  /** Whether the legend lists its names. */
  namesInLegend: boolean;
  style: SketchStyle;
  chart: GivenContents;
}

export interface CheckedPanel extends Omit<GivenPanel, 'chart'> {
  chart: CheckedChart;
}

/** An axis with one scale in several panels, by their places in `panels`. */
export interface SharedAxis {
  key: GridAxis;
  members: number[];
}

export interface CheckedPanels extends CheckedChartBase {
  /** The share of the plots' room that each column, along x, and each row, along y, takes. */
  shares: Record<GridAxis, number[]>;
  gap: number;
  panels: CheckedPanel[];
  /** The axes that several panels share. */
  shared: SharedAxis[];
}

/** `checkChart` for a figure of several charts: every error inside a panel names the panel first. */
export function checkPanels(spec: PanelsSpec, font: Font): CheckedPanels {
  const r = fields('', spec);
  r.allow([...BASE_KEYS, 'columns', 'rows', 'gap', 'share', 'panels']);
  const base = readChartBase(r, font);
  const share = r.optional('share', checkShare) ?? { x: undefined, y: undefined, color: undefined };
  const gap = r.optional('gap', number(0, MAX_GAP)) ?? DEFAULT_GAP;
  const given = r.required('panels', list(1, MAX_PANELS, (path, raw) => readPanel(path, raw, base)));
  const shares = { x: readShares(r, 'x', given), y: readShares(r, 'y', given) };
  assertApart(given);
  const shared = groupsOf(given, share);
  assertFewLabels(given);
  shared.forEach(({ key, members }) => shareOptions(key, members.map((i) => given[i]!)));
  // Again with the ticks that panels now have from each other, before each chart reads its own.
  assertFewLabels(given);
  const reserve = pointCounter('bring the figure to');
  const countNodes = figureCounter(MAX_NETWORK_NODES, 'nodes of networks');
  const alone = given.map((panel): CheckedPanel => {
    const chart = checkPanelChart(panel, base, reserve, share);
    countNodes(`${panel.path}.series`, networkNodesIn(chart));
    return { ...panel, chart };
  });
  const panels = share.color ? shareColors(given, alone) : alone;
  if (base.legend !== 'none') assertTitledScales(panels);
  shared.forEach(({ key, members }) => assertSameWeights(key, members.map((i) => panels[i]!)));
  return { ...base, shares, gap, panels, shared };
}

/** Reads a panel: its place, title and style. What its chart shows is only copied. */
function readPanel(path: string, raw: unknown, base: CheckedChartBase): GivenPanel {
  const r = fields(path, raw);
  const set = FIGURE_KEYS.find((key) => r.has(key));
  if (set) fail(`${path}.${set}`, `is not allowed: ${set} is an option of the figure, not of a panel`);
  r.allow([...PANEL_KEYS, ...CONTENT_KEYS]);
  const span = (one: 'column' | 'row'): Span => {
    const first = r.optional(one, integer(0, MAX_PANELS - 1)) ?? 0;
    return { first, last: first + (r.optional(`${one}Span`, integer(1, MAX_PANELS)) ?? 1) - 1 };
  };
  const at = { x: span('column'), y: span('row') };
  const legend = r.optional('legend', (legendPath, value) => (value === 'none' ? value : fail(legendPath, `must be "none" or left out, got ${show(value)}: the figure has one legend`)));
  const chart: GivenContents = Object.fromEntries(CONTENT_KEYS.map((key) => [key, r.optional(key, (_path, value) => value)]));
  const origins = new Map<string, string>();
  // The figure's style lies under the panel's.
  const own = r.optional('style', checkStyle) ?? {};
  for (const key of Object.keys(base.style)) {
    if (!(key in own)) origins.set(`style.${key}`, `style.${key}`);
  }
  return { path, at, style: { ...base.style, ...own }, title: r.optional('title', text()), namesInLegend: legend === undefined, chart, origins, figure: base };
}

/** The shares of the columns or rows: those given, which must be enough for every panel, or equal ones for as many as the panels take. */
function readShares(r: Fields, key: GridAxis, panels: readonly GivenPanel[]): number[] {
  const { one, many } = TRACK_NAMES[key];
  const given = r.optional(many, list(1, MAX_PANELS, number(MIN_WEIGHT, MAX_WEIGHT)));
  const most = given?.length ?? MAX_PANELS;
  const past = panels.find(({ at }) => at[key].last >= most);
  if (past) {
    const { first, last } = past.at[key];
    // A panel that starts inside the grid leaves it through its span: its column or row may not be in the spec.
    const option = first < most ? `${one}Span` : one;
    fail(`${past.path}.${option}`, `takes it to ${one} ${last}, past ${one} ${most - 1}, the last ${given ? `in ${many}` : 'a figure can have'}`);
  }
  return given ?? Array<number>(Math.max(...panels.map(({ at }) => at[key].last)) + 1).fill(1);
}

/** Fails for a panel in a cell that another takes. */
function assertApart(panels: readonly GivenPanel[]): void {
  panels.forEach(({ path, at }, i) => {
    const other = panels.slice(0, i).find((one) => overlap(one.at.x, at.x) && overlap(one.at.y, at.y));
    if (other) fail(path, `takes column ${Math.max(at.x.first, other.at.x.first)}, row ${Math.max(at.y.first, other.at.y.first)}, which ${other.path} takes too`);
  });
}

const overlap = (a: Span, b: Span): boolean => a.first <= b.last && b.first <= a.last;

export const sameSpan = (a: Span, b: Span): boolean => a.first === b.first && a.last === b.last;

function checkPanelChart(panel: GivenPanel, base: CheckedChartBase, reserve: ReservePoints, share: Share): CheckedChart {
  const own = { ...base, title: undefined, legend: undefined, seed: seedOf(panel.at, base.seed), style: panel.style };
  // The options of colours that all panels share may not suit the values of this one alone, so they wait for those of the others.
  const chart = share.color && panel.chart.colorAxis !== undefined ? { ...panel.chart, colorAxis: PLAIN_COLORS } : panel.chart;
  return inPanel(panel, () => checkContents(fields('', chart), own, reserve));
}

/** The seed of a panel's strokes: the figure's in the first cell, and one by its place in any other, so that no two panels wobble alike. */
function seedOf({ x: { first: column }, y: { first: row } }: Place, seed: string): string {
  return column === 0 && row === 0 ? seed : `${seed}|${column}|${row}`;
}

/** Counts something over the panels of a figure, and fails at the place that passes the most it may have. */
function figureCounter(most: number, what: string): (path: string, count: number) => void {
  let total = 0;
  return (path, count) => {
    total += count;
    if (total > most) fail(path, `bring the figure to at least ${total} ${what}, more than the ${most} it may have`);
  };
}

/** Counts the categories and ticks of the panels' axes. */
export const labelCounter = () => figureCounter(MAX_LABELS, 'categories and ticks');

/** How many nodes the network of a chart has: none in a chart of another kind. */
function networkNodesIn(chart: CheckedChart): number {
  return chart.system === 'graph' ? chart.series.reduce((sum, { display, nodes }) => sum + (display === 'network' ? nodes.length : 0), 0) : 0;
}

/** Counts the categories and ticks that the spec lists, before they are read: to read one is to measure it. Those that a `step` makes on x and y axes are counted as they are laid out. */
function assertFewLabels(panels: readonly GivenPanel[]): void {
  const count = labelCounter();
  for (const { path, chart } of panels) count(`${path}.axes`, listedOn(chart.axes));
}

/** How many categories and ticks the axes of a chart list, in any coordinate system. What is wrong with an axis is found as it is read. */
function listedOn(axes: unknown): number {
  if (typeof axes !== 'object' || axes === null) return 0;
  // The axes of a parallel chart are an array.
  const each = Object.values(axes).flatMap((axis: unknown) => (Array.isArray(axis) ? axis.slice(0, MAX_DIMENSIONS) : [axis])) as (Partial<Record<string, unknown>> | null | undefined)[];
  const lists = each.flatMap((axis) => [axis?.categories, axis?.ticks]);
  return lists.reduce<number>((sum, listed) => sum + (Array.isArray(listed) ? listed.length : 0), 0);
}
