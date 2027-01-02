import { bumpRanks, hierarchyPath, type BumpSeries, type CellPlace, type ChartSpec, type ChartValue, type HistogramSeries, type InsetSpec, type PanelSpec, type PanelsSpec, type ParallelDimension, type RelationshipSeries, type StackBaseline, type TreeNode } from '@borrowdale/charts';
import { escape } from './drawing';

type FitMethod = NonNullable<Extract<RelationshipSeries, { display: 'regression' }>['method']>;
// How a data view names each fit; a new method fails to compile until it has a name here.
const fitNames: Record<FitMethod, string> = {
  linear: 'Linear',
  polynomial: 'Polynomial',
  exponential: 'Exponential',
  logarithmic: 'Logarithmic',
  loess: 'LOESS',
};
// The fields of a chart axis that the data views, the story tables and the gallery's tags read, whichever
// kind of axis it is.
type AxisFields = {
  type?: string;
  categories?: readonly string[];
  baseline?: StackBaseline;
  ticks?: readonly (number | { value: number; label?: string })[];
  format?: { thousandsSeparator?: string };
};
// What the data views read of a chart, which a panel of a figure has as well.
type Plotted = Pick<ChartSpec, 'axes' | 'series'>;
const axisFields = (spec: Plotted) => (spec as unknown as { axes?: Record<string, AxisFields> }).axes ?? {};
const axesOf = (spec: Plotted) => Object.values(axisFields(spec));
/** One of a chart's axes by its key, such as `x`, whichever kind of axis it is. */
export const axisOf = (spec: Plotted, key: string): AxisFields | undefined => axisFields(spec)[key];
// The dimensions of a parallel chart, read as the chart reads them, from `axes.dimensions`; none on
// any other chart.
function dimensionsOf(spec: Plotted): readonly ParallelDimension[] {
  const axes = spec.axes;
  return axes !== undefined && 'dimensions' in axes ? axes.dimensions : [];
}
// The categories a series of plain values is drawn against, from whichever axis is the band axis.
function categoriesOf(spec: Plotted): readonly string[] {
  return axesOf(spec).find((axis) => axis.type === 'band')?.categories ?? [];
}
// One row per bin, with the height the chart draws. The counting follows the rule in the
// "Histograms" section of the charts package README: each bin holds its left edge, and the last bin
// its right edge too. Change the two together.
function histogramRows(
  { name, edges, data, frequency, cumulative }: HistogramSeries,
  format: (value: number) => string,
) {
  let height = 0;
  return edges.slice(1).map((end, i) => {
    const start = edges[i]!;
    const count = data.filter((v) => v >= start && (v < end || (i === edges.length - 2 && v === end))).length;
    height = cumulative ? height + count : count;
    const value = frequency === 'relative' && data.length ? height / data.length : height;
    return [name, `${format(start)}–${format(end)}`, format(value)];
  });
}
// One row per drawn value, so the numbers behind a chart can be read without seeing it. A histogram
// gets one row per bin instead of one per sample, a sample one row per observation, and a fitted
// curve one row naming its fit, as the observations it was fitted to have their own rows. A chart
// whose axes or series drop the thousands separator, as a year axis does, has none in its table either.
export function dataRows(spec: Plotted) {
  const categories = categoriesOf(spec);
  // A parallel chart's dimensions are its axes.
  const useGrouping = [...axesOf(spec), ...dimensionsOf(spec), ...spec.series].every((given) =>
    !('format' in given && given.format && 'thousandsSeparator' in given.format) || given.format.thousandsSeparator !== '');
  const format = new Intl.NumberFormat('en', { maximumFractionDigits: 2, useGrouping }).format;
  const inFull = new Intl.NumberFormat('en', { maximumFractionDigits: 20, useGrouping }).format;
  // Bump series are ranked against each other, as the chart ranks them.
  const bumps = spec.series.filter((series): series is BumpSeries => series.type === 'bump');
  const ranks = new Map(bumpRanks(bumps).map((rank, i) => [bumps[i]!, rank]));
  const dimensions = dimensionsOf(spec);
  return spec.series.flatMap((series) => seriesRows(series, categories, format, inFull, ranks, dimensions));
}
// The rows of one series; a new series type fails to compile until it has its rows here.
function seriesRows(
  series: ChartSpec['series'][number],
  categories: readonly string[],
  format: (value: number) => string,
  inFull: (value: number) => string,
  ranks: ReadonlyMap<BumpSeries, readonly (number | null)[]>,
  dimensions: readonly ParallelDimension[],
): string[][] {
  const named = (items: readonly { name: string; value: number }[]) => items.map((item) => [series.name, item.name, format(item.value)]);
  switch (series.type) {
    case 'gauge':
      return [[series.name, '', format(series.value)]];
    case 'liquid':
      return [[series.name, '', `${format(series.value * 100)}%`]];
    case 'histogram':
      return histogramRows(series, format);
    case 'distribution':
      return series.data.map((value, i) => [series.name, `Sample ${i + 1}`, format(value)]);
    case 'pie':
      return named([...series.data, ...(series.breakout?.data ?? [])]);
    case 'units':
    case 'funnel':
      return named(series.data);
    case 'venn':
      return series.data.map((area) => [series.name, area.sets.join(' ∩ '), format(area.value)]);
    case 'hierarchy': {
      const leaves = leafRows(series.data, []).map(([path, value]) => [series.name, path, written(value, format)]);
      return series.display === 'edgeBundling' ? [...leaves, ...bundleRows(series, format)] : leaves;
    }
    case 'wordCloud':
      // A word in a group is named with it, as its tooltip names it.
      return series.data.map((word) => [series.name, word.group === undefined ? word.name : `${word.name} (${word.group})`, format(word.value)]);
    case 'graph':
      return graphRows(series, format);
    case 'relationship':
      if (series.display === 'regression') {
        return [[series.name, '', `${fitNames[series.method ?? 'linear']} fit to ${series.data.length} observations`]];
      }
      return plainRows(series.name, series.data, categories, format);
    case 'timeline':
      return series.data.map((event, i) => [series.name, event.label ?? String(i + 1), span(event, format)]);
    case 'xRange':
      return series.data.map((item) => [series.name, item.row, span(item, format)]);
    case 'heatmap':
      return series.data.map(([x, y, value]) => [series.name, `${place(x, format)}, ${place(y, format)}`, written(value, format)]);
    case 'contour':
    case 'raster':
    case 'surface':
      return fieldRows(series, format, inFull);
    case 'vector':
      return series.data.map(([x, y, a, b]) => [series.name, `${written(x, inFull)}, ${written(y, inFull)}`, vectorValue(series, a, b, format)]);
    case 'polygon':
      return polygonRows(series, inFull);
    case 'polarHeatmap':
      return series.data.map(([angle, radius, value]) => [series.name, `${angle}, ${radius}`, written(value, format)]);
    case 'bump':
      // The chart shows ranks, not values, so each row gives both: the value and the rank it was drawn at.
      return series.data.map((value, i) => [series.name, categories[i] ?? String(i + 1),
        value === null ? 'No data' : `${format(value)} (rank ${ranks.get(series)![i]})`]);
    case 'parallelCoordinates':
      // A row named as its tooltip names it, with every value beside its dimension's name.
      return series.data.map((row, i) => [series.name, row.name ?? `Row ${i + 1}`,
        row.values.map((value, k) => `${dimensions[k]!.name} ${value === null ? 'No data' : typeof value === 'number' ? format(value) : value}`).join(', ')]);
    case 'parallelSets':
      // A row named by its category of each dimension, as a row of parallel coordinates names its values.
      return series.data.map((row) => [series.name, row.values.map((value, k) => `${dimensions[k]!.name} ${value}`).join(', '), format(row.count ?? 1)]);
    case 'horizon':
      // Its band axis lists the rows, so each point is named by its x; a gap has none.
      return series.data.map((point) => (point === null ? [series.name, '', 'No data'] : [series.name, written(point[0], format), written(point[1], format)]));
    case 'bar':
    case 'line':
    case 'area':
    case 'rangeArea':
    case 'interval':
    case 'market':
    case 'xyLine':
    case 'xyArea':
    case 'scatter':
    case 'voronoi':
    case 'bubble':
    case 'radar':
    case 'rose':
    case 'radialBar':
    case 'polarLine':
    case 'polarArea':
    case 'polarScatter':
    case 'calendar':
      return plainRows(series.name, series.data, categories, format);
    default:
      return unknownSeries(series);
  }
}
// One row per value of a contour's, a raster's or a surface's field, at its place on x and y: those of a grid row by row
// as it lists them, or each sample. Places are written in full, as two that are close would else read alike.
function fieldRows(
  { name, data }: Extract<ChartSpec['series'][number], { type: 'contour' | 'raster' | 'surface' }>, format: (value: number) => string, inFull: (value: number) => string,
): string[][] {
  const row = (x: ChartValue, y: ChartValue, value: number | null) => [name, `${written(x, inFull)}, ${written(y, inFull)}`, written(value, format)];
  return 'x' in data
    ? data.values.flatMap((values, i) => values.map((value, k) => row(data.x[k]!, data.y[i]!, value)))
    : data.map(([x, y, value]) => row(x, y, value));
}
// A vector as its series gives it: how far right and up it points, or its length and direction; the value alone
// for a spike given as `[x, y, 0, value]`. Its lengths take the prefix and suffix of its format, a barb's unit by
// default; the digits are written as in every table.
function vectorValue(
  series: Extract<ChartSpec['series'][number], { type: 'vector' }>, a: number, b: number, format: (value: number) => string,
): string {
  const suffix = series.format?.suffix ?? (series.display === 'barb' ? ` ${series.unit ?? 'm/s'}` : '');
  const length = (value: number) => `${value < 0 ? '-' : ''}${series.format?.prefix ?? ''}${format(Math.abs(value))}${suffix}`;
  if (series.given !== undefined) return `${length(a)} ${series.given === 'from' ? 'from' : 'towards'} ${format(b)}°`;
  return series.display === 'spike' && a === 0 ? length(b) : `${length(a)} right, ${length(b)} up`;
}
type Ring = Extract<ChartSpec['series'][number], { type: 'polygon' }>['data'][number]['points'];
// A ring's corners without a last one that repeats the first, as the chart leaves it out.
const cornersOf = (ring: Ring): Ring => {
  const [first, last] = [ring[0]!, ring.at(-1)!];
  return first[0] === last[0] && first[1] === last[1] ? ring.slice(0, -1) : ring;
};
// One row per corner of each polygon, then of each of its holes.
function polygonRows(
  { name, data }: Extract<ChartSpec['series'][number], { type: 'polygon' }>, inFull: (value: number) => string,
): string[][] {
  return data.flatMap(({ name: own, points, holes = [] }, i) => [points, ...holes].flatMap((ring, k) =>
    cornersOf(ring).map(([x, y], corner) => [
      name,
      `${own ?? `Polygon ${i + 1}`}, ${k === 0 ? '' : `hole ${k}, `}corner ${corner + 1}`,
      `${written(x, inFull)}, ${written(y, inFull)}`,
    ])));
}
// One row per edge, named as its tooltip names it, then one per node that no edge names, which the
// chart names in its tooltip only, with the value that tooltip shows: 0 where the edges give values.
// An arc diagram's, a network's and a tangled tree's edges may give none, and then their rows and their
// nodes' have no value.
function graphRows(series: Extract<ChartSpec['series'][number], { type: 'graph' }>, format: (value: number) => string): string[][] {
  const named = new Set(series.data.flatMap((edge) => [edge.source, edge.target]));
  const valued = series.data[0]?.value !== undefined;
  const edges = series.data.map((edge) => [series.name, `${edge.source} → ${edge.target}`, edge.value === undefined ? '' : format(edge.value)]);
  const alone = (series.nodes ?? []).filter((node) => !named.has(node.name)).map((node) => [series.name, node.name, valued ? format(0) : '']);
  return [...edges, ...alone];
}
// One row per edge of an edge bundling, after its leaves, named as its tooltip names it: each end by its
// path from the root's children down, with its value where the edges give values. An edge and one the
// other way get a row each, though the chart draws them as one curve under one tooltip naming both.
function bundleRows(series: Extract<ChartSpec['series'][number], { display: 'edgeBundling' }>, format: (value: number) => string): string[][] {
  return series.edges.map((edge) => [series.name, `${hierarchyPath(edge.source)} → ${hierarchyPath(edge.target)}`, edge.value === undefined ? '' : format(edge.value)]);
}
// One row per leaf below the root, named by its path from the root's children down, as its tooltip is,
// with no data for a tree's leaf that gives no value. It walks the spec as given, so it relies on the
// chart having been laid out, and so validated, first.
function leafRows(node: TreeNode, above: readonly string[]): [string, number | null][] {
  return (node.children ?? []).flatMap((child): [string, number | null][] => {
    const names = [...above, child.name];
    if (Object.hasOwn(child, 'children') && child.children !== undefined) return leafRows(child, names);
    return [[hierarchyPath(names), Object.hasOwn(child, 'value') ? (child.value ?? null) : null]];
  });
}
type Cell = ChartValue | null;
// A value as the table writes it: a number formatted, a date or category as given.
function written(value: Cell, format: (value: number) => string): string {
  return value === null ? 'No data' : typeof value === 'number' ? format(value) : value;
}
// An event's or an item's extent: where it starts, and where it ends when it has an end.
function span({ from, to }: { from: ChartValue; to?: ChartValue | undefined }, format: (value: number) => string): string {
  return to === undefined ? written(from, format) : `${written(from, format)} – ${written(to, format)}`;
}
// A cell's place on an axis: a category, a hexagon's column or row, or a stretch from one value to
// another.
function place(at: ChartValue | CellPlace, format: (value: number) => string): string {
  return typeof at === 'object' ? span({ from: at[0], to: at[1] }, format) : written(at, format);
}
// One row per value, against the band axis' category where there is one.
function plainRows(name: string, data: readonly (Cell | readonly Cell[])[], categories: readonly string[], format: (value: number) => string) {
  return data.map((value, i) => [
    name,
    categories[i] ?? String(i + 1),
    typeof value === 'object' && value !== null ? value.map((cell) => written(cell, format)).join(' · ') : written(value, format),
  ]);
}
function unknownSeries(series: never): never {
  throw new Error(`Unknown series type: ${String((series as { type?: unknown }).type)}`);
}
/**
 * A table whose first column names its rows: a caption, a header cell for each column, and a header
 * cell for each row's first value. `captionClass` styles the caption, as `visually-hidden` hides it.
 */
export function tableHtml(
  caption: string,
  columns: readonly string[],
  rows: readonly (readonly string[])[],
  captionClass?: string,
) {
  const head = columns.map((column) => `<th scope="col">${escape(column)}</th>`).join('');
  const cell = (value: string, i: number) => (i ? `<td>${escape(value)}</td>` : `<th scope="row">${escape(value)}</th>`);
  const body = rows.map((row) => `<tr>${row.map(cell).join('')}</tr>`).join('');
  const captionTag = captionClass ? `<caption class="${escape(captionClass)}">` : '<caption>';
  return `<table>${captionTag}${escape(caption)}</caption><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>`;
}
/** A chart that is part of a figure. */
type ChartInFigure = PanelSpec | Extract<InsetSpec, { series: unknown }>;

/** Every chart of a figure, each panel's before those of its insets. A finished drawing is none: its data are not in the spec. */
export const chartsIn = ({ panels }: PanelsSpec): ChartInFigure[] =>
  panels.flatMap((panel) => [panel, ...(panel.insets ?? [])]).flatMap((part) => (part.series ? [part] : []));
// A chart's numbers as a collapsed table beside it, or those of each chart of a figure, under its title.
export function dataTable(title: string, spec: ChartSpec | PanelsSpec) {
  const columns = ['Series', 'Point', 'Value'];
  const tables = 'panels' in spec
    ? chartsIn(spec).map((chart, i) => {
        const name = chart.title ?? `Chart ${i + 1}`;
        return `<h3>${escape(name)}</h3>${tableHtml(`${title}, ${name} data`, columns, dataRows(chart), 'visually-hidden')}`;
      })
    : [tableHtml(`${title} data`, columns, dataRows(spec), 'visually-hidden')];
  return `<details class="dashboard-code dashboard-data"><summary>View data</summary><div class="table-scroll">${tables.join('')}</div></details>`;
}
