import { describe, expect, it } from 'vitest';
import type { ChartLayout, ChartSpec, PanelSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart } from '@borrowdale/charts';
import { PAD } from '../src/frame.js';
import { layoutPanels } from '../src/panels.js';
import type { ChartNode } from '../src/types.js';
import { barPanel, EXACT, figure, groupsOf, layingPanels, linear, linePanel, plotsOf, strokesOf, textsOf } from './support/panels.js';

const sessions = Array.from({ length: 30 }, (_, i) => i);
const closes = sessions.map((i) => 1200 + 8 * i - (i % 4) * 11);
/** Prices, volume and an oscillator over the same sessions, whose labels are 1,300, 10,000 and 70 wide. */
const stock: PanelSpec[] = [
  { axes: { x: linear(), y: linear({ title: 'Price' }) }, series: [{ type: 'market', display: 'candlestick', name: 'Price', data: closes.map((close) => [close - 6, close + 9, close - 10, close]) }] },
  { row: 1, axes: { x: linear(), y: linear() }, series: [{ type: 'market', display: 'volume', name: 'Volume', data: sessions.map((i) => 4000 + 300 * i) }] },
  { row: 2, axes: { x: linear(), y: linear({ min: 0, max: 100, ticks: [30, 70] }) }, series: [{ type: 'market', display: 'rsi', name: 'RSI', data: closes }] },
];
const stockFigure = figure(stock, { rows: [3, 1, 1], share: { x: 'column' } });

const observed: [number, number][] = [[1, 10], [4, 25], [6, 18], [9, 40]];
/** A histogram, whose bars keep no room at the ends of the axis, over bubbles, which keep a lot. */
const edges: PanelSpec[] = [
  { axes: { x: linear(), y: linear() }, series: [{ type: 'histogram', name: 'Counts', edges: [0, 2, 4, 6, 8, 10], data: observed.map(([x]) => x) }] },
  { row: 1, axes: { x: linear(), y: linear() }, series: [{ type: 'bubble', name: 'Sizes', data: observed.map(([x, y]) => [x, y, y]) }] },
];

const months = ['Jan', 'Feb', 'Mar'];
/** Five panels in a grid of three by two, so that the last cell is empty. */
const cities = ['Oslo', 'Paris', 'Madrid', 'Vienna', 'Athens'].map((title, i): PanelSpec =>
  ({ column: i % 3, row: Math.floor(i / 3), title, ...barPanel('Rain', months, [i + 1, 5, 9 - i]) }));
const cityFigure = figure(cities, { share: { x: 'all', y: 'all' } });

const pie: PanelSpec = { series: [{ type: 'pie', name: 'Share', data: [{ name: 'Tea', value: 3 }, { name: 'Milk', value: 1 }] }] };
const words: PanelSpec = { series: [{ type: 'wordCloud', name: 'Words', data: [{ name: 'leaf', value: 9, group: 'Tea' }, { name: 'bean', value: 5, group: 'Coffee' }] }] };

/** The left edge and the right edge of every plot. */
const across = (layout: ChartLayout) => plotsOf(layout).map(({ left, right }) => [left, right]);
/** The top edge and the bottom edge of every plot. */
const down = (layout: ChartLayout) => plotsOf(layout).map(({ top, bottom }) => [top, bottom]);

describe('the plots of a figure', () => {
  it('start and end at the same x in a column, whatever room their labels take', () => {
    const [prices, volume, strength] = across(stockFigure);

    expect(volume).toEqual(prices);
    expect(strength).toEqual(prices);
  });

  it('start and end at the same y in a row', () => {
    const [first, second] = down(figure([linePanel('A', { title: 'Two lines of room' }), { column: 1, ...linePanel('B', { labelAngle: 60, format: { suffix: ' metres' } }) }]));

    expect(second).toEqual(first);
  });

  it('take the room by the shares of the columns, labels aside', () => {
    const [[left, middle], [start, end]] = across(figure([linePanel('A'), { column: 1, ...linePanel('B', {}, { format: { suffix: ' thousand' } }) }], { columns: [3, 1] })) as [[number, number], [number, number]];

    expect((middle - left) / (end - start)).toBeCloseTo(3, 2);
  });

  it('take equal shares for as many columns and rows as the panels use', () => {
    const [first, , last] = across(figure([linePanel('A'), { column: 2, ...linePanel('C') }, { row: 1, columnSpan: 3, ...linePanel('B') }])) as [number[], number[], number[]];

    expect(first[0]).toBe(last[0]);
    expect((last[1]! - last[0]!) / (first[1]! - first[0]!)).toBeGreaterThan(3);
  });

  it('reach from the first of the columns a panel spans to the last', () => {
    const [first, second, wide] = across(figure([linePanel('A'), { column: 1, ...linePanel('B') }, { row: 1, columnSpan: 2, ...linePanel('C') }])) as [number[], number[], number[]];

    expect(wide).toEqual([first[0], second[1]]);
  });

  it('are apart by the gap, and fill the figure, where nothing is written beside them', () => {
    const hidden = { hidden: true };
    const [[left, end], [start, right]] = figureEdges([linePanel('A', hidden, hidden), { column: 1, ...linePanel('B', hidden, hidden) }], 40) as [[number, number], [number, number]];

    expect(start - end).toBeCloseTo(40, 2);
    expect([left, right]).toEqual([PAD, 600 - PAD]);
  });
});

/** The left and right ends of the first mark of each panel, on plots with no axes to read them off. */
function figureEdges(panels: PanelSpec[], gap: number): [number, number][] {
  return groupsOf(figure(panels, { gap })).map(({ x, nodes }) => {
    const paths = nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths : []));
    // Every other number of a path is an x.
    const xs = paths.flatMap(({ d }) => d.match(/-?[\d.]+/g)!.filter((_, i) => i % 2 === 0).map((at) => Number(at) + x));
    // A line keeps 3 units inside its plot at each end.
    return [Math.min(...xs) - 3, Math.max(...xs) + 3];
  });
}

describe('a shared axis', () => {
  it('shows equal values at the same place, beside marks that need more room at its ends', () => {
    const [counts, sizes] = plotsOf(figure(edges, { share: { x: 'column' } }));

    expect(counts!.xs).toEqual(sizes!.xs);
    expect(counts!.xs[0]! - counts!.left).toBeGreaterThan(5);
  });

  it('spans the data of every panel that shares it', () => {
    const far: PanelSpec = { row: 1, axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'B', data: [[40, 1], [90, 2]] }] };

    expect(textsOf(figure([linePanel('A'), far], { share: { x: 'column' } }))[1]).toContain('80');
    expect(textsOf(figure([linePanel('A'), far]))[1]).not.toContain('0');
  });

  it('is labelled on the lowest panel of each column, also above an empty cell', () => {
    expect(textsOf(cityFigure).map((texts) => texts.includes('Feb'))).toEqual([false, false, true, true, true]);
  });

  it('is labelled on the first panel of each row', () => {
    expect(textsOf(cityFigure).map((texts) => texts.includes('5'))).toEqual([true, false, false, true, false]);
  });

  it('keeps its line and its gridlines where another panel has the labels', () => {
    const [first, second] = plotsOf(cityFigure);

    expect(second!.ys).toEqual(first!.ys);
    expect(second!.ys.length).toBeGreaterThan(2);
  });

  it('is shared within a column, and not across columns, by "column"', () => {
    const panels = [linePanel('A'), { row: 1, ...linePanel('B', { max: 8 }) }, { column: 1, ...linePanel('C') }];
    const [first, second, other] = textsOf(figure(panels, { share: { x: 'column' } }));

    expect([first!.includes('8'), second!.includes('8'), other!.includes('8')]).toEqual([false, true, false]);
    expect(other).toContain('5');
  });

  it('is not shared by a panel that spans other columns', () => {
    const panels = [linePanel('A', { max: 8 }), { row: 1, columnSpan: 2, ...linePanel('B') }];

    expect(textsOf(figure(panels, { share: { x: 'column' } })).map((texts) => texts.includes('8'))).toEqual([true, false]);
  });

  // Its labels stand elsewhere than the values of the narrower panels above it.
  it('is labelled above a panel that spans other columns', () => {
    const layout = figure([linePanel('A'), { column: 1, ...linePanel('B') }, { row: 1, columnSpan: 2, ...linePanel('C') }], { share: { x: 'all' } });

    expect(textsOf(layout).map((texts) => texts.includes('5'))).toEqual([true, true, true]);
  });

  it('is labelled beside a panel that spans other rows', () => {
    const whole: PanelSpec = { rowSpan: 2, ...linePanel('A', { hidden: true }) };
    const layout = figure([whole, { column: 1, ...linePanel('B', { hidden: true }) }, { column: 1, row: 1, ...linePanel('C', { hidden: true }) }], { share: { y: 'all' } });

    expect(textsOf(layout).map((texts) => texts.includes('3.0'))).toEqual([true, true, true]);
  });

  it('leaves a second y axis its own scale and labels in every panel', () => {
    const both = (name: string, second: number): PanelSpec => ({
      axes: { x: { type: 'band', categories: months }, y: linear(), y2: linear() },
      series: [{ type: 'bar', name, data: [1, 2, 3] }, { type: 'line', name: `${name} heat`, axis: 'y2', data: [0, second, second] }],
    });
    const [first, last] = textsOf(figure([both('A', 40), { column: 1, ...both('B', 700) }], { share: { y: 'row' } }));

    expect(first).toContain('40');
    expect(last).toContain('600');
  });
});

/** Options that one panel gives and the other has from it, by what the figure then writes. */
const given: [option: string, x: object, written: string][] = [
  ['max', { max: 8 }, '8'],
  ['min', { min: -4 }, '-4'],
  ['step', { step: 2.5 }, '2.5'],
  ['ticks', { ticks: [{ value: 1, label: 'one' }] }, 'one'],
  ['format', { format: { suffix: ' km', decimals: 0 }, step: 1 }, '2 km'],
  ['title', { title: 'Distance' }, 'Distance'],
];

describe('an option of a shared axis', () => {
  it.each(given)('%s, given in the upper panel, holds for the lower one', (_, x, written) => {
    expect(textsOf(figure([linePanel('A', x), { row: 1, ...linePanel('B') }], { share: { x: 'column' } }))[1]).toContain(written);
  });

  it.each(given)('%s may be given in both panels alike', (_, x, written) => {
    expect(textsOf(figure([linePanel('A', x), { row: 1, ...linePanel('B', x) }], { share: { x: 'column' } }))[1]).toContain(written);
  });

  it('leaves the spec as it was', () => {
    const panels = [linePanel('A', { max: 8 }), { row: 1, ...linePanel('B') }];
    const before = structuredClone(panels);
    figure(panels, { share: { x: 'column' } });

    expect(panels).toEqual(before);
  });
});

/** The bars of one stack in a panel, on an axis of shares, each category as wide as its total. */
const marimekko = (data: number[]): PanelSpec =>
  ({ axes: { x: { type: 'band', categories: ['a', 'b'], weights: 'stacks' }, y: linear({ percent: true }) }, series: [{ type: 'bar', name: 'M', stack: 's', data }] });
const weighted = (weights: number[]): PanelSpec =>
  ({ axes: { x: { type: 'band', categories: ['a', 'b'], weights }, y: linear() }, series: [{ type: 'bar', name: 'W', data: [1, 2] }] });
const stacked = (options: object): PanelSpec =>
  ({ axes: { x: { type: 'band', categories: ['a', 'b'] }, y: linear(options) }, series: [{ type: 'area', name: 'S', stack: 's', data: [1, 2] }] });

const ONE_SCALE = 'they share one scale';
const ONE_COLOR = 'a name has one colour in every panel';
/** Two panels, the second under the first, that share x and y and do not agree, and the error that names both. */
const disagreements: [what: string, first: PanelSpec, second: PanelSpec, path: string, problem: string][] = [
  ['min', linePanel('A', { min: 0 }), linePanel('B', { min: -5 }), 'panels[1].axes.x.min', `is -5, but panels[0].axes.x.min is 0: ${ONE_SCALE}`],
  ['title', linePanel('A', { title: 'km' }), linePanel('B', { title: 'miles' }), 'panels[1].axes.x.title', `is "miles", but panels[0].axes.x.title is "km": ${ONE_SCALE}`],
  ['format', linePanel('A', {}, { format: { suffix: 'm' } }), linePanel('B', {}, { format: { suffix: 'k' } }), 'panels[1].axes.y.format', `is not the same as panels[0].axes.y.format: ${ONE_SCALE}`],
  ['type', linePanel('A'), barPanel('B', ['a'], [1]), 'panels[1].axes.x.type', `is "band", but panels[0].axes.x.type is "linear": ${ONE_SCALE}`],
  ['categories', barPanel('A', ['a', 'b'], [1, 2]), barPanel('B', ['b', 'a'], [1, 2]), 'panels[1].axes.x.categories', `is not the same as panels[0].axes.x.categories: ${ONE_SCALE}`],
  ['weights', weighted([1, 2]), weighted([2, 1]), 'panels[1].axes.x.weights', `is not the same as panels[0].axes.x.weights: ${ONE_SCALE}`],
  ['weights from stacks', marimekko([1, 2]), marimekko([2, 1]), 'panels[1].axes.x.weights', `is not the same as panels[0].axes.x.weights: ${ONE_SCALE}`],
  ['percent', stacked({ percent: true }), stacked({}), 'panels[1].axes.y.percent', `is false, but panels[0].axes.y.percent is true: ${ONE_SCALE}`],
  ['baseline', stacked({}), stacked({ baseline: 'silhouette' }), 'panels[1].axes.y.baseline', `is "silhouette", but panels[0].axes.y.baseline is "zero": ${ONE_SCALE}`],
  ['an end and the data', linePanel('A', { max: 5 }), { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'B', data: [[0, 1], [90, 3]] }] }, 'panels[0].axes.x.max', 'is 5, but the data reach 90, in panels[1]'],
  ['two ends', linePanel('A', { max: 9 }), linePanel('B', { min: 12 }), 'panels[0].axes.x.max', 'must be greater than min (12), got 9, with panels[1].axes.x.min'],
  ['a step and ticks', linePanel('A', { step: 1 }), linePanel('B', { ticks: [0, 5] }), 'panels[0].axes.x', 'cannot combine step and ticks, with panels[1].axes.x.ticks'],
];

describe('panels that share axes', () => {
  it.each(disagreements)('have to agree on %s', (_, first, second, path, problem) => {
    expect(layingPanels([first, { row: 1, ...second }], { share: { x: 'all', y: 'all' } })).toThrow(new InvalidChartError(path, problem));
  });

  it('may differ in all of it where they share nothing', () => {
    expect(layingPanels([linePanel('A', { min: 0, title: 'km' }), { row: 1, ...linePanel('B', { min: -5, title: 'miles' }) }])).not.toThrow();
  });
});

describe('a name', () => {
  it('has one colour in every panel, taken where it first appears', () => {
    expect(strokesOf(figure([linePanel('Rain'), { column: 1, ...linePanel('Wind') }, { row: 1, ...linePanel('Rain') }]))).toEqual([['#e69f00'], ['#56b4e9'], ['#e69f00']]);
  });

  it('keeps it in charts of other kinds', () => {
    const [bars, slices] = strokesOf(figure([barPanel('Milk', ['a'], [1]), { column: 1, ...pie }]));

    expect(bars).toEqual(['#e69f00']);
    expect(slices).toEqual(['#56b4e9', '#e69f00']);
  });

  it('takes in every panel the colour that one of them gives it', () => {
    const red: PanelSpec = { row: 1, axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'Rain', color: '#c00000', data: [[0, 1], [1, 2]] }] };

    expect(strokesOf(figure([linePanel('Rain'), red]))).toEqual([['#c00000'], ['#c00000']]);
  });

  it('is written in a word cloud in the text colour of its hue', () => {
    const cloud = groupsOf(figure([linePanel('Coffee'), { column: 1, ...words }]))[1]!;

    expect(fillsOf(cloud.nodes)).toEqual({ leaf: '#3c7da2', bean: '#9e6d00' });
  });

  it('takes the first colour of the palette after a series that a colour axis colours', () => {
    const heat: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'raster', name: 'Depth', data: { x: [0, 1], y: [0, 1], values: [[1, 2], [3, 4]] } }] };

    expect(strokesOf(figure([heat, { column: 1, ...linePanel('Rain') }]))[1]).toEqual(['#e69f00']);
  });
});

/** The colour each text of a word cloud is written in. */
function fillsOf(nodes: readonly ChartNode[]): Record<string, string> {
  return Object.fromEntries(nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [node])).flatMap((node) => (node.kind === 'text' ? [[node.text.text, node.fill]] : [])));
}

const colored = (color: string): PanelSpec => ({ axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', color, data: [[0, 1]] }] });
const styled = (style: object): PanelSpec => ({ axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', style, data: [[0, 1]] }] });
const manyNames = (count: number): PanelSpec[] => Array.from({ length: count }, (_, i) => ({ column: i % 6, row: Math.floor(i / 6), ...linePanel(`name ${i}`) }));

/** Panels, and the error a figure of them throws. */
const refused: [what: string, panels: unknown[], options: object, path: string, problem: string][] = [
  ['a name in two colours', [colored('#aa0000'), { row: 1, ...colored('#00aa00') }], {}, 'panels[1].series[0].color', `is "#00aa00", but panels[0].series[0].color is "#aa0000": ${ONE_COLOR}`],
  ['a name coloured by the style of one series', [styled({}), { row: 1, ...styled({ stroke: '#f00' }) }], {}, 'panels[1].series[0]', `draws "A" with style.stroke "#f00", but panels[0].series[0] with no style.stroke: ${ONE_COLOR}`],
  ['a name coloured by the style of one panel', [styled({}), { row: 1, style: { fill: '#f00' }, ...styled({}) }], {}, 'panels[1].series[0]', `draws "A" with style.fill "#f00", but panels[0].series[0] with no style.fill: ${ONE_COLOR}`],
  ['more names than the palette has pairs', manyNames(29), { width: 2000, height: 2000 }, 'panels[28].series[0]', 'needs a color: the 28 colour and hatching pairs of the palette are used up'],
  ['two panels in one cell', [{ columnSpan: 2, ...linePanel('A') }, { column: 1, ...linePanel('B') }], {}, 'panels[1]', 'takes column 1, row 0, which panels[0] takes too'],
  ['a panel past the last row', [{ row: 1, ...linePanel('A') }], { rows: [1] }, 'panels[0].row', 'takes it to row 1, but rows has 1, counted from 0'],
  ['a panel past the most columns', [{ column: 60, columnSpan: 60, ...linePanel('A') }], {}, 'panels[0].column', 'takes it to column 119, but a figure has at most 100 columns'],
  ['a size in a panel', [{ width: 9, ...linePanel('A') }], {}, 'panels[0].width', "is not allowed: the figure's own width holds for every panel"],
  ['a legend in a panel', [{ legend: 'top', ...linePanel('A') }], {}, 'panels[0].legend', 'can only be "none", got "top": the figure has one legend'],
  ['an unknown key in a panel', [{ colum: 1, ...linePanel('A') }], {}, 'panels[0]', 'has an unknown key, "colum"'],
  ['series beside the panels', [linePanel('A')], { series: [] }, '', 'unknown key "series"'],
  ['no panels', [], {}, 'panels', 'must have 1 to 100 entries, got 0'],
  ['more than 100 panels', Array(101).fill(linePanel('A')), {}, 'panels', 'must have 1 to 100 entries, got 101'],
  ['a way to share that is not one', [linePanel('A')], { share: { x: 'row' } }, 'share.x', 'must be one of column, all, got "row"'],
  ['a mistake in the chart of a panel', [linePanel('A'), { row: 1, ...linePanel('B', { min: 'low' as unknown as number }) }], {}, 'panels[1].axes.x.min', 'must be a number from -1e15 to 1e15, got "low"'],
  ['a style of the figure that hides the colours of a panel', [barPanel('A', ['a'], [1]), { row: 1, axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } }, series: [{ type: 'heatmap', name: 'H', data: [['a', 'b', 1]] }] }],
    { style: { fill: '#f00' } }, 'style.fill', 'is not allowed: series[0] is coloured by value, through the colour axis, in panels[1]'],
  ['plots without room', [linePanel('A'), { column: 1, ...linePanel('B') }], { width: 60 }, '', 'a 60 × 400 chart leaves no room for the plots of its 2 columns'],
  ['a panel without room', [linePanel('A'), { row: 1, ...linePanel('B') }], { rows: [40, 1], height: 260 }, 'panels[1]', 'cannot be drawn: a 600 × 260 chart leaves no room for the plot after its title, legend and labels'],
];

describe('a figure', () => {
  it.each(refused)('refuses %s', (_, panels, options, path, problem) => {
    expect(layingPanels(panels, options)).toThrow(new InvalidChartError(path, problem));
  });

  it('counts the data points of all its panels', () => {
    const many = Array.from({ length: 60_000 }, (_, i): [number, number] => [i, 0]);
    const dense: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: many }] };

    expect(layingPanels([dense, { row: 1, ...dense }])).toThrow(new InvalidChartError('panels[1].series', 'hold at least 120000 data points in all, more than 100000'));
  });

  it('counts the categories that its panels list', () => {
    const wide = (row: number): PanelSpec => ({ row, ...barPanel('A', Array.from({ length: 1000 }, (_, i) => `c${i}`), Array(1000).fill(1)) });

    expect(layingPanels(Array.from({ length: 11 }, (_, row) => wide(row)))).toThrow(
      new InvalidChartError('panels[10].axes', 'have at least 11000 categories and ticks with those of the panels before it, more than 10000'));
  });

  it('counts the ticks that a step makes', () => {
    const ticked = (row: number): PanelSpec => ({ row, axes: { x: linear({ step: 1, min: 0, max: 999 }), y: linear() }, series: [{ type: 'scatter', name: 'A', data: [[0, 0]] }] });

    expect(layingPanels(Array.from({ length: 11 }, (_, row) => ticked(row)), { height: 2000 })).toThrow(/^Invalid chart: panels\[\d+\]\.axes have at least \d+ categories and ticks/);
  });

  // Each panel alone is within the limit.
  it('has one budget for the strokes of all its panels', () => {
    const dots = Array.from({ length: 3000 }, (_, i): [number, number] => [i % 60, i / 60]);
    const dense: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'scatter', name: 'A', data: dots }] };

    expect(layingPanels([dense], { style: {} })).not.toThrow();
    expect(layingPanels([dense, { row: 1, ...dense }], { style: {} })).toThrow('Drawing too complex (more than 400000 operations)');
  });
});

/** A panel with rough strokes, and its chart on its own, 300 by 200. */
const alone: PanelSpec = linePanel('A', { title: 'x' });
const chart: ChartSpec = { width: 300, height: 200, axes: alone.axes, series: alone.series };

describe('a panel', () => {
  it('is its chart, stroke by stroke, in the first cell', () => {
    expect(layoutPanels({ width: 300, height: 200, panels: [alone] }).nodes).toEqual([{ kind: 'group', x: 0, y: 0, nodes: layoutChart(chart).nodes }]);
  });

  it('has strokes of its own in every other cell', () => {
    const [first, second] = groupsOf(figure([linePanel('A'), { column: 1, ...linePanel('A') }], { style: {} }));

    expect(second!.nodes).not.toEqual(first!.nodes);
  });

  it('keeps its strokes when a panel is added beside it', () => {
    const wide = { columns: [1, 1], rows: [1, 1], style: {} };
    const [before] = groupsOf(figure([linePanel('A'), { row: 1, column: 1, ...linePanel('B') }], wide));
    const [after] = groupsOf(figure([linePanel('A'), { row: 1, column: 1, ...linePanel('B') }, { column: 1, ...linePanel('C') }], wide));

    expect(after).toEqual(before);
  });

  it('has its title above its plot, centred on it', () => {
    const layout = figure([{ title: 'North', ...linePanel('A') }]);
    const [plot] = plotsOf(layout);
    const [title] = layout.nodes.flatMap((node) => (node.kind === 'text' ? [node.text] : []));

    expect(title!.text).toBe('North');
    expect(title!.box.x + title!.box.width / 2).toBeCloseTo((plot!.left + plot!.right) / 2, 1);
    expect(title!.box.y).toBeCloseTo(PAD, 1);
    expect(plot!.top).toBeGreaterThan(title!.box.y + title!.box.height);
  });

  it('without axes is as large in a row with titles as in one without', () => {
    const [titled, plain] = groupsOf(figure([{ title: 'North', ...pie }, { row: 1, ...pie }]));

    expect(heightOf(titled!.nodes)).toBeCloseTo(heightOf(plain!.nodes), 1);
  });

  it('takes the style of the figure, under its own', () => {
    const [plain, own] = groupsOf(figure([linePanel('A'), { column: 1, style: { strokeWidth: 7 }, ...linePanel('B') }], { style: { ...EXACT, strokeWidth: 3 } }));

    expect([widthOf(plain!.nodes), widthOf(own!.nodes)]).toEqual([3, 7]);
  });
});

/** How high the marks are together. */
function heightOf(nodes: readonly ChartNode[]): number {
  const paths = nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths : []));
  // Every other number of a path is a y.
  const ys = paths.flatMap(({ d }) => d.match(/-?[\d.]+/g)!.filter((_, i) => i % 2 === 1).map(Number));
  return Math.max(...ys) - Math.min(...ys);
}

/** The width of the first stroke of the first mark. */
function widthOf(nodes: readonly ChartNode[]): number | undefined {
  const [first] = nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : []));
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.strokeWidth : undefined;
}

describe('the layout of a figure', () => {
  it('has the size, the title and every label of its panels', () => {
    const layout = figure([{ title: 'North', ...linePanel('A', { title: 'Days' }) }, { column: 1, ...linePanel('B') }], { title: 'Two shops' });

    expect([layout.width, layout.height, layout.title]).toEqual([600, 400, 'Two shops']);
    expect(layout.labels).toEqual(expect.arrayContaining(['Two shops', 'North', 'Days', '2']));
  });
});
