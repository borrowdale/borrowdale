// Reads the spec of a figure of several charts: the grid, each panel's place and chart, and what panels that
// share an axis have to agree on.
import type { Font } from '@borrowdale/text';
import { BASE_KEYS, readChartBase, type CheckedChartBase } from './chart-base.js';
import { checkXYAxis, MAX_WEIGHT, MIN_WEIGHT, type CheckedAxis, type CheckedBandAxis, type CheckedLinearAxis } from './check-axis.js';
import { checkColorAxis, COLOR_AXIS_KEYS, colorsOfAll } from './color-axis.js';
import { fail, fields, integer, InvalidChartError, list, number, oneOf, show, text, type Check, type Fields } from './read.js';
import { unhandled } from './statistics/types.js';
import type { ChartSpec, PanelsSpec } from './types.js';
import { checkCounted, pointCounter, type CheckedCartesianChart, type CheckedChart, type ReservePoints } from './validate.js';

/** The most panels a figure may have, and so the most rows and columns. */
const MAX_PANELS = 100;
const MAX_GAP = 1_000;
const DEFAULT_GAP = 12;
// The categories and ticks that the axes of a figure's panels may have in all. Measuring their labels is work that
// no other limit sees: measured, 12,000 of 100 characters take about 0.8 s, and one chart can have 3,000.
const MAX_LABELS = 10_000;

const PLACE_KEYS = ['column', 'row', 'columnSpan', 'rowSpan', 'title', 'legend'] as const;
const CHART_KEYS = ['axes', 'annotations', 'colorAxis', 'series', 'style'] as const;
/** What a chart sets and a panel may not. */
const FIGURE_KEYS = ['width', 'height', 'seed', 'fontSize'] as const;

/** A panel's place in the grid, by the first and the last column and row it takes. */
interface Place {
  column: number;
  row: number;
  lastColumn: number;
  lastRow: number;
}

/** A panel as the spec gives it: its place is checked, its chart is not yet. */
interface GivenPanel extends Place {
  /** Where it is in the spec: `panels[2]`. */
  path: string;
  title: string | undefined;
  /** Whether the legend lists its names. */
  namesInLegend: boolean;
  chart: Record<string, unknown>;
  /** The options its chart has from elsewhere in the spec: where its chart would have them, and where the spec does. */
  origins: Map<string, string>;
}

export interface CheckedPanel extends Omit<GivenPanel, 'chart'> {
  chart: CheckedChart;
}

/** Panels with one scale on an axis. */
export interface SharedAxis {
  key: 'x' | 'y';
  panels: (CheckedPanel & { chart: CheckedCartesianChart })[];
}

export interface CheckedPanels extends CheckedChartBase {
  /** The share of the plots' room that each column and each row takes. */
  columns: number[];
  rows: number[];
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
  const given = r.required('panels', list(1, MAX_PANELS, (path, raw) => checkPlace(path, raw, base)));
  const columns = readShares(r, 'columns', given, { from: 'column', to: 'lastColumn' });
  const rows = readShares(r, 'rows', given, { from: 'row', to: 'lastRow' });
  assertApart(given);
  const groups = groupsOf(given, share);
  groups.forEach(({ key, panels }) => shareOptions(key, panels));
  const colorAxes = share.color ? given.flatMap(takeColorAxis) : [];
  const reserve = pointCounter();
  const alone = given.map((panel): CheckedPanel => ({ ...panel, chart: checkPanelChart(panel, base, reserve) }));
  const panels = share.color ? shareColors(alone, colorAxes) : alone;
  if (base.legend !== 'none') assertTitledScales(panels);
  // Only a chart with x and y axes passes its checks with an axis called x or y.
  const shared = groups.map((group) => ({ key: group.key, panels: group.panels.map((panel) => panels[given.indexOf(panel)] as SharedAxis['panels'][number]) }));
  shared.forEach(assertSameWeights);
  assertFewLabels(panels);
  return { ...base, columns, rows, gap, panels, shared };
}

/** What a figure's panels share. */
interface Share {
  x: 'column' | 'all' | undefined;
  y: 'row' | 'all' | undefined;
  color: 'all' | undefined;
}

const checkShare: Check<Share> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['x', 'y', 'color']);
  return { x: r.optional('x', oneOf(['column', 'all'])), y: r.optional('y', oneOf(['row', 'all'])), color: r.optional('color', oneOf(['all'])) };
};

function checkPlace(path: string, raw: unknown, base: CheckedChartBase): GivenPanel {
  const r = fields(path, raw);
  const set = FIGURE_KEYS.find((key) => r.has(key));
  if (set) fail(`${path}.${set}`, `is not allowed: the figure's own ${set} holds for every panel`);
  r.allow([...PLACE_KEYS, ...CHART_KEYS]);
  const start = integer(0, MAX_PANELS - 1);
  const span = integer(1, MAX_PANELS);
  const column = r.optional('column', start) ?? 0;
  const row = r.optional('row', start) ?? 0;
  const lastColumn = column + (r.optional('columnSpan', span) ?? 1) - 1;
  const lastRow = row + (r.optional('rowSpan', span) ?? 1) - 1;
  const legend = r.optional('legend', (at, value) => (value === 'none' ? value : fail(at, `can only be "none", got ${show(value)}: the figure has one legend`)));
  const chart: Record<string, unknown> = Object.fromEntries(CHART_KEYS.map((key) => [key, r.optional(key, (_, value) => value)]));
  const origins = new Map<string, string>();
  // The figure's style lies under the panel's.
  const own = r.optional('style', ownEntries) ?? {};
  for (const key of Object.keys(base.style)) if (!(key in own)) origins.set(`style.${key}`, `style.${key}`);
  chart['style'] = { ...base.style, ...own };
  return { path, column, row, lastColumn, lastRow, title: r.optional('title', text()), namesInLegend: legend === undefined, chart, origins };
}

/** A copy of an object's own fields that are set. */
const ownEntries: Check<Record<string, unknown>> = (path, raw) => {
  fields(path, raw);
  return Object.fromEntries(Object.entries(raw as object).filter(([, value]) => value !== undefined));
};

/** The shares of the columns or rows: those given, which must be enough for every panel, or equal ones for as many as the panels take. */
function readShares(r: Fields, key: 'columns' | 'rows', panels: readonly GivenPanel[], { from, to }: { from: 'column' | 'row'; to: 'lastColumn' | 'lastRow' }): number[] {
  const given = r.optional(key, list(1, MAX_PANELS, number(MIN_WEIGHT, MAX_WEIGHT)));
  const most = given?.length ?? MAX_PANELS;
  const past = panels.find((panel) => panel[to] >= most);
  if (past) fail(`${past.path}.${from}`, `takes it to ${from} ${past[to]}, but ${given ? `${key} has ${most}, counted from 0` : `a figure has at most ${most} ${key}`}`);
  return given ?? Array<number>(Math.max(...panels.map((panel) => panel[to])) + 1).fill(1);
}

/** Fails for a panel in a cell that another takes. */
function assertApart(panels: readonly GivenPanel[]): void {
  panels.forEach((panel, i) => {
    const other = panels.slice(0, i).find((one) => overlaps(one, panel, 'column', 'lastColumn') && overlaps(one, panel, 'row', 'lastRow'));
    if (other) fail(panel.path, `takes column ${Math.max(panel.column, other.column)}, row ${Math.max(panel.row, other.row)}, which ${other.path} takes too`);
  });
}

/** Whether two panels have a column, or a row, in common. */
function overlaps(a: Place, b: Place, from: 'column' | 'row', to: 'lastColumn' | 'lastRow'): boolean {
  return a[from] <= b[to] && b[from] <= a[to];
}

/** The panels that share an axis: those with the axis in the same columns or rows, or all of them. One panel alone shares nothing. */
function groupsOf(panels: readonly GivenPanel[], share: Share): { key: 'x' | 'y'; panels: GivenPanel[] }[] {
  const along = {
    x: ({ column, lastColumn }: Place) => `${column} to ${lastColumn}`,
    y: ({ row, lastRow }: Place) => `${row} to ${lastRow}`,
  };
  return (['x', 'y'] as const).flatMap((key) => {
    const how = share[key];
    if (how === undefined) return [];
    const groups = new Map<string, GivenPanel[]>();
    for (const panel of panels) {
      const axes = panel.chart['axes'];
      if (typeof axes !== 'object' || axes === null || !Object.hasOwn(axes, key)) continue;
      const place = how === 'all' ? 'all' : along[key](panel);
      groups.set(place, [...(groups.get(place) ?? []), panel]);
    }
    return [...groups.values()].filter((group) => group.length > 1).map((group) => ({ key, panels: group }));
  });
}

type AxisField = keyof CheckedBandAxis | keyof CheckedLinearAxis;

/**
 * What panels that share an axis do with each field of it. `once`: a panel that leaves it out has it from one
 * that gives it, and those that give it must agree. `same`: it must be the same in all of them, given or not.
 * `own`: each has its own. `option` is the field's name in the spec. A new field fails to compile until it has
 * an entry.
 */
const SHARING: Record<AxisField, { option: string; rule: 'once' | 'same' | 'own' }> = {
  type: { option: 'type', rule: 'same' },
  kind: { option: 'type', rule: 'same' },
  path: { option: 'path', rule: 'own' },
  categories: { option: 'categories', rule: 'same' },
  // Compared once each chart is checked, when weights by "stacks" are known (assertSameWeights).
  weights: { option: 'weights', rule: 'own' },
  weightsByStacks: { option: 'weights', rule: 'own' },
  percent: { option: 'percent', rule: 'same' },
  baseline: { option: 'baseline', rule: 'same' },
  min: { option: 'min', rule: 'once' },
  max: { option: 'max', rule: 'once' },
  step: { option: 'step', rule: 'once' },
  interval: { option: 'step', rule: 'once' },
  ticks: { option: 'ticks', rule: 'once' },
  title: { option: 'title', rule: 'once' },
  labelAngle: { option: 'labelAngle', rule: 'once' },
  format: { option: 'format', rule: 'once' },
  months: { option: 'format', rule: 'once' },
  grid: { option: 'grid', rule: 'own' },
  hidden: { option: 'hidden', rule: 'own' },
};

/**
 * Gives every panel of a group the options of the shared axis that one of them has. Each axis is checked as it
 * stands first, so that an error in it names the panel it is in.
 */
function shareOptions(key: 'x' | 'y', panels: readonly GivenPanel[]): void {
  const axes = panels.map((panel) => {
    const path = `${panel.path}.axes.${key}`;
    const raw = ownEntries(path, (panel.chart['axes'] as Record<string, unknown>)[key]);
    return { panel, path, raw, checked: checkXYAxis(path, raw) as Partial<Record<AxisField, unknown>> };
  });
  for (const [field, { option, rule }] of Object.entries(SHARING) as [AxisField, (typeof SHARING)[AxisField]][]) {
    if (rule === 'own') continue;
    const givers = rule === 'same' ? axes : axes.filter(({ raw }) => raw[option] !== undefined);
    const giver = givers[0];
    if (!giver) continue;
    const other = givers.find(({ checked }) => !alike(checked[field], giver.checked[field]));
    if (other) disagree(`${other.path}.${option}`, other.raw[option] ?? other.checked[field], `${giver.path}.${option}`, giver.raw[option] ?? giver.checked[field]);
  }
  for (const { option, rule } of Object.values(SHARING)) {
    const giver = rule === 'once' ? axes.find(({ raw }) => raw[option] !== undefined) : undefined;
    if (!giver) continue;
    for (const { panel, raw } of axes) {
      if (raw[option] !== undefined) continue;
      raw[option] = giver.raw[option];
      panel.origins.set(`axes.${key}.${option}`, `${giver.path}.${option}`);
    }
  }
  for (const { panel, raw } of axes) panel.chart['axes'] = { ...(panel.chart['axes'] as object), [key]: raw };
}

/** Whether two checked values of an option are the same: numbers, texts, and lists and objects of them. */
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** Fails for an option of a shared axis that two panels give differently, naming both places. */
function disagree(path: string, value: unknown, otherPath: string, other: unknown): never {
  const plain = [value, other].every((one) => typeof one !== 'object');
  return fail(path, plain ? `is ${show(value)}, but ${otherPath} is ${show(other)}: they share one scale` : `is not the same as ${otherPath}: they share one scale`);
}

/** A panel's own `colorAxis`, as given and as checked. */
interface GivenColorAxis {
  path: string;
  raw: Record<string, unknown>;
  checked: Partial<Record<string, unknown>>;
}

/**
 * Takes the options of a panel's colour axis out of its chart, where all panels share one: the values of one panel
 * alone may not suit them. A plain axis stays, which is refused in a chart without series coloured by value.
 */
function takeColorAxis({ path: panel, chart }: GivenPanel): GivenColorAxis[] {
  if (chart['colorAxis'] === undefined) return [];
  const path = `${panel}.colorAxis`;
  const raw = ownEntries(path, chart['colorAxis']);
  const checked = { ...checkColorAxis(path, raw) };
  chart['colorAxis'] = { type: 'linear' };
  return [{ path, raw, checked }];
}

/**
 * Gives every panel with series coloured by value one scale, over the values of all of them. An option that one of
 * them gives holds for all, and those that give it must agree.
 */
function shareColors(panels: readonly CheckedPanel[], axes: readonly GivenColorAxis[]): CheckedPanel[] {
  const colored = panels.filter(({ chart }) => chart.color);
  if (colored.length === 0) return [...panels];
  const merged: Record<string, unknown> = {};
  /** Where the spec gives each option. */
  const places = new Map<string, string>();
  for (const option of COLOR_AXIS_KEYS) {
    const givers = axes.filter(({ raw }) => raw[option] !== undefined);
    const giver = givers[0];
    if (!giver) continue;
    const other = givers.find(({ checked }) => !alike(checked[option], giver.checked[option]));
    if (other) disagree(`${other.path}.${option}`, other.raw[option], `${giver.path}.${option}`, giver.raw[option]);
    merged[option] = giver.raw[option];
    if (option !== 'type') places.set(option, `${giver.path}.${option}`);
  }
  for (const { path, origins } of colored) {
    for (const [option, place] of places) if (place !== `${path}.colorAxis.${option}`) origins.set(`colorAxis.${option}`, place);
  }
  const color = namingOptions(axes, places, () => colorsOfAll(fields('', axes.length > 0 ? { colorAxis: merged } : {}), colored));
  return panels.map((panel) => (panel.chart.color ? { ...panel, chart: { ...panel.chart, color } } : panel));
}

/** Runs a step on the colour axis that panels share, naming an option in any error where the spec gives it. */
function namingOptions<T>(axes: readonly GivenColorAxis[], places: ReadonlyMap<string, string>, step: () => T): T {
  try {
    return step();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    const [whole, option] = /^colorAxis(?:\.(\w+))?/.exec(error.path) ?? [];
    if (whole === undefined) throw error;
    const place = option === undefined ? axes[0]?.path ?? 'share.color' : places.get(option);
    const others = option === undefined && axes.length > 1 ? `, with ${axes.slice(1).map(({ path }) => path).join(' and ')}` : '';
    throw new InvalidChartError(`${place ?? 'share.color'}${error.path.slice(whole.length)}`, `${error.problem}${others}`);
  }
}

/** Fails when a figure has several colour scales that no title tells apart: the same colour then stands for other values in each. */
function assertTitledScales(panels: readonly CheckedPanel[]): void {
  const colored = panels.filter(({ chart }) => chart.color);
  const scales = new Set(colored.map(({ chart }) => chart.color)).size;
  const untitled = colored.find(({ chart }) => chart.color!.title === undefined);
  if (scales > 1 && untitled) {
    fail(`${untitled.path}.colorAxis.title`, `is missing: the legend shows ${scales} colour scales, which only titles tell apart. Or share one, with share.color`);
  }
}

/** Fails unless panels that share a band axis make each category as wide. */
function assertSameWeights({ key, panels }: SharedAxis): void {
  const weightsOf = ({ chart }: SharedAxis['panels'][number]) => {
    const axis: CheckedAxis = chart[key];
    return axis.type === 'band' ? axis.weights : undefined;
  };
  const first = panels[0]!;
  const other = panels.find((panel) => !alike(weightsOf(panel), weightsOf(first)));
  if (other) disagree(`${other.path}.axes.${key}.weights`, weightsOf(other) ?? [], `${first.path}.axes.${key}.weights`, weightsOf(first) ?? []);
}

function checkPanelChart(panel: GivenPanel, base: CheckedChartBase, reserve: ReservePoints): CheckedChart {
  const { width, height, fontSize } = base;
  const spec = { ...panel.chart, width, height, fontSize } as unknown as ChartSpec;
  return { ...inPanel(panel, () => checkCounted(spec, base.font, reserve)), seed: seedOf(panel, base.seed) };
}

/** The seed of a panel's strokes: the figure's in the first cell, and one by its place in any other, so that no two panels wobble alike. */
function seedOf({ column, row }: Place, seed: string): string {
  return column === 0 && row === 0 ? seed : `${seed}|${column}|${row}`;
}

/**
 * Runs a step for a panel, naming the panel in any error of its chart. An option the chart has from elsewhere is
 * named where the spec gives it.
 */
export function inPanel<T>({ path, origins }: Pick<GivenPanel, 'path' | 'origins'>, step: () => T): T {
  try {
    return step();
  } catch (error) {
    if (!(error instanceof InvalidChartError)) throw error;
    if (error.path === '') throw new InvalidChartError(path, `cannot be drawn: ${error.problem}`);
    const from = [...origins].find(([inChart]) => error.path === inChart || error.path.startsWith(`${inChart}.`) || error.path.startsWith(`${inChart}[`));
    if (from) throw new InvalidChartError(`${from[1]}${error.path.slice(from[0].length)}`, `${error.problem}, in ${path}`);
    // An axis can be wrong through what another panel gives it, such as a `max` under another's `min`.
    const axis = /^axes\.[xy]/.exec(error.path)?.[0];
    const given = [...origins].filter(([inChart]) => axis !== undefined && inChart.startsWith(`${axis}.`)).map(([, place]) => place);
    throw new InvalidChartError(`${path}.${error.path}`, `${error.problem}${given.length > 0 ? `, with ${given.join(' and ')}` : ''}`);
  }
}

/** Counts the categories and ticks of the panels' axes, and fails past the most a figure may have. */
export function labelCounter(): (path: string, count: number) => void {
  let labels = 0;
  return (path, count) => {
    labels += count;
    if (labels > MAX_LABELS) fail(`${path}.axes`, `have at least ${labels} categories and ticks with those of the panels before it, more than ${MAX_LABELS}`);
  };
}

/** Fails when the axes of all panels list too many categories and ticks. Those that a `step` makes are counted as they are laid out. */
function assertFewLabels(panels: readonly CheckedPanel[]): void {
  const count = labelCounter();
  for (const { path, chart } of panels) {
    count(path, axesOf(chart).reduce((sum, axis) => sum + (axis.type === 'band' ? axis.categories.length : axis.ticks?.length ?? 0), 0));
  }
}

/** The axes of a chart that can list categories or ticks. A new coordinate system fails to compile until it is here. */
function axesOf(chart: CheckedChart): readonly (CheckedBandAxis | CheckedLinearAxis)[] {
  switch (chart.system) {
    case 'cartesian':
      return [chart.x, chart.y, ...(chart.y2 ? [chart.y2] : [])];
    case 'polar':
      return [chart.angle, chart.radius];
    case 'gauge':
      return [chart.angle];
    case 'timeline':
      return [chart.axis];
    case 'parallelCoordinates':
    case 'parallelSets':
      return chart.dimensions;
    case 'pie':
    case 'calendar':
    case 'units':
    case 'funnel':
    case 'liquid':
    case 'venn':
    case 'hierarchy':
    case 'graph':
    case 'wordCloud':
      return [];
    default:
      return unhandled(chart);
  }
}
