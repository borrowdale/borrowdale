import { describe, expect, it } from 'vitest';
import type { InsetSpec, PanelSpec } from '@borrowdale/charts';
import { InvalidChartError } from '@borrowdale/charts';
import { barPanel, layingPanels, linear, linePanel } from './support/panels.js';

/** A line of 60,000 points: a figure takes 100,000. */
const longLine: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: Array.from({ length: 60_000 }, (_, i) => [i, 0]) }] };
/** 1,000 categories in each of 11 rows: a figure takes 10,000. */
const manyCategories = Array.from({ length: 11 }, (_, row): PanelSpec => ({ row, ...barPanel('A', Array.from({ length: 1000 }, (_, i) => `c${i}`), Array(1000).fill(1)) }));
/** 1,000 ticks in each of 11 rows, made by a step. */
const manyTicks = Array.from({ length: 11 }, (_, row): PanelSpec =>
  ({ row, axes: { x: linear({ step: 1, min: 0, max: 999 }), y: linear() }, series: [{ type: 'scatter', name: 'A', data: [[0, 0]] }] }));
/** Twelve axes of 1,000 categories each. */
const parallel: PanelSpec = {
  axes: { dimensions: Array.from({ length: 12 }, (_, i) => ({ name: `d${i}`, type: 'band' as const, categories: Array.from({ length: 1000 }, (_, k) => `c${k}`) })) },
  series: [{ type: 'parallelCoordinates', name: 'P', data: [{ values: Array(12).fill('c0') }] }],
};
/** 300 long words that find their places late. */
const slowCloud: PanelSpec = { series: [{
  type: 'wordCloud', name: 'W', shape: 'ellipse', angles: [45, -45], fontSizes: [16, 16],
  data: Array.from({ length: 300 }, (_, i) => ({ name: `w${i}_${'mw'.repeat(50)}`.slice(0, 100), value: 1 })),
}] };
/** 3,000 dots, whose rough strokes take more than half of what a figure may draw. */
const manyDots: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'scatter', name: 'A', data: Array.from({ length: 3000 }, (_, i) => [i % 60, i / 60]) }] };

/** 99 small insets in rows of ten, from the top left of a plot. */
const manyInsets = Array.from({ length: 99 }, (_, i): InsetSpec => {
  const [left, top] = [0.01 + (i % 10) * 0.045, 0.01 + Math.floor(i / 10) * 0.045];
  return { left, top, right: 0.96 - left, bottom: 0.96 - top, series: [{ type: 'pie', name: 'P', data: [{ name: 'a', value: 1 }] }] };
});
const bare = { x: linear({ min: 0, max: 1.01, hidden: true }), y: linear({ min: 0, max: 1.01, hidden: true }) };
/** 3,000 dots in the lower half of their plot. */
const dotsBelow: PanelSpec = { axes: bare, series: [{ type: 'scatter', name: 'A', data: Array.from({ length: 3000 }, (_, i) => [(i % 60) / 60, i / 6000]) }] };
/** A line of so many points back and forth between two corners. The extent of each part has the small insets in it, though no part comes near one. */
const backAndForth = (points: number): Pick<PanelSpec, 'axes' | 'series'> => ({ axes: bare, series: [{ type: 'xyLine', name: 'A', data: Array.from({ length: points }, (_, i) => (i % 2 === 0 ? [i / 8_000_000, 0] : [1, 1 - i / 8_000_000])) }] });
/** One over the whole plot of its panel, under all others. */
const wholePlot = (points: number): InsetSpec => ({ left: 0, right: 0, top: 0, bottom: 0, covered: 'hide', ...backAndForth(points) });

/** 1,000 ticks in the first of 11 rows, which the others then have from it. */
const handedTicks = Array.from({ length: 11 }, (_, row): PanelSpec => ({ row, ...linePanel('A', row === 0 ? { ticks: Array.from({ length: 1000 }, (_, i) => i / 200) } : {}) }));
/** 1,000 categories without a value in each of 10 rows, as many as a figure may have. */
const tenThousand = Array.from({ length: 10 }, (_, row): PanelSpec =>
  ({ row, axes: { x: { type: 'band', categories: Array.from({ length: 1000 }, (_, i) => `c${i}`) }, y: linear({ hidden: true }) }, series: [{ type: 'line', name: 'A', data: Array(1000).fill(null) }] }));
/** A text mark for each of 4,000 boxes: a figure writes 10,000. */
const boxes: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'market', display: 'pointFigure', name: 'P', boxSize: 1, data: [0, 4000] }] };
/** Six contour series of 100 levels, each asked of 89,401 cells: 54 million in all, of the 100 million a figure traces. */
const manyLevels: PanelSpec = { axes: { x: linear(), y: linear() }, series: Array.from({ length: 6 }, (_, i) => ({
  type: 'contour', display: 'lines', color: '#222222', name: `S${i}`, interpolate: 'nearest', columns: 300,
  levels: Array.from({ length: 100 }, (_, k) => 2 + k / 2), data: Array.from({ length: 400 }, (_, k) => [k % 20, Math.floor(k / 20), k === 0 ? 60 : 1] as const),
})) };

const quoted = (index: number) => `${'"'.repeat(96)}${String(index).padStart(4, '0')}`;
/** 5,000 tooltips of quotes, which are written in six characters each: some 5 million in all, of the 8 million a figure writes. */
const longTooltips: PanelSpec = {
  axes: { x: { type: 'band', categories: Array.from({ length: 1000 }, (_, i) => quoted(i)) }, y: linear({ format: { prefix: '"'.repeat(10), suffix: '"'.repeat(10) } }) },
  series: Array.from({ length: 5 }, (_, i) => ({ type: 'interval', name: quoted(i), color: '#336699', data: Array(1000).fill([1, 1]) })),
};
/** A line of 50,000 points whose every segment repeats a long dash: some 5 million characters. */
const longDashes: PanelSpec = { axes: { x: linear(), y: linear() }, style: { roughness: 0, strokeLineDash: Array(16).fill(1.234) }, series: [{
  type: 'xyLine', name: 'S', data: Array.from({ length: 50_000 }, (_, i) => [i, i % 7] as const), segments: Array(49_999).fill({ strokeWidth: 1 }),
}] };

/** 100 contours of two samples each. Without a legend each fills in 300 by 300 places: the most that one chart can. */
const manyFields: PanelSpec = { axes: { x: linear({ hidden: true }), y: linear({ hidden: true }) }, series: Array.from({ length: 100 }, (_, i) => ({
  type: 'contour', display: 'lines', color: '#222222', levels: [5], name: `S${i}`, interpolate: 'nearest', columns: 300, data: [[0, 0, 1], [1, 1, 1]] as const,
})) };
const leaves = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `l${i}`, value: i < 5 ? 100 : 1 }));
/** 2,000 nodes, 100 to a parent as far as they go: dividing them compares 19.7 million pairs of cells. */
const fullTree: PanelSpec = { series: [{ type: 'hierarchy', display: 'voronoi', name: 'T', padding: 50, data: { name: 'root', children: Array.from({ length: 100 }, (_, i) =>
  ({ name: `b${i}`, color: '#336699', ...(i < 19 ? { children: leaves(i < 18 ? 100 : 99) } : { value: 300 }) })) } }] };

/** Graphs of 300 nodes, one to a row: a figure takes 7,500 nodes of networks, which are 25 of them. */
const graphs = (count: number, display: 'network' | 'tangledTree') => Array.from({ length: count }, (_, row): PanelSpec => ({
  row, series: [{ type: 'graph', display, name: 'G', nodes: Array.from({ length: 300 }, (_, i) => ({ name: `n${i}` })), data: [{ source: 'n0', target: 'n1' }] }],
}));
/** Two nodes that only its edge names, in a row of its own. */
const oneEdge: PanelSpec = { row: 30, series: [{ type: 'graph', display: 'network', name: 'G', data: [{ source: 'a', target: 'b' }] }] };
/** A mistake in a panel after the others, which is found once theirs are counted: what they hold is allowed. */
const mistaken: PanelSpec = { row: 31, ...linePanel('A', { step: -1 }) };

describe('the limits of a figure', () => {
  it('counts the data points of all its panels', () => {
    expect(layingPanels([longLine, { row: 1, ...longLine }])).toThrow(new InvalidChartError('panels[1].series', 'bring the figure to at least 120000 data points in all, more than 100000'));
  });

  it('counts the categories that its panels list', () => {
    expect(layingPanels(manyCategories)).toThrow(
      new InvalidChartError('panels[10].axes', 'bring the figure to at least 11000 categories and ticks, more than the 10000 it may have'));
  });

  it('counts the ticks that a step makes', () => {
    expect(layingPanels(manyTicks, { height: 2000 })).toThrow(/^Invalid chart: panels\[\d+\]\.axes bring the figure to at least \d+ categories and ticks/);
  });

  it('counts the categories of parallel axes', () => {
    expect(layingPanels([parallel])).toThrow(new InvalidChartError('panels[0].axes', 'bring the figure to at least 12000 categories and ticks, more than the 10000 it may have'));
  });

  it('counts the nodes of all its networks', () => {
    expect(layingPanels([...graphs(25, 'network'), oneEdge])).toThrow(new InvalidChartError('panels[25].series', 'bring the figure to at least 7502 nodes of networks, more than the 7500 it may have'));
    expect(layingPanels([...graphs(25, 'network'), mistaken])).toThrow(/^Invalid chart: panels\[25\]\.axes\.x\.step/);
  });

  it('counts no nodes of other graphs', () => {
    expect(layingPanels([...graphs(26, 'tangledTree'), mistaken])).toThrow(/^Invalid chart: panels\[26\]\.axes\.x\.step/);
  });

  // The words of each cloud take some 180 million steps to place.
  it('has one budget for placing the words of all its panels', { timeout: 30_000 }, () => {
    expect(layingPanels([slowCloud, { column: 1, ...slowCloud }], { width: 6000, height: 2000 })).toThrow('Drawing too complex (more than 200000000 steps placing words)');
  });

  // Each panel alone is within the limit.
  it('has one budget for the strokes of all its panels', () => {
    expect(layingPanels([manyDots], { style: {} })).not.toThrow();
    expect(layingPanels([manyDots, { row: 1, ...manyDots }], { style: {} })).toThrow('Drawing too complex (more than 400000 operations)');
  });

  it('has one limit for the text of all its panels', { timeout: 30_000 }, () => {
    expect(layingPanels([longTooltips])).not.toThrow();
    expect(layingPanels([longTooltips, { row: 1, ...longTooltips }])).toThrow('Drawing too complex (more than 8000000 characters of labels and tooltips)');
  });

  it('has one limit for the colours and dashes of all its panels', { timeout: 30_000 }, () => {
    expect(layingPanels([longDashes])).not.toThrow();
    expect(layingPanels([longDashes, { row: 1, ...longDashes }])).toThrow('Drawing too complex (more than 8000000 characters of colours and dashes)');
  });

  it('lays out 10,000 categories, however often it measures them', () => {
    expect(layingPanels(tenThousand, { width: 2000, height: 2000 })).not.toThrow();
  });

  // Reading the dots again for every inset would take half a minute.
  it('finds what insets cover without reading their panel again for each', () => {
    expect(layingPanels([{ ...dotsBelow, insets: manyInsets }], { width: 1000, height: 1000, legend: 'none', style: {} })).not.toThrow();
  });

  // 98 insets try some 27 million of the panel, and then 10 million of the first inset.
  it('has one limit for finding what its insets cover of a panel and of each other', { timeout: 60_000 }, () => {
    expect(layingPanels([{ ...backAndForth(70_000), insets: [wholePlot(25_000), ...manyInsets.slice(1)] }], { width: 2000, height: 2000, legend: 'none' })).toThrow('Drawing too complex (more than 30000000 outlines and curves tried to find what insets cover)');
  });

  it('counts the ticks that its panels have from each other', () => {
    expect(layingPanels(handedTicks, { share: { x: 'column' }, height: 2000 })).toThrow(new InvalidChartError('panels[10].axes', 'bring the figure to at least 11000 categories and ticks, more than the 10000 it may have'));
  });

  it('counts the text marks of all its panels', () => {
    expect(layingPanels([boxes, { row: 1, ...boxes }])).not.toThrow();
    expect(layingPanels([boxes, { row: 1, ...boxes }, { row: 2, ...boxes }])).toThrow('Drawing too complex (more than 10000 data labels, text marks and images)');
  });

  it('has one budget for tracing the contours of all its panels', { timeout: 30_000 }, () => {
    expect(layingPanels([manyLevels, { row: 1, ...manyLevels }], { width: 1000, height: 2000 })).toThrow('Drawing too complex (more than 100000000 cells traced for contours)');
  });

  it('has one budget for filling in the fields of all its panels, which one chart can use up', { timeout: 60_000 }, () => {
    expect(layingPanels([manyFields], { width: 1000, height: 1000, legend: 'none' })).not.toThrow();
    expect(layingPanels([manyFields, { row: 1, ...manyFields }], { width: 1000, height: 2000, legend: 'none' })).toThrow('Drawing too complex (more than 9000000 places filled in from samples)');
  });

  it('has one budget for dividing the Voronoi treemaps of all its panels, which one chart stays within', { timeout: 60_000 }, () => {
    expect(layingPanels([fullTree], { width: 1250, height: 1250 })).not.toThrow();
    expect(layingPanels([fullTree, { row: 1, ...fullTree }], { width: 1250, height: 2500 })).toThrow('Drawing too complex (more than 20000000 pairs of cells compared for Voronoi treemaps)');
  });
});
