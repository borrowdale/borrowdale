// What the panels of a figure share: the scale of an axis, or of their colours. An option that one of them gives holds
// for all of them, and what they give has to agree.
import { checkXYAxis, type CheckedBandAxis, type CheckedLinearAxis } from './check-axis.js';
import type { GivenChart, GivenPanel, GridAxis, PanelChart, SharedAxis } from './check-panels.js';
import { checkColorAxis, COLOR_AXIS_KEYS, colorsOfAll } from './color-axis.js';
import { inPanel } from './panel-errors.js';
import { fail, fields, oneOf, show, type Check } from './read.js';
import { systemOf } from './validate.js';

/** What a figure's panels share. */
export interface Share {
  x: 'column' | 'all' | undefined;
  y: 'row' | 'all' | undefined;
  color: 'all' | undefined;
}

export const checkShare: Check<Share> = (path, raw) => {
  const r = fields(path, raw);
  r.allow(['x', 'y', 'color']);
  return { x: r.optional('x', oneOf(['column', 'all'])), y: r.optional('y', oneOf(['row', 'all'])), color: r.optional('color', oneOf(['all'])) };
};

/** A copy of an object's own fields that are set. */
const ownEntries: Check<Record<string, unknown>> = (path, raw) => {
  fields(path, raw);
  return Object.fromEntries(Object.entries(raw as object).filter(([, value]) => value !== undefined));
};

/** The panels that share an axis: those with the axis in the same columns or rows, or all of them. One panel alone shares nothing. */
export function groupsOf(panels: readonly GivenPanel[], share: Share): SharedAxis[] {
  return (['x', 'y'] as const).flatMap((key) => {
    const how = share[key];
    if (how === undefined) return [];
    const groups = new Map<string, number[]>();
    panels.forEach(({ at, shows }, i) => {
      const axes = 'chart' in shows ? shows.chart.axes : undefined;
      // A field set to `undefined` counts as not set, as everywhere in a spec.
      if (typeof axes !== 'object' || axes === null || !Object.hasOwn(axes, key) || (axes as Record<string, unknown>)[key] === undefined) return;
      const place = how === 'all' ? 'all' : `${at[key].first} to ${at[key].last}`;
      groups.set(place, [...(groups.get(place) ?? []), i]);
    });
    return [...groups.values()].filter((members) => members.length > 1).map((members) => {
      refuseSpace(key, members.map((i) => panels[i]!.shows));
      return { key, members };
    });
  });
}

/** Fails where a chart in space would share an axis: its axes lie across the page at their own angles, so none lines up with another. */
function refuseSpace(key: GridAxis, panels: readonly GivenPanel['shows'][]): void {
  const inSpace = panels.find((shows) => 'chart' in shows && systemOf(shows.chart.series) === 'space');
  if (!inSpace) return;
  const other = panels.find((shows) => shows !== inSpace)!;
  fail(inSpace.path, `is a chart in space, whose ${key} axis cannot be shared with ${other.path}, as share.${key} asks`);
}

type AxisField = keyof CheckedBandAxis | keyof CheckedLinearAxis;

/**
 * What panels that share an axis do with each field of it. `once`: a panel that leaves it out has it from one
 * that gives it, and those that give it must agree. `same`: it must be the same in all of them, given or not.
 * `own`: each has its own. `option` is the field's name in the spec: the fields of one option, such as `step`
 * and `interval`, need the same rule. A new field fails to compile until it has an entry.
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

/** The options that a panel can have from another, each once. */
const HANDED_ON = new Set(Object.values(SHARING).flatMap(({ option, rule }) => (rule === 'once' ? [option] : [])));

/** What a panel gives of an axis that several share, `at` its place in a chart: the options as given, and as checked. */
interface GivenAxis {
  panel: GivenChart;
  at: string;
  raw: Record<string, unknown>;
  checked: Readonly<Partial<Record<string, unknown>>>;
}

/** Reads a panel's axis as it stands, so that an error in it names the panel it is in. */
function givenAxis(panel: GivenChart, at: string, value: unknown, check: Check<object>): GivenAxis {
  const path = `${panel.path}.${at}`;
  const raw = ownEntries(path, value);
  return { panel, at, raw, checked: { ...check(path, raw) } };
}

const gives = (option: string) => ({ raw }: GivenAxis): boolean => raw[option] !== undefined;

/** Fails unless all of these axes have the same in a field, which the spec gives in `option`. */
function assertAgree(axes: readonly GivenAxis[], option: string, field: string): void {
  const [first, ...others] = axes;
  const other = others.find(({ checked }) => !alike(checked[field], first!.checked[field]));
  const given = ({ panel, at, raw, checked }: GivenAxis): GivenOption => ({ path: `${panel.path}.${at}.${option}`, value: raw[option] ?? checked[field] });
  if (first && other) disagree(given(other), given(first));
}

/** Gives an option to each of these axes that leaves it out, from the first that has it, and notes for each where the spec gives it. */
function handOn(axes: readonly GivenAxis[], option: string): void {
  const giver = axes.find(gives(option));
  if (!giver) return;
  for (const { panel, at, raw } of axes) {
    const from = raw[option] === undefined ? giver.panel : panel;
    raw[option] ??= giver.raw[option];
    panel.origins.set(`${at}.${option}`, `${from.path}.${at}.${option}`);
  }
}

/** Gives every panel of a group the options of the shared axis that one of them has. */
export function shareOptions(key: GridAxis, panels: readonly GivenChart[]): void {
  const axes = panels.map((panel) => givenAxis(panel, `axes.${key}`, (panel.chart.axes as Record<string, unknown>)[key], checkXYAxis));
  for (const [field, { option, rule }] of Object.entries(SHARING)) {
    if (rule !== 'own') assertAgree(rule === 'same' ? axes : axes.filter(gives(option)), option, field);
  }
  for (const option of HANDED_ON) handOn(axes, option);
  for (const { panel, raw } of axes) panel.chart.axes = { ...(panel.chart.axes as object), [key]: raw };
}

/** Whether two checked values of an option are the same: numbers, texts, and lists and objects of them. */
const alike = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** An option of an axis: its place in the spec, and its value there, or the one it has where the spec leaves it out. */
interface GivenOption {
  path: string;
  value: unknown;
}

/** Fails for an option of a shared axis that two panels give differently, naming both places. */
function disagree(one: GivenOption, other: GivenOption): never {
  const plain = [one, other].every(({ value }) => typeof value !== 'object');
  return fail(one.path, plain ? `is ${show(one.value)}, but ${other.path} is ${show(other.value)}: they share one scale` : `is not the same as ${other.path}: they share one scale`);
}

/** A colour axis with no options of its own. */
export const PLAIN_COLORS = { type: 'linear' };

/**
 * Gives every panel with series coloured by value one scale, over the values of all of them. An option that one of
 * them gives holds for all, and those that give it must agree.
 */
export function shareColors(given: readonly GivenChart[], panels: readonly PanelChart[]): PanelChart[] {
  const colored = panels.filter(({ chart }) => chart.color);
  const axes = given.filter((_, i) => panels[i]!.chart.color).map((panel) => givenAxis(panel, 'colorAxis', panel.chart.colorAxis === undefined ? PLAIN_COLORS : panel.chart.colorAxis, checkColorAxis));
  if (axes.length === 0) return [...panels];
  for (const option of COLOR_AXIS_KEYS) {
    assertAgree(axes.filter(gives(option)), option, option);
    handOn(axes, option);
  }
  // An error in the axis as a whole is named at the first panel that gives one.
  const named = axes.find((axis) => axis.panel.chart.colorAxis !== undefined) ?? axes[0]!;
  const color = inPanel(named.panel, () => colorsOfAll(fields('', { colorAxis: named.raw }), colored), '');
  return panels.map((panel) => (panel.chart.color ? { ...panel, chart: { ...panel.chart, color } } : panel));
}

/** Fails when a figure has several colour scales that no title tells apart: the same colour then stands for other values in each. */
export function assertTitledScales(panels: readonly PanelChart[]): void {
  const colored = panels.filter(({ chart }) => chart.color);
  const scales = new Set(colored.map(({ chart }) => chart.color)).size;
  const untitled = colored.find(({ chart }) => chart.color!.title === undefined);
  if (scales > 1 && untitled) {
    fail(`${untitled.path}.colorAxis.title`, `is missing: the legend shows ${scales} colour scales, so give each a title, or share one scale with share.color`);
  }
}

/** Fails unless panels that share a band axis make each category as wide. */
export function assertSameWeights(key: GridAxis, panels: readonly PanelChart[]): void {
  const bandsOf = ({ chart }: PanelChart) => {
    const axis = chart.system === 'cartesian' ? chart[key] : undefined;
    return axis?.type === 'band' ? axis : undefined;
  };
  const first = panels[0]!;
  const other = panels.find((panel) => !alike(bandsOf(panel)?.weights, bandsOf(first)?.weights));
  if (!other) return;
  const given = (panel: PanelChart): GivenOption => ({ path: `${panel.path}.axes.${key}.weights`, value: bandsOf(panel)?.weights ?? [] });
  if (bandsOf(first)?.weightsByStacks && bandsOf(other)?.weightsByStacks) fail(given(other).path, `is "stacks", which gives other widths than in ${first.path}: they share one scale`);
  disagree(given(other), given(first));
}
