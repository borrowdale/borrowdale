import type { SketchStyle } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { layoutCalendar } from './calendar.js';
import { layoutCartesian, legendOf, legendSymbol, type LegendShape } from './cartesian.js';
import { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { colorItem, entryItem, noValueItem, placeLegend, type LegendEntry } from './legend.js';
import { drawTitle, finished } from './page.js';
import { INK, paints, TEXT_PALETTE, type Palette, type Paint } from './palette.js';
import { layoutGauge } from './gauge.js';
import { layoutUnits } from './units.js';
import { unitSymbol } from './units-series.js';
import { layoutFunnel } from './funnel.js';
import { layoutLiquid } from './liquid.js';
import { layoutVenn } from './venn.js';
import { layoutGraph } from './graph.js';
import { graphLegendItems } from './graph-nodes.js';
import { layoutHierarchy } from './hierarchy.js';
import { layoutPie } from './pie.js';
import { layoutParallelCoordinates, layoutParallelSets } from './parallel.js';
import { layoutPolar, polarLegendOf } from './polar.js';
import { layoutTimeline } from './timeline.js';
import { layoutWordCloud } from './word-cloud.js';
import { wordCloudLegendItems } from './word-cloud-series.js';
import type { ChartLayout, ChartSpec, LayoutChartOptions, Marker } from './types.js';
import { encodingOf } from './color-axis.js';
import { checkChart, type CheckedChart, type System } from './validate.js';

// The paint of a series coloured by value: never drawn, as its cells take the colour axis' colours
// and the legend shows the axis in place of an entry for it.
export const BY_VALUE_PAINT: Paint = { color: INK, hachureAngle: 0 };

export const LAYOUT_OPTIONS: Record<keyof LayoutChartOptions, true> = { font: true };

/**
 * Validates a chart and places every part of it: measures all text, picks scales and ticks, and
 * draws every shape. The result is data for the renderers, the same in every JavaScript engine.
 * Throws an error naming the place in the spec for anything that cannot be drawn.
 */
export function layoutChart(spec: ChartSpec, options: LayoutChartOptions = {}): ChartLayout {
  const { font } = ownOptions(options, LAYOUT_OPTIONS);
  const chart = checkChart(spec, font);
  const drawing = new Drawing(chart);
  const entries = legendEntries(chart);

  const rect = drawLegend(drawing, chart, entries, drawTitle(drawing, chart));

  layoutSystem(drawing, chart, rect, entries);
  return finished(drawing, chart);
}

/** Lays out what a chart shows into `rect`, in its coordinate system, each series or name in the paint of its entry. */
export function layoutSystem(drawing: Drawing, chart: CheckedChart, rect: Rect, entries: readonly LegendEntry[]): void {
  const entryPaints = entries.map((entry) => entry.paint);
  // A system that lists names in its legend paints each named value by its name.
  const paintOf = new Map(entries.map((entry) => [entry.name, entry.paint]));
  switch (chart.system) {
    case 'cartesian':
      layoutCartesian(drawing, chart, rect, entryPaints);
      break;
    case 'polar':
      layoutPolar(drawing, chart, rect, entryPaints);
      break;
    case 'pie':
      layoutPie(drawing, chart, rect, paintOf);
      break;
    case 'gauge':
      layoutGauge(drawing, chart, rect, entryPaints);
      break;
    case 'timeline':
      layoutTimeline(drawing, chart, rect, entryPaints);
      break;
    case 'calendar':
      layoutCalendar(drawing, chart, rect);
      break;
    case 'units':
      layoutUnits(drawing, chart, rect, paintOf);
      break;
    case 'funnel':
      layoutFunnel(drawing, chart, rect, paintOf);
      break;
    case 'liquid':
      layoutLiquid(drawing, chart, rect, entryPaints);
      break;
    case 'venn':
      layoutVenn(drawing, chart, rect, paintOf);
      break;
    case 'hierarchy':
      layoutHierarchy(drawing, chart, rect, paintOf);
      break;
    case 'graph':
      layoutGraph(drawing, chart, rect, paintOf);
      break;
    case 'wordCloud':
      layoutWordCloud(drawing, chart, rect, paintOf);
      break;
    case 'parallelCoordinates':
      layoutParallelCoordinates(drawing, chart, rect, entryPaints);
      break;
    case 'parallelSets':
      layoutParallelSets(drawing, chart, rect, paintOf);
      break;
    default:
      unknownSystem(chart);
  }
}

/**
 * What each system's legend lists: the names in its series' data, or its series. A system missing
 * here fails to compile.
 */
const LEGENDS = {
  cartesian: 'series',
  polar: 'series',
  pie: 'names',
  gauge: 'series',
  timeline: 'series',
  calendar: 'series',
  units: 'names',
  funnel: 'names',
  liquid: 'series',
  venn: 'names',
  hierarchy: 'names',
  graph: 'names',
  wordCloud: 'names',
  parallelCoordinates: 'series',
  parallelSets: 'names',
} as const satisfies Record<System, 'names' | 'series'>;

type NamedSystem = { [S in System]: (typeof LEGENDS)[S] extends 'names' ? S : never }[System];

/**
 * The palette a system's legend entries take where it is not the marks': a word cloud's words are
 * text.
 */
export const LEGEND_PALETTES: Partial<Record<System, Palette>> = { wordCloud: TEXT_PALETTE };

/** A chart whose legend lists names. */
type NamedChart = Extract<CheckedChart, { system: NamedSystem }>;

const listsNames = (chart: CheckedChart): chart is NamedChart => LEGENDS[chart.system] === 'names';

/**
 * What a series lists in the legend by name: its data, then the parts a pie breaks a slice out into,
 * each with the symbol a unit chart draws its units as. A ring draws segments, shown by a box.
 */
function namedItems(entry: NamedChart['series'][number]): NamedItem[] {
  // A legend item whose error path ends at `.name`.
  const named = (item: { name: string; color: string | undefined; path: string }) =>
    ({ ...item, namePath: `${item.path}.name`, symbol: undefined });
  // A Venn diagram lists its sets, not the overlaps its data also holds.
  if (entry.type === 'venn') {
    return entry.sets.map((set) => named({ name: set.name, color: set.color, path: `${entry.path}.data[${set.index}]` }));
  }
  // A hierarchy lists the branches below its root, which every node below takes its colour from.
  if (entry.type === 'hierarchy') {
    return entry.root.children.map((branch) => named({ name: branch.name, color: branch.color, path: branch.path }));
  }
  // A graph lists its groups and the nodes outside them, which every node and edge takes its colour from.
  if (entry.type === 'graph') {
    return graphLegendItems(entry.nodes).map(named);
  }
  if (entry.type === 'wordCloud') {
    return wordCloudLegendItems(entry).map(named);
  }
  // Parallel sets list the first dimension's categories whose rows add up to more than 0, which colour the
  // ribbons: each name is the category itself, and takes no colour of its own.
  if (entry.type === 'parallelSets') {
    return entry.legendCategories.map(({ name, path }) => ({ name, color: undefined, path, namePath: path, symbol: undefined }));
  }
  const symbolOf = (item: { symbol?: Marker | undefined }) =>
    entry.type === 'units' && entry.display !== 'ring' ? unitSymbol(entry.display, item.symbol) : undefined;
  const items = (data: readonly { name: string; color: string | undefined; symbol?: Marker | undefined }[], path: string) =>
    data.map((item, i) => ({ ...named({ name: item.name, color: item.color, path: `${path}.data[${i}]` }), symbol: symbolOf(item) }));
  const parts = 'breakout' in entry && entry.breakout ? items(entry.breakout.data, `${entry.path}.breakout`) : [];
  return [...items(entry.data, entry.path), ...parts];
}

/**
 * A name a legend lists: its colour, if its own, `path` where a colour would go, `namePath` where its name
 * is, and the symbol it is drawn with.
 */
interface NamedItem {
  name: string;
  color: string | undefined;
  path: string;
  namePath: string;
  symbol: Marker | undefined;
}

/** An entry before it has its colour and hatching: a figure of several charts lists the names of all of them first. */
export interface ListedEntry extends Omit<LegendEntry, 'paint'> {
  /** Its own colour, if the spec gives one, and where one would go. */
  color: string | undefined;
  colorPath: string;
  /** Whether the colour axis colours it instead. */
  byValue: boolean;
}

/** The entries of a chart, each with its colour and hatching. */
export function legendEntries(chart: CheckedChart): LegendEntry[] {
  const listed = listedEntries(chart);
  // A series coloured by value takes its colours from the colour axis, so it takes no palette pair.
  const painted = paints(listed.filter((entry) => !entry.byValue).map(({ color, colorPath }) => ({ color, path: colorPath })), LEGEND_PALETTES[chart.system]);
  let next = 0;
  return listed.map((entry) => ({ ...entry, paint: entry.byValue ? BY_VALUE_PAINT : painted[next++]! }));
}

/**
 * One entry per name in the series' data, in the order they first appear, where the system lists
 * names, else one per series.
 */
export function listedEntries(chart: CheckedChart): ListedEntry[] {
  if (listsNames(chart)) {
    const first = new Map<string, NamedItem & { style: SketchStyle }>();
    for (const entry of chart.series) {
      for (const item of namedItems(entry)) {
        if (!first.has(item.name)) {
          first.set(item.name, { ...item, style: entry.style });
        }
      }
    }
    return [...first.values()].map(({ name, namePath, color, path, style, symbol }) =>
      ({ name, path: namePath, color, colorPath: path, byValue: false, line: false, dash: undefined, style, symbol }));
  }
  const shapes = legendShapes(chart);
  const series: readonly CheckedChart['series'][number][] = chart.series;
  return series.map((entry, i) => {
    const dash = 'dash' in entry ? entry.dash : undefined;
    const { line, symbol } = shapes[i]!;
    return {
      name: entry.name, path: `${entry.path}.name`, color: entry.color, colorPath: entry.path, byValue: encodingOf(entry) !== undefined,
      line, dash, style: entry.style, symbol,
    };
  });
}

/**
 * How each series of a chart whose legend lists its series is shown there: a cartesian series as it is
 * drawn, a polar one by a line or its symbol, a parallel coordinates series by a line, and any other by
 * its symbol or a hatched box. A system missing here fails to compile.
 */
function legendShapes(chart: Exclude<CheckedChart, NamedChart>): LegendShape[] {
  const symbolOf = (entry: CheckedChart['series'][number]) => legendSymbol('symbol' in entry ? entry.symbol : undefined);
  switch (chart.system) {
    case 'cartesian':
      return chart.series.map(legendOf);
    case 'polar':
      return chart.series.map((entry) => ({ line: polarLegendOf(entry) === 'line', symbol: symbolOf(entry) }));
    case 'parallelCoordinates':
      return chart.series.map(() => ({ line: true, symbol: undefined }));
    case 'gauge':
    case 'timeline':
    case 'calendar':
    case 'liquid':
      return chart.series.map((entry) => ({ line: false, symbol: symbolOf(entry) }));
    default:
      return unknownSystem(chart);
  }
}

function unknownSystem(chart: never): never {
  throw new Error(`Unknown chart system: ${String((chart as { system?: unknown }).system)}`);
}

/**
 * Draws a chart's legend inside `rect`, and returns the room it leaves. It shows the entries, less those of
 * series coloured by value, then the colour axis, then a "no value" swatch where some cell has none. It stands at
 * the top by default with two or more items, or a colour axis, and is left out otherwise.
 */
function drawLegend(drawing: Drawing, chart: CheckedChart, entries: readonly LegendEntry[], rect: Rect): Rect {
  // Named entries are the series' data; other entries are series, less those coloured by value.
  const encodings = listsNames(chart) ? [] : chart.series.map(encodingOf);
  const shown = entries.filter((_, i) => encodings[i] === undefined);
  const missing = encodings.some((encoding) => encoding?.missing);
  const count = shown.length + (chart.color ? 1 : 0) + (missing ? 1 : 0);
  const byDefault = count >= 2 || chart.color ? 'top' : 'none';
  const { rest, draw } = placeLegend(drawing, rect, chart.legend, byDefault, (row) => [
    ...shown.map((entry) => entryItem(drawing, entry, row)),
    ...(chart.color ? [colorItem(drawing, chart.color, row)] : []),
    ...(missing ? [noValueItem(drawing)] : []),
  ]);
  draw();
  return rest;
}
