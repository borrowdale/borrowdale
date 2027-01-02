// Reads the spec of a figure of several charts: the grid, and each panel's place and what it shows.
import type { SketchStyle } from '@borrowdale/core';
import type { Font } from '@borrowdale/text';
import { BASE_KEYS, checkStyle, readChartBase, type CheckedChartBase } from './chart-base.js';
import { MAX_NAME, MAX_WEIGHT, MIN_WEIGHT } from './check-axis.js';
import { SIDES, type Rect } from './frame.js';
import { inPanel, type PanelSource } from './panel-errors.js';
import { MAX_DIMENSIONS } from './parallel-series.js';
import { assertSameWeights, assertTitledScales, checkShare, groupsOf, PLAIN_COLORS, shareColors, shareOptions, type Share } from './panel-sharing.js';
import { fail, fields, integer, list, number, oneOf, shortText, show, text, type Fields } from './read.js';
import type { PanelDrawing, PanelsSpec } from './panel-spec.js';
import { checkContents, CONTENT_KEYS, pointCounter, type CheckedChart, type ReservePoints } from './validate.js';

/** The most panels a figure may have, insets counted, and so the most rows and columns. */
const MAX_PANELS = 100;
const MAX_GAP = 1_000;
const DEFAULT_GAP = 12;
// The share of the plot that an inset keeps free on a side that the spec leaves out.
const DEFAULT_FREE = 0.03;
// The categories and ticks that the axes of a figure's panels may have in all. Measuring their labels is work that
// no other limit sees: measured, 12,000 of 100 characters take about 0.8 s. A chart with x and y axes can have 3,000,
// and one of parallel axes 12,000, more than a figure takes.
const MAX_LABELS = 10_000;
// The nodes that the networks of a figure may have in all. Their layout is work that no other limit sees: measured,
// at most 0.7 ms a node however they are joined, so about 5 s for 7,500. A chart has one network, of at most 300.
const MAX_NETWORK_NODES = 7_500;

const PLACE_KEYS = ['column', 'row', 'columnSpan', 'rowSpan'] as const;
/** What a chart in a figure has beside its title. A finished drawing brings its own. */
const CHART_KEYS = [...CONTENT_KEYS, 'legend', 'style'] as const;
/** What a panel and an inset have in common. */
const PART_OPTIONS = ['title', 'drawing', ...CHART_KEYS] as const;
/** What a chart sets, and a panel or an inset may not. */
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

/** What a panel or an inset has, whatever it shows. */
interface PanelPart {
  /** The place of the panel or the inset in the spec. */
  path: string;
  /** Whether it stands on a panel. */
  inset: boolean;
  title: string | undefined;
  /** The seed of its strokes: the figure's in the first cell, and one by its place anywhere else, so that no two of them wobble alike. */
  seed: string;
}

/** A chart of a figure as the spec gives it: not yet checked. */
export interface GivenChart extends PanelPart, PanelSource {
  /** Whether the legend lists its names. */
  namesInLegend: boolean;
  style: SketchStyle;
  chart: GivenContents;
}

export interface PanelChart extends Omit<GivenChart, 'chart'> {
  chart: CheckedChart;
}

/** A finished drawing of a figure, by its name in the caller's `drawings`. */
export interface NamedDrawing extends PanelPart {
  drawing: string;
}

interface InsetOf<Chart> {
  /** The share of its host's plot that it keeps free on each side. */
  free: Rect;
  /** Whether it may hide what its host shows, where the spec says so. */
  covered: 'refuse' | 'hide' | undefined;
  shows: Chart | NamedDrawing;
}

interface PanelOf<Chart> {
  at: Place;
  shows: Chart | NamedDrawing;
  insets: InsetOf<Chart>[];
}

/** A panel as the spec gives it: its place is checked, its chart and those of its insets are not yet. */
export type GivenPanel = PanelOf<GivenChart>;
export type CheckedPanel = PanelOf<PanelChart>;
export type CheckedInset = InsetOf<PanelChart>;

/** An axis with one scale in several panels, by their places in `panels`. Only charts have axes, so none of them shows a finished drawing. */
export interface SharedAxis {
  key: GridAxis;
  members: number[];
}

export interface CheckedPanels extends CheckedChartBase {
  /** The share of the plots' room that each column, along x, and each row, along y, takes. */
  shares: Record<GridAxis, number[]>;
  gap: number;
  panels: CheckedPanel[];
  /** The charts of the figure, in the order in which their names take colours: those of the insets last, so that an inset changes no other colour. */
  charts: PanelChart[];
  /** The axes that several panels share. */
  shared: SharedAxis[];
}

/** `checkChart` for a figure of several charts: every error inside a panel names the panel first. */
export function checkPanels(spec: PanelsSpec, font: Font, drawings: ReadonlyMap<string, PanelDrawing>): CheckedPanels {
  const r = fields('', spec);
  r.allow([...BASE_KEYS, 'columns', 'rows', 'gap', 'share', 'panels']);
  const base = readChartBase(r, font);
  const share = r.optional('share', checkShare) ?? { x: undefined, y: undefined, color: undefined };
  const gap = r.optional('gap', number(0, MAX_GAP)) ?? DEFAULT_GAP;
  // Counted before they are read: to read a title is to measure it.
  const count = figureCounter(MAX_PANELS, 'panels and insets');
  const given = r.required('panels', list(1, MAX_PANELS, (path, raw) => readPanel(path, raw, base, count), (panels) => count('panels', panels)));
  const shares = { x: readShares(r, 'x', given), y: readShares(r, 'y', given) };
  assertApart(given);
  const shown = [...given, ...given.flatMap(({ insets }) => insets)].map(({ shows }) => shows);
  assertDrawings(shown.filter((one) => 'drawing' in one), drawings);
  const givenCharts = shown.filter((one) => 'chart' in one);
  const shared = groupsOf(given, share);
  assertFewLabels(givenCharts);
  shared.forEach(({ key, members }) => shareOptions(key, chartsAt(given, members)));
  // Again with the ticks that panels now have from each other, before each chart reads its own.
  assertFewLabels(givenCharts);
  const reserve = pointCounter('bring the figure to');
  const countNodes = figureCounter(MAX_NETWORK_NODES, 'nodes of networks');
  const alone = givenCharts.map((panel): PanelChart => {
    const chart = checkPanelChart(panel, base, reserve, share);
    countNodes(`${panel.path}.series`, networkNodesIn(chart));
    return { ...panel, chart };
  });
  const charts = share.color ? shareColors(givenCharts, alone) : alone;
  if (base.legend !== 'none') assertTitledScales(charts);
  const chartOf = new Map(givenCharts.map((chart, i) => [chart, charts[i]!]));
  const checked = (shows: GivenChart | NamedDrawing) => ('drawing' in shows ? shows : chartOf.get(shows)!);
  const panels = given.map(({ at, shows, insets }): CheckedPanel =>
    ({ at, shows: checked(shows), insets: insets.map((inset) => ({ ...inset, shows: checked(inset.shows) })) }));
  shared.forEach(({ key, members }) => assertSameWeights(key, chartsAt(panels, members)));
  return { ...base, shares, gap, panels, charts, shared };
}

/** The charts of panels that share an axis. */
function chartsAt<T extends GivenChart | PanelChart>(panels: readonly { shows: T | NamedDrawing }[], members: SharedAxis['members']): T[] {
  return members.map((i) => {
    const { shows } = panels[i]!;
    if ('drawing' in shows) throw new Error(`${shows.path} shares an axis, but shows a finished drawing`);
    return shows;
  });
}

/** The fields of a panel or an inset, which has these keys beside those of what it shows. */
function partOf(path: string, raw: unknown, what: 'a panel' | 'an inset', keys: readonly string[]): Fields {
  const r = fields(path, raw);
  const set = FIGURE_KEYS.find((key) => r.has(key));
  if (set) fail(`${path}.${set}`, `is not allowed: ${set} is an option of the figure, not of ${what}`);
  r.allow([...keys, ...PART_OPTIONS]);
  return r;
}

/** Reads a panel: its place, what it shows, and its insets. */
function readPanel(path: string, raw: unknown, base: CheckedChartBase, count: FigureCounter): GivenPanel {
  const r = partOf(path, raw, 'a panel', [...PLACE_KEYS, 'insets']);
  const span = (one: 'column' | 'row'): Span => {
    const first = r.optional(one, integer(0, MAX_PANELS - 1)) ?? 0;
    return { first, last: first + (r.optional(`${one}Span`, integer(1, MAX_PANELS)) ?? 1) - 1 };
  };
  const at = { x: span('column'), y: span('row') };
  const seed = seedOf(at, base.seed);
  const insets = r.optional('insets', list(0, MAX_PANELS, (place, inset, i) => readInset(place, inset, base, `${seed}|inset|${i}`), (insets) => count(`${path}.insets`, insets))) ?? [];
  return { at, shows: readContent(r, path, false, base, seed), insets };
}

/** Reads an inset: where it stands on its host, and what it shows. */
function readInset(path: string, raw: unknown, base: CheckedChartBase, seed: string): InsetOf<GivenChart> {
  const r = partOf(path, raw, 'an inset', [...SIDES, 'covered']);
  const side = (key: keyof Rect) => r.optional(key, number(0, 1)) ?? DEFAULT_FREE;
  const free: Rect = { left: side('left'), top: side('top'), right: side('right'), bottom: side('bottom') };
  for (const [what, one, other] of [['width', 'left', 'right'], ['height', 'top', 'bottom']] as const) {
    if (free[one] + free[other] >= 1) fail(path, `has no ${what}: ${one}, ${free[one]}, and ${other}, ${free[other]}, must add up to less than 1`);
  }
  return { free, covered: r.optional('covered', oneOf(['refuse', 'hide'])), shows: readContent(r, path, true, base, seed) };
}

/** Reads what a panel or an inset shows, and its title and style. What a chart holds is only copied. */
function readContent(r: Fields, path: string, inset: boolean, base: CheckedChartBase, seed: string): GivenChart | NamedDrawing {
  const part: PanelPart = { path, inset, title: r.optional('title', text()), seed };
  const drawing = r.optional('drawing', shortText(MAX_NAME));
  if (drawing !== undefined) {
    const own = CHART_KEYS.find((key) => r.has(key));
    if (own) fail(`${path}.${own}`, 'is not allowed beside drawing: a finished drawing brings its own');
    return { ...part, drawing };
  }
  const legend = r.optional('legend', (legendPath, value) => (value === 'none' ? value : fail(legendPath, `must be "none" or left out, got ${show(value)}: the figure has one legend`)));
  const chart: GivenContents = Object.fromEntries(CONTENT_KEYS.map((key) => [key, r.optional(key, (_path, value) => value)]));
  const origins = new Map<string, string>();
  // The figure's style lies under the panel's.
  const own = r.optional('style', checkStyle) ?? {};
  for (const key of Object.keys(base.style)) {
    if (!(key in own)) origins.set(`style.${key}`, `style.${key}`);
  }
  return { ...part, style: { ...base.style, ...own }, namesInLegend: legend === undefined, chart, origins, figure: base };
}

/** Fails for a drawing that the caller does not have, and for one named twice: each is drawn once, so that a spec cannot multiply the caller's work. */
function assertDrawings(named: readonly NamedDrawing[], drawings: ReadonlyMap<string, PanelDrawing>): void {
  named.forEach(({ path, drawing }, i) => {
    if (!drawings.has(drawing)) fail(`${path}.drawing`, `is ${show(drawing)}, which is not in the drawings that layoutPanels was given`);
    const other = named.slice(0, i).find((one) => one.drawing === drawing);
    if (other) fail(`${path}.drawing`, `is ${show(drawing)}, as ${other.path}.drawing is: each drawing stands in one place`);
  });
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
    fail(`${past.shows.path}.${option}`, `takes it to ${one} ${last}, past ${one} ${most - 1}, the last ${given ? `in ${many}` : 'a figure can have'}`);
  }
  return given ?? Array<number>(Math.max(...panels.map(({ at }) => at[key].last)) + 1).fill(1);
}

/** Fails for a panel in a cell that another takes. */
function assertApart(panels: readonly GivenPanel[]): void {
  panels.forEach(({ shows, at }, i) => {
    const other = panels.slice(0, i).find((one) => overlap(one.at.x, at.x) && overlap(one.at.y, at.y));
    if (other) fail(shows.path, `takes column ${Math.max(at.x.first, other.at.x.first)}, row ${Math.max(at.y.first, other.at.y.first)}, which ${other.shows.path} takes too`);
  });
}

const overlap = (a: Span, b: Span): boolean => a.first <= b.last && b.first <= a.last;

export const sameSpan = (a: Span, b: Span): boolean => a.first === b.first && a.last === b.last;

function checkPanelChart(panel: GivenChart, base: CheckedChartBase, reserve: ReservePoints, share: Share): CheckedChart {
  const own = { ...base, title: undefined, legend: undefined, seed: panel.seed, style: panel.style };
  // The options of colours that all panels share may not suit the values of this one alone, so they wait for those of the others.
  const chart = share.color && panel.chart.colorAxis !== undefined ? { ...panel.chart, colorAxis: PLAIN_COLORS } : panel.chart;
  return inPanel(panel, () => checkContents(fields('', chart), own, reserve));
}

function seedOf({ x: { first: column }, y: { first: row } }: Place, seed: string): string {
  return column === 0 && row === 0 ? seed : `${seed}|${column}|${row}`;
}

/** Counts something over the panels of a figure, and fails at the place that passes the most it may have. */
type FigureCounter = (path: string, count: number) => void;

function figureCounter(most: number, what: string): FigureCounter {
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

/** Counts the categories and ticks that the spec lists, before they are read: to read one is to measure it. Those that a `step` makes on the x and y axes of flat charts are counted as they are laid out. */
function assertFewLabels(charts: readonly GivenChart[]): void {
  const count = labelCounter();
  for (const { path, chart } of charts) count(`${path}.axes`, listedOn(chart.axes));
}

/** How many categories and ticks the axes of a chart list, in any coordinate system. What is wrong with an axis is found as it is read. */
function listedOn(axes: unknown): number {
  if (typeof axes !== 'object' || axes === null) return 0;
  // The axes of a parallel chart are an array.
  const each = Object.values(axes).flatMap((axis: unknown) => (Array.isArray(axis) ? axis.slice(0, MAX_DIMENSIONS) : [axis])) as (Partial<Record<string, unknown>> | null | undefined)[];
  const lists = each.flatMap((axis) => [axis?.categories, axis?.ticks]);
  return lists.reduce<number>((sum, listed) => sum + (Array.isArray(listed) ? listed.length : 0), 0);
}
