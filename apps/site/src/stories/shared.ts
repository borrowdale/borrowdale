import type { ChartSpec } from '@borrowdale/charts';
import { axisOf } from '../data-table';

/** A chart drawn live on a story page, with its code, and opened by name in the playground. */
export type StoryChart = { name: string; title: string; note: string; spec: ChartSpec };
/** One drawing a story's "See it another way" section can show, with a note describing that drawing. */
type StoryOption = { value: string; label: string; note: string; chart: StoryChart };
/** Another way to draw the story's data. With more than one option, a control switches between them. */
export type StoryView = { label: string; options: readonly [StoryOption, ...StoryOption[]] };
/** A table whose rows each start with their row header. */
export type StoryTable = { caption: string; columns: readonly string[]; rows: readonly (readonly string[])[] };
export type StoryLink = { label: string; url: string };
/** A light-hearted section under the figure: short notes, each led by its label. */
export type StoryAside = { title: string; items: readonly { label: string; text: string }[] };
/** The @borrowdale packages a story's source folder installs, all at one pinned version. */
export type StoryPackages = { version: string; names: readonly string[] };
/**
 * One data story, with its page under /examples/stories/. The figure is an SVG that the source folder
 * at apps/examples/data-stories/<slug>/ redraws byte for byte.
 */
export type Story = {
  slug: string;
  edition: string;
  /** The figure's section label, from the folder's story.mjs. */
  kicker: string;
  /** The figure's headline, from the folder's story.mjs. */
  title: string;
  /** The page's meta description. */
  description: string;
  finding: string;
  date: string;
  /** `file` is the figure's file name without its extension, from the folder's story.mjs. */
  figure: { file: string; width: number; height: number; alt: string };
  aside?: StoryAside;
  how: readonly [string, string];
  /** The figure's charts, drawn live. Empty when the figure is not a chart, as the bracket is not. */
  charts: readonly StoryChart[];
  view?: StoryView;
  tables: readonly StoryTable[];
  method: string;
  sources: readonly StoryLink[];
  /** The data credit under the figure. */
  credit: string;
  /** What the License & credits page must say for this story's data. */
  licenceCredit: string;
  packages: StoryPackages;
};

/** A spec file from a story folder. The layout test draws every one, which is what checks its shape. */
export const spec = (json: unknown) => json as ChartSpec;
type Series = ChartSpec['series'][number];
type SeriesOf<T extends Series['type']> = Extract<Series, { type: T }>;
/** A story chart's series by name and type; a renamed or retyped series fails the build here. */
export function seriesNamed<T extends Series['type']>(chart: ChartSpec, type: T, name: string): SeriesOf<T> {
  const found = chart.series.find((s) => s.name === name);
  if (!found || found.type !== type) throw new Error(`A story chart has no ${type} series named ${JSON.stringify(name)}.`);
  return found as SeriesOf<T>;
}
// The readers below return a series' values as numbers. The charts allow gaps (null) and category
// values (strings), but a story's tables print every value drawn, so either fails the build here.
function numberIn(value: unknown, series: string, at: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  // JSON would write Infinity and NaN as null, so a number is written as itself.
  const shown = typeof value === 'number' ? String(value) : JSON.stringify(value);
  throw new Error(`The series ${JSON.stringify(series)} has ${shown} at ${at}, not a number.`);
}
/** One value per category, from a bar, area or polarLine series. */
export function values(chart: ChartSpec, type: 'bar' | 'area' | 'polarLine', name: string): number[] {
  const data: readonly unknown[] = seriesNamed(chart, type, name).data;
  return data.map((value, i) => numberIn(value, name, i));
}
/** A node of a hierarchy series, as its spec gives it. */
type Branch = { name: string; value?: number | undefined; children?: readonly Branch[] | undefined };
/** Each leaf of a hierarchy series, in the spec's order, with the names on its path below the root and its value. */
export function leaves(chart: ChartSpec, name: string): { path: string[]; value: number }[] {
  const found: { path: string[]; value: number }[] = [];
  const walk = (node: Branch, path: string[]) => {
    if (node.children) for (const child of node.children) walk(child, [...path, child.name]);
    else found.push({ path, value: numberIn(node.value, path.join(' › '), found.length) });
  };
  walk(seriesNamed(chart, 'hierarchy', name).data, []);
  return found;
}
/** The rows of a parallel sets series: a category per dimension, and the count, 1 where none is given. */
export function setRows(chart: ChartSpec, name: string): { values: readonly string[]; count: number }[] {
  return seriesNamed(chart, 'parallelSets', name).data.map(({ values, count }, i) => ({ values, count: numberIn(count ?? 1, name, i) }));
}
function pointIn<T>(point: T | null, series: string, at: number): T {
  if (point === null) throw new Error(`The series ${JSON.stringify(series)} has a gap at ${at}, not a point.`);
  return point;
}
/** [x, y] points, from an xyLine or scatter series, or a bubble series without its sizes. */
export function points(chart: ChartSpec, type: 'xyLine' | 'scatter' | 'bubble', name: string): [number, number][] {
  const data: readonly (readonly unknown[] | null)[] = seriesNamed(chart, type, name).data;
  return data.map((point, i) => {
    const [x, y] = pointIn(point, name, i);
    return [numberIn(x, name, i), numberIn(y, name, i)];
  });
}
/** [x, low, high] triples, from an xyArea series. */
export function bands(chart: ChartSpec, name: string): [number, number, number][] {
  return seriesNamed(chart, 'xyArea', name).data.map((point, i) => {
    const [x, low, high] = pointIn(point, name, i);
    return [numberIn(x, name, i), numberIn(low, name, i), numberIn(high, name, i)];
  });
}
/** Each row's stretch, from an xRange series whose items all have an end. */
export function spans(chart: ChartSpec, name: string): { row: string; from: number; to: number }[] {
  return seriesNamed(chart, 'xRange', name).data.map(({ row, from, to }, i) => ({
    row,
    from: numberIn(from, name, i),
    to: numberIn(to, name, i),
  }));
}
/** Each row's milestone, from an xRange series whose items have no end. */
export function milestones(chart: ChartSpec, name: string): { row: string; at: number }[] {
  return seriesNamed(chart, 'xRange', name).data.map(({ row, from, to }, i) => {
    if (to !== undefined) throw new Error(`The series ${JSON.stringify(name)} has an end at ${i}, so it is not a milestone.`);
    return { row, at: numberIn(from, name, i) };
  });
}
/** The y value of an xyLine series at x, which must be one of its points. */
export function lineAt(chart: ChartSpec, name: string, x: number): number {
  const found = points(chart, 'xyLine', name).find(([at]) => at === x);
  if (!found) throw new Error(`The series ${JSON.stringify(name)} has no point at x = ${x}.`);
  return found[1];
}
/** The value at an index that must exist, as when a table joins series that have a value per category. */
export function at<T>(list: readonly T[], i: number): T {
  const value = list[i];
  if (value === undefined) throw new Error(`No value at index ${i} of ${list.length}.`);
  return value;
}
/** The @borrowdale packages a story folder pins, which must all share one version. */
export function pinned(json: { dependencies: Record<string, string> }): StoryPackages {
  const pins = Object.entries(json.dependencies).filter(([name]) => name.startsWith('@borrowdale/'));
  const [first] = pins;
  if (!first || !/^\d+\.\d+\.\d+$/.test(first[1]) || pins.some(([, version]) => version !== first[1]))
    throw new Error(`A story folder must pin its @borrowdale packages to one exact version: ${JSON.stringify(pins)}.`);
  return { version: first[1], names: pins.map(([name]) => name) };
}
export const twoPlaces = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format;
export const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
export function month(i: number) {
  const name = months[i];
  if (!name) throw new Error(`No month at index ${i}.`);
  return name;
}
/** The label a chart's axis gives a value, from its labelled ticks or its categories. */
export function axisLabel(chart: ChartSpec, axis: 'x' | 'y', at: number): string {
  const found = axisOf(chart, axis);
  const tick = found?.ticks?.find((t) => typeof t === 'object' && t.value === at);
  const label = typeof tick === 'object' ? tick.label : found?.categories?.[at];
  if (label === undefined) throw new Error(`The ${axis} axis has no label at ${at}.`);
  return label;
}
/** Hours as "4 h 8 min", rounded to the minute. */
export function duration(hours: number) {
  const minutes = Math.round(hours * 60);
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}
/** Hours after midnight as a 24-hour clock time, rounded to the minute. */
export function clock(hours: number) {
  const minutes = Math.round(hours * 60);
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function median(numbers: readonly number[]) {
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
