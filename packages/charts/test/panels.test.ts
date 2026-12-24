import { describe, expect, it } from 'vitest';
import type { ChartLayout, ChartSpec, LinearAxis, PanelSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart } from '@borrowdale/charts';
import { PAD } from '../src/frame.js';
import { layoutPanels } from '../src/panels.js';
import type { ChartNode } from '../src/types.js';
import { handFont } from '../../text/test/support/hand-font.js';
import { markPaths, placedAs, placedTexts, pointsOnCurves, texts } from './support/layout.js';
import { barPanel, EXACT, figure, groupsOf, labelled, layingPanels, linear, linePanel, panelsOf, plotsOf, strokesOf } from './support/panels.js';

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
const spokes: PanelSpec = { axes: { angle: { type: 'band', categories: ['North', 'East', 'South'] }, radius: linear() }, series: [{ type: 'radar', name: 'R', data: [1, 2, 3] }] };
const words: PanelSpec = { series: [{ type: 'wordCloud', name: 'Words', data: [{ name: 'leaf', value: 9, group: 'Tea' }, { name: 'bean', value: 5, group: 'Coffee' }] }] };

/** A line from 0 to 100, beside bars whose names take much of the width. */
const hundred: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: [[0, 1], [100, 3]] }] };
const longNames: PanelSpec = {
  axes: { x: linear(), y: { type: 'band', categories: ['Households that rent from a housing association and heat with gas', 'Others'] } }, series: [{ type: 'bar', name: 'B', data: [3, 5] }],
};

const none = { hidden: true };
const shareX = { share: { x: 'all' } } as const;

/** Bars, and a line on a second y axis with long labels. */
const heated: PanelSpec = {
  axes: { x: { type: 'band', categories: ['a', 'b'] }, y: linear(), y2: linear({ title: 'Heat', format: { suffix: ' thousands' } }) },
  series: [{ type: 'bar', name: 'C', data: [1, 2] }, { type: 'line', name: 'D', axis: 'y2', data: [10, 20] }],
};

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
    const layout = figure([linePanel('A'), { column: 2, ...linePanel('C') }, { row: 1, columnSpan: 3, ...linePanel('B') }]);
    const [first, last] = across(layout) as [number[], number[]];
    const [upper, , lower] = down(layout) as [number[], number[], number[]];

    expect(last[1]! - last[0]!).toBeCloseTo(first[1]! - first[0]!, 1);
    expect(lower[1]! - lower[0]!).toBeCloseTo(upper[1]! - upper[0]!, 1);
  });

  it('reach from the first of the columns a panel spans to the last', () => {
    const [first, second, wide] = across(figure([linePanel('A'), { column: 1, ...linePanel('B') }, { row: 1, columnSpan: 2, ...linePanel('C') }])) as [number[], number[], number[]];

    expect(wide).toEqual([first[0], second[1]]);
  });

  // Its labels stand under the lower of its rows, beside a panel that has none.
  it('end at the same y as the lowest of the rows that a panel spans', () => {
    const [tall, , lower] = plotsOf(figure([{ rowSpan: 2, ...linePanel('A', { title: 'Days' }) }, { column: 1, ...linePanel('B', none) }, { column: 1, row: 1, ...linePanel('C', none) }]));

    expect(tall!.bottom).toBe(lower!.bottom);
  });

  it('start at the same y in a row where one panel has a title', () => {
    const [titled, plain] = plotsOf(figure([{ title: 'North', ...linePanel('A') }, { column: 1, ...linePanel('B') }]));

    expect(plain!.top).toBe(titled!.top);
  });

  // What a neighbour needs beside its plot leaves this one narrower, and so with fewer ticks.
  it('have as many gridlines as suit their width where another panel of the column needs more room', () => {
    const [plot] = plotsOf(figure([hundred, { row: 1, ...longNames }]));

    expect(plot!.xs).toHaveLength(3);
    expect(plotsOf(figure([hundred]))[0]!.xs).toHaveLength(11);
  });

  it('have as many gridlines as suit their width where another panel needs more room on the right', () => {
    const [plot] = plotsOf(figure([hundred, { row: 1, ...heated }], { width: 480, legend: 'none' }));

    expect(plot!.xs).toHaveLength(6);
    expect(plotsOf(figure([hundred], { width: 480, legend: 'none' }))[0]!.xs).toHaveLength(11);
  });

  it('are apart by the gap, and fill the figure, where nothing is written beside them', () => {
    const hidden = { hidden: true };
    const [[left, end], [start, right]] = figureEdges([linePanel('A', hidden, hidden), { column: 1, ...linePanel('B', hidden, hidden) }], 40) as [[number, number], [number, number]];

    expect(start - end).toBeCloseTo(40, 2);
    expect([left, right]).toEqual([PAD, 600 - PAD]);
  });
});

/** The left and right ends of the line of each panel, on plots with no axes to read them off. */
function figureEdges(panels: PanelSpec[], gap: number): [number, number][] {
  const layout = figure(panels, { gap });
  const groups = groupsOf(layout);
  return panelsOf(layout).map((panel, i) => {
    const xs = pointsOnCurves(panel).map(([x]) => x + groups[i]!.x);
    // A line keeps 3 units inside its plot at each end.
    return [Math.min(...xs) - 3, Math.max(...xs) + 3];
  });
}

/** An arrow up from each of its two points, so that its marks reach past the top of an axis and not past the bottom. */
const arrowsUp: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'vector', name: 'V', maxLength: 60, anchor: 'start', data: [[1, 1, 0, 1], [2, 3, 0, 1]] }] };
/** Bars, and a line on a second y axis that reaches up to `second`. */
const both = (name: string, second: number): PanelSpec => ({
  axes: { x: { type: 'band', categories: months }, y: linear(), y2: linear() },
  series: [{ type: 'bar', name, data: [1, 2, 3] }, { type: 'line', name: `${name} heat`, axis: 'y2', data: [0, second, second] }],
});

describe('a shared axis', () => {
  it('shows equal values at the same place, beside marks that need more room at its ends', () => {
    const [counts, sizes] = plotsOf(figure(edges, { share: { x: 'column' } }));

    expect(counts!.xs).toEqual(sizes!.xs);
    expect(counts!.xs[0]! - counts!.left).toBeGreaterThan(5);
  });

  // The room for large marks then stands outside the plots of every column, though only one column has the marks.
  it('keeps the plots of all columns as wide as each other where its ends are fixed', () => {
    const [sizes, line] = plotsOf(figure([{ ...edges[1]!, row: 0, axes: { x: linear({ min: 0, max: 12 }), y: linear() } }, { column: 1, ...linePanel('A') }], { share: { x: 'all' } }));

    expect(line!.right - line!.left).toBeCloseTo(sizes!.right - sizes!.left, 1);
  });

  it('shows equal values at the same height, beside marks that need room at one end only', () => {
    const [arrows, line] = plotsOf(figure([arrowsUp, { column: 1, ...linePanel('A') }], { share: { y: 'row' } }));

    expect(arrows!.ys).toEqual(line!.ys);
    expect(arrows!.ys.at(-1)! - arrows!.top).toBeGreaterThan(20);
  });

  it('has gridlines in every panel but the one that turns them off', () => {
    const [off, on] = plotsOf(figure([linePanel('A', { grid: false }), { row: 1, ...linePanel('B') }], shareX));

    expect(off!.xs).toEqual([]);
    expect(on!.xs.length).toBeGreaterThan(2);
  });

  it('has the options of one panel in all three that share it', () => {
    expect(labelled(figure([linePanel('A', { title: 'Days' }), { row: 1, ...linePanel('B') }, { row: 2, ...linePanel('C') }], shareX), 'Days')).toEqual([false, false, true]);
  });

  it('spans the data of every panel that shares it', () => {
    const far: PanelSpec = { row: 1, axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'B', data: [[40, 1], [90, 2]] }] };
    const [, sharing] = panelsOf(figure([linePanel('A'), far], { share: { x: 'column' } }));
    const [, apart] = panelsOf(figure([linePanel('A'), far]));

    expect(texts(sharing!)).toEqual(expect.arrayContaining(['0', '80']));
    expect(texts(apart!)).not.toContain('0');
  });

  it('is labelled on the lowest panel of each column, also above an empty cell', () => {
    expect(labelled(cityFigure, 'Feb')).toEqual([false, false, true, true, true]);
  });

  it('is labelled on the first panel of each row', () => {
    expect(labelled(cityFigure, '5')).toEqual([true, false, false, true, false]);
  });

  it('is labelled on the lowest panel that does not hide it', () => {
    const panels = [linePanel('A'), { row: 1, ...linePanel('B') }, { row: 2, ...linePanel('C', { hidden: true }) }];

    expect(labelled(figure(panels, { share: { x: 'column' } }), '5.0')).toEqual([false, true, false]);
  });

  it('is not shared by a panel that leaves it undefined', () => {
    const [, wheel] = panelsOf(figure([linePanel('A'), { column: 1, ...spokes, axes: { ...spokes.axes, x: undefined } as PanelSpec['axes'] }, { column: 2, ...linePanel('C') }], { share: { x: 'all' } }));

    expect(texts(wheel!)).toContain('North');
  });

  it('keeps its line and its gridlines where another panel has the labels', () => {
    const [first, second] = plotsOf(cityFigure);

    expect(second!.ys).toEqual(first!.ys);
    expect(second!.ys.length).toBeGreaterThan(2);
  });

  it('is shared within a column, and not across columns, by "column"', () => {
    const panels = [linePanel('A'), { row: 1, ...linePanel('B', { max: 8 }) }, { column: 1, ...linePanel('C') }];
    const layout = figure(panels, { share: { x: 'column' } });

    expect(labelled(layout, '8')).toEqual([false, true, false]);
    expect(labelled(layout, '5')).toEqual([false, false, true]);
  });

  it('is not shared by a panel that spans other columns', () => {
    const panels = [linePanel('A', { max: 8 }), { row: 1, columnSpan: 2, ...linePanel('B') }];

    expect(labelled(figure(panels, { share: { x: 'column' } }), '8')).toEqual([true, false]);
  });

  // Its labels stand elsewhere than the values of the narrower panels above it.
  it('is labelled above a panel that spans other columns', () => {
    const layout = figure([linePanel('A'), { column: 1, ...linePanel('B') }, { row: 1, columnSpan: 2, ...linePanel('C') }], { share: { x: 'all' } });

    expect(labelled(layout, '5')).toEqual([true, true, true]);
  });

  it('is labelled beside a panel that spans other rows', () => {
    const whole: PanelSpec = { rowSpan: 2, ...linePanel('A', { hidden: true }) };
    const layout = figure([whole, { column: 1, ...linePanel('B', { hidden: true }) }, { column: 1, row: 1, ...linePanel('C', { hidden: true }) }], { share: { y: 'all' } });

    expect(labelled(layout, '3.0')).toEqual([true, true, true]);
  });

  it('leaves a second y axis its own scale and labels in every panel', () => {
    const [first, last] = panelsOf(figure([both('A', 40), { column: 1, ...both('B', 700) }], { share: { y: 'row' } }));

    expect(texts(first!)).toContain('40');
    expect(texts(last!)).toContain('600');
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
  // The scale is read off the first panel that shares it, so an option of the second has to reach the first.
  it.each(given)('%s, given in the second panel, holds for the first', (_, x, written) => {
    const [first] = panelsOf(figure([linePanel('A', {}, none), { column: 1, ...linePanel('B', x) }], shareX));

    expect(texts(first!)).toContain(written);
  });

  it('turns its labels by the angle that one panel gives', () => {
    const [, lower] = panelsOf(figure([linePanel('A', { labelAngle: 90 }), { row: 1, ...linePanel('B', {}, none) }], { share: { x: 'column' } }));
    const [first] = placedTexts(lower!);

    expect(first!.box.height).toBeGreaterThan(first!.box.width);
  });

  it.each(given)('%s may be given in both panels alike', (_, x, written) => {
    const [, lower] = panelsOf(figure([linePanel('A', x), { row: 1, ...linePanel('B', x) }], { share: { x: 'column' } }));

    expect(texts(lower!)).toContain(written);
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

const timePanel = (name: string, x: object): PanelSpec =>
  ({ axes: { x: { type: 'time', ...x }, y: linear() }, series: [{ type: 'xyLine', name, data: [['2026-01-01', 1], ['2027-01-01', 3]] }] });
const logPanel = (name: string): PanelSpec => ({ axes: { x: { type: 'log' }, y: linear() }, series: [{ type: 'xyLine', name, data: [[1, 1], [5, 3]] }] });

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
  ['weights, one of them from stacks', marimekko([1, 2]), { ...marimekko([1, 2]), axes: { x: { type: 'band', categories: ['a', 'b'], weights: [1, 9] }, y: linear({ percent: true }) } }, 'panels[1].axes.x.weights', `is not the same as panels[0].axes.x.weights: ${ONE_SCALE}`],
  ['weights from stacks', marimekko([1, 2]), marimekko([2, 1]), 'panels[1].axes.x.weights', `is "stacks", which gives other widths than in panels[0]: ${ONE_SCALE}`],
  ['percent', stacked({ percent: true }), stacked({}), 'panels[1].axes.y.percent', `is false, but panels[0].axes.y.percent is true: ${ONE_SCALE}`],
  ['baseline', stacked({}), stacked({ baseline: 'silhouette' }), 'panels[1].axes.y.baseline', `is "silhouette", but panels[0].axes.y.baseline is "zero": ${ONE_SCALE}`],
  ['an end and the data', linePanel('A', { max: 5 }), { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'B', data: [[0, 1], [90, 3]] }] }, 'panels[0].axes.x.max', 'is 5, but the data reach 90, in panels[1]'],
  ['two ends', linePanel('A', { max: 9 }), linePanel('B', { min: 12 }), 'panels[0].axes.x.max', 'must be greater than min (12), got 9, with panels[1].axes.x.min'],
  ['the kind of a continuous axis', linePanel('A', { min: 1 }), logPanel('B'), 'panels[1].axes.x.type', `is "log", but panels[0].axes.x.type is "linear": ${ONE_SCALE}`],
  ['step', linePanel('A', { step: 1 }), linePanel('B', { step: 2 }), 'panels[1].axes.x.step', `is 2, but panels[0].axes.x.step is 1: ${ONE_SCALE}`],
  ['the step of a time axis', timePanel('A', { step: { unit: 'month' } }), timePanel('B', { step: { unit: 'month', every: 3 } }), 'panels[1].axes.x.step', `is not the same as panels[0].axes.x.step: ${ONE_SCALE}`],
  ['the names of its months', timePanel('A', { format: { months: [...'abcdefghijkl'] } }), timePanel('B', { format: { months: [...'mnopqrstuvwx'] } }), 'panels[1].axes.x.format', `is not the same as panels[0].axes.x.format: ${ONE_SCALE}`],
  ['an end and the ticks', linePanel('A', { min: 2 }), linePanel('B', { ticks: [0, 5] }), 'panels[1].axes.x.ticks[0]', "must be within the axis' fixed ends, got 0, with panels[0].axes.x.min"],
  // The title that the other panel gives as well has no part in the error, so it is not named.
  ['a step and ticks', linePanel('A', { step: 1 }), linePanel('B', { ticks: [0, 5], title: 'km' }), 'panels[0].axes.x', 'cannot combine step and ticks, with panels[1].axes.x.ticks'],
  ['ticks and an end', linePanel('A', { ticks: [0, 5] }), linePanel('B', { min: 2, title: 'km' }), 'panels[0].axes.x.ticks[0]', "must be within the axis' fixed ends, got 0, with panels[1].axes.x.min"],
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

/** Bars, and a second y axis that ends below its start. */
const secondAxis: PanelSpec = {
  axes: { x: { type: 'band', categories: ['a'] }, y: linear(), y2: linear({ min: 12, max: 9 }) },
  series: [{ type: 'bar', name: 'A', data: [1] }, { type: 'line', name: 'B', axis: 'y2', data: [10] }],
};
/** Three layers whose stream passes the most an axis can show, though no value of theirs does. */
const stream: PanelSpec = {
  axes: { x: { type: 'band', categories: ['a'] }, y: linear({ baseline: 'silhouette' }) },
  series: [{ type: 'area', name: 'S', stack: 's', data: [1e15] }, { type: 'area', name: 'T', stack: 's', data: [1e15] }, { type: 'area', name: 'U', stack: 's', data: [1e15] }],
};
const points: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'scatter', name: 'P', data: [[1, 1], [2, 2]] }] };
const largePoints: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'scatter', name: 'P', symbolSize: 60, data: [[1, 1], [2, 2]] }] };
/** Its arrow needs room on the right, and its point as much on the left. */
const arrowAndPoint: PanelSpec = {
  axes: { x: linear(), y: linear() },
  series: [{ type: 'vector', name: 'V', maxLength: 60, anchor: 'start', data: [[1, 1, 1, 0]] }, { type: 'scatter', name: 'P', symbolSize: 60, data: [[1, 1]] }],
};

/** Cells coloured by value, in a panel with a fill of its own that would hide them. */
const filledCells: PanelSpec = { row: 1, style: { fill: '#00f' }, axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } }, series: [{ type: 'heatmap', name: 'H', data: [['a', 'b', 1]] }] };

/** A panel whose two series have one name. */
const twice = (name: string): PanelSpec => ({ axes: { x: linear(), y: linear() }, series: [1, 2].map((y) => ({ type: 'xyLine' as const, name, data: [[0, 0], [1, y]] as const })) });
/** A line from 1.3 to 1.7. */
const near = (x: Omit<LinearAxis, 'type'>): PanelSpec => ({ axes: { x: linear(x), y: linear() }, series: [{ type: 'xyLine', name: 'N', data: [[1.3, 1], [1.7, 2]] }] });
const halves: PanelSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'histogram', name: 'H', edges: [0, 0.55, 1], data: [0.1, 0.7] }] };
const emptyStack = (x: { title?: string; categories?: string[] }): PanelSpec =>
  ({ axes: { x: { type: 'band', categories: ['title', 'b'], weights: 'stacks', ...x }, y: linear({ percent: true }) }, series: [{ type: 'bar', name: 'P', stack: 's', data: [0, 1] }] });
/** Categories of which the one without a stack has an option's name in quotes. */
const inQuotes = { categories: ['a "title" b', 'b'] };

/** Panels, and the error a figure of them throws. */
const refused: [what: string, panels: unknown[], options: object, path: string, problem: string][] = [
  ['a name in two colours', [colored('#aa0000'), { row: 1, ...colored('#00aa00') }], {}, 'panels[1].series[0].color', `is "#00aa00", but panels[0].series[0].color is "#aa0000": ${ONE_COLOR}`],
  ['a name coloured by the style of one series', [styled({}), { row: 1, ...styled({ stroke: '#f00' }) }], {}, 'panels[1].series[0]', `draws "A" with style.stroke "#f00", but panels[0].series[0] with no style.stroke: ${ONE_COLOR}`],
  ['a name coloured by the style of one panel', [styled({}), { row: 1, style: { fill: '#f00' }, ...styled({}) }], {}, 'panels[1].series[0]', `draws "A" with style.fill "#f00", but panels[0].series[0] with no style.fill: ${ONE_COLOR}`],
  ['more names than the palette has pairs', manyNames(29), { width: 2000, height: 2000 }, 'panels[28].series[0]', 'needs a color: the 28 colour and hatching pairs of the palette are used up'],
  ['two panels in one cell', [{ columnSpan: 2, ...linePanel('A') }, { column: 1, ...linePanel('B') }], {}, 'panels[1]', 'takes column 1, row 0, which panels[0] takes too'],
  ['a panel past the last row', [{ row: 1, ...linePanel('A') }], { rows: [1] }, 'panels[0].row', 'takes it to row 1, past row 0, the last in rows'],
  ['a panel past the most columns', [{ column: 60, columnSpan: 60, ...linePanel('A') }], {}, 'panels[0].columnSpan', 'takes it to column 119, past column 99, the last a figure can have'],
  ['a size in a panel', [{ width: 9, ...linePanel('A') }], {}, 'panels[0].width', 'is not allowed: width is an option of the figure, not of a panel'],
  ['a legend in a panel', [{ legend: 'top', ...linePanel('A') }], {}, 'panels[0].legend', 'must be "none" or left out, got "top": the figure has one legend'],
  ['an unknown key in a panel', [{ colum: 1, ...linePanel('A') }], {}, 'panels[0]', 'has an unknown key, "colum"'],
  ['series beside the panels', [linePanel('A')], { series: [] }, '', 'unknown key "series"'],
  ['no panels', [], {}, 'panels', 'must have 1 to 100 entries, got 0'],
  ['more than 100 panels', Array(101).fill(linePanel('A')), {}, 'panels', 'must have 1 to 100 entries, got 101'],
  ['a way to share that is not one', [linePanel('A')], { share: { x: 'row' } }, 'share.x', 'must be one of column, all, got "row"'],
  ['a mistake in the chart of a panel', [linePanel('A'), { row: 1, ...linePanel('B', { min: 'low' as unknown as number }) }], {}, 'panels[1].axes.x.min', 'must be a number from -1e15 to 1e15, got "low"'],
  ['a style of the figure that hides the colours of a panel', [barPanel('A', ['a'], [1]), { row: 1, axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } }, series: [{ type: 'heatmap', name: 'H', data: [['a', 'b', 1]] }] }],
    { style: { fill: '#f00' } }, 'style.fill', 'is not allowed: series[0] is coloured by value, through the colour axis, in panels[1]'],
  ['plots without room', [linePanel('A'), { column: 1, ...linePanel('B') }], { width: 60 }, '', 'a 60 × 400 figure leaves no room for the plots of its 2 columns'],
  ['a panel without room', [linePanel('A'), { row: 1, ...linePanel('B') }], { rows: [40, 1], height: 260 }, 'panels[1]', 'cannot be drawn: a 600 × 260 figure leaves no room for the plot after its title, legend and labels'],
  ['a panel whose span takes it past the last column', [{ columnSpan: 3, ...linePanel('A') }], { columns: [1, 1] }, 'panels[0].columnSpan', 'takes it to column 2, past column 1, the last in columns'],
  // The minimum of the shared axis on the left has no part in it.
  ['a second y axis beside a shared one', [barPanel('A', ['a'], [1], { min: 0 }), { column: 1, ...secondAxis }], { share: { y: 'row' } }, 'panels[1].axes.y2.max', 'must be greater than min (12), got 9'],
  ['a stream past the most an axis shows', [linePanel('A'), { row: 1, ...stream }], {}, 'panels[1].axes.y.baseline', 'is "silhouette", but its streams reach -1500000000000000, past ±1e15'],
  ['a title without room over its plot', [{ title: 'North', ...linePanel('A', none, none) }, { column: 1, ...linePanel('B') }], { columns: [1, 70] }, 'panels[0].title', 'does not fit even cut short: there are 7 units for it'],
  ['a name without room in the legend', [linePanel('A', none, none), { row: 1, ...linePanel('B', none, none) }], { width: 32, legend: 'top' }, 'panels[0].series[0].name', 'does not fit even cut short: there are 2 units for it'],
  ['a step too small in the second panel', [linePanel('A'), { row: 1, ...linePanel('B', { step: 0.001 }) }], {}, 'panels[1].axes.x.step', 'gives 5001 ticks from 0 to 5, more than 1000'],
  ['a gap past the widest', [linePanel('A')], { gap: 1001 }, 'gap', 'must be a number from 0 to 1000, got 1001'],
  ['a column without a share', [linePanel('A')], { columns: [0] }, 'columns[0]', 'must be a number from 0.000001 to 1000000, got 0'],
  ['a column too narrow beside a wide one', [linePanel('A', none, none), { column: 1, ...linePanel('B') }], { columns: [1, 10_000] }, '', 'a 600 × 400 figure leaves no room for the plots of its 2 columns'],
  ['a fill of its own that hides the colours of a panel, and not that of the figure under it', [linePanel('A'), filledCells], { style: { fill: '#f00' } }, 'panels[1].style.fill', 'is not allowed: series[0] is coloured by value, through the colour axis'],
  ['a step between the ends of another panel', [near({ min: 1.2, max: 1.8 }), { row: 1, ...near({ step: 1 }) }], shareX, 'panels[1].axes.x.step', 'puts no tick between 1.2 and 1.8, with panels[0].axes.x.min and panels[0].axes.x.max'],
  ['a step too small for the ends of two other panels', [linePanel('A', { min: 0 }), { row: 1, ...linePanel('B', { max: 5000 }) }, { row: 2, ...linePanel('C', { step: 1 }) }], shareX, 'panels[2].axes.x.step', 'gives 5001 ticks from 0 to 5000, more than 1000, with panels[0].axes.x.min and panels[1].axes.x.max'],
  ['a step and ticks of two panels in a third', [linePanel('A'), { row: 1, ...linePanel('B', { step: 1 }) }, { row: 2, ...linePanel('C', { ticks: [0, 5] }) }], shareX, 'panels[0].axes.x', 'cannot combine step and ticks, with panels[1].axes.x.step and panels[2].axes.x.ticks'],
  ['data past an end that both panels give', [near({ max: 3 }), { row: 1, ...linePanel('B', { max: 3 }) }], shareX, 'panels[1].axes.x.max', 'is 3, but the data reach 5'],
  // The shared minimum of the other axis has no part in it.
  ['ends of x beside a shared minimum of y', [linePanel('A', { min: 2 }, { min: 0 }), { row: 1, ...linePanel('B', { max: 1 }) }], { share: { x: 'all', y: 'all' } }, 'panels[1].axes.x.max', 'must be greater than min (2), got 1, with panels[0].axes.x.min'],
  ['an edge that the format of another panel cannot write', [halves, { row: 1, ...near({ format: { decimals: 1 } }) }], shareX, 'panels[0].series[0].edges[1]', 'is 0.55, which panels[1].axes.x.format.decimals 1 writes as 0.6: give a value it writes exactly, or more decimals'],
  ['an edge that its own format cannot write', [{ ...halves, axes: { x: linear({ format: { decimals: 1 } }), y: linear() } }, { row: 1, ...near({}) }], shareX, 'panels[0].series[0].edges[1]', 'is 0.55, which axes.x.format.decimals 1 writes as 0.6: give a value it writes exactly, or more decimals'],
  // A category called "title" is no option.
  ['a stack of nothing', [emptyStack({}), { row: 1, ...emptyStack({ title: 'Sales' }) }], shareX, 'panels[0].axes.x.weights', 'is "stacks", but the stack of "title" totals 0, less than a millionth of the largest, 1'],
  ['a stack of nothing under a name in quotes', [emptyStack(inQuotes), { row: 1, ...emptyStack({ ...inQuotes, title: 'Sales' }) }], shareX, 'panels[0].axes.x.weights', 'is "stacks", but the stack of "a \\"title\\" b" totals 0, less than a millionth of the largest, 1'],
  // Names that read as an option, or as the size of the figure, are quoted as they are, also in a message that is cut short.
  ['a name twice that reads as an option', [linePanel('A', { min: 0 }), { row: 1, ...twice('the "axes.x.min" of B') }], shareX, 'panels[1].series[1].name', 'repeats "the \\"axes.x.min\\" of B"'],
  ['a dash that reads as an option', [linePanel('A', { min: 0 }), { row: 1, ...linePanel('B'), series: [{ type: 'xyLine', name: 'B', style: { strokeLineDash: [`axes.x.min ${'z'.repeat(80)}`] }, data: [[0, 0]] }] }], shareX, 'panels[1].series[0].style',
    `is not valid: Invalid style: strokeLineDash must be an array of 1 to 16 lengths from 0 to 1000000, adding up to at least 1, got ["axes.x.min ${'z'.repeat(73)}…`],
  ['a name twice that reads as a size', [twice('a 600 × 400 chart')], {}, 'panels[0].series[1].name', 'repeats "a 600 × 400 chart"'],
  // Of three panels that share an axis, the first gives nothing: the two that do not suit each other are named.
  ['an end of the second panel past that of the third', [linePanel('A'), { row: 1, ...linePanel('B', { min: 10 }) }, { row: 2, ...linePanel('C', { max: 5 }) }], shareX, 'panels[2].axes.x.max', 'must be greater than min (10), got 5, with panels[1].axes.x.min'],
  ['an option of the third panel unlike that of the first', [linePanel('A', { max: 8 }), { row: 1, ...linePanel('B', { max: 8 }) }, { row: 2, ...linePanel('C', { max: 9 }) }], shareX, 'panels[2].axes.x.max', `is 9, but panels[0].axes.x.max is 8: ${ONE_SCALE}`],
  ['a step of the second panel too small for the data of all', [linePanel('A'), { row: 1, ...linePanel('B', { step: 0.001 }) }], shareX, 'panels[1].axes.x.step', 'gives 5001 ticks from 0 to 5, more than 1000'],
  // On a shared axis every panel keeps the room that the marks of any of them need.
  ['points too large for a shared axis, in the first panel', [largePoints, { row: 1, ...points }], { ...shareX, width: 80 }, 'panels[0].series[0].symbolSize', 'is 60, which leaves no room for the plot in an 80 × 400 figure'],
  ['points too large for a shared axis, in the second panel', [points, { row: 1, ...largePoints }], { ...shareX, width: 80 }, 'panels[1].series[0].symbolSize', 'is 60, which leaves no room for the plot in an 80 × 400 figure'],
  ['points too large for a narrower panel that shares their axis', [{ columnSpan: 2, ...largePoints }, { row: 1, ...points }], { ...shareX, width: 190 }, 'panels[0].series[0].symbolSize', 'is 60, which leaves no room for the plot in a 190 × 400 figure'],
  ['points too large for the shorter panels that share their y axis', [{ rowSpan: 2, ...largePoints }, { column: 1, ...linePanel('A') }, { column: 1, row: 1, ...linePanel('A') }], { share: { y: 'all' }, height: 190 }, 'panels[0].series[0].symbolSize', 'is 60, which leaves no room for the plot in a 600 × 190 figure'],
  ['an arrow and a point too large together for a shared axis', [arrowAndPoint, { row: 1, ...points }], { ...shareX, width: 140 }, 'panels[0].series[0].maxLength', 'is 60, which leaves no room for the plot in a 140 × 400 figure'],
];

describe('a figure', () => {
  it.each(refused)('refuses %s', (_, panels, options, path, problem) => {
    expect(layingPanels(panels, options)).toThrow(new InvalidChartError(path, problem));
  });

  it('is written in the font of the caller', () => {
    const layout = layoutPanels({ width: 300, height: 200, style: EXACT, panels: [linePanel('A')] }, { font: handFont });

    expect(layout.family).toBe('Hand Test');
    expect(layout.missing).toContain('0');
  });

  it('refuses an option that layoutPanels does not take', () => {
    expect(() => layoutPanels({ width: 300, height: 200, panels: [linePanel('A')] }, { fontSize: 12 } as never)).toThrow('Unknown option: "fontSize"');
  });

  it('lists the characters of its panels that the font lacks', () => {
    expect(figure([linePanel('A'), { row: 1, ...linePanel('B', { title: '漢' }) }]).missing).toEqual(['漢']);
  });

});

const wideLabels = { format: { suffix: ' km' } };
const twoPoints: PanelSpec['series'] = [{ type: 'scatter', name: 'P', data: [[0, 1], [100, 3]] }];
const twoLargePoints: PanelSpec['series'] = [{ type: 'scatter', name: 'P', symbolSize: 60, data: [[0, 1], [100, 3]] }];
/** Charts on x and y axes that take room beside their plot, in figures of these widths. */
const lone: [what: string, width: number, x: Omit<LinearAxis, 'type'>, y: Omit<LinearAxis, 'type'>, series: PanelSpec['series']][] = [
  ['a label past the right end', 250, {}, {}, linePanel('A').series],
  ['a label past the left end', 220, wideLabels, none, twoPoints],
  ['marks past a fixed left end', 220, { ...wideLabels, min: 0 }, none, twoLargePoints],
  ['marks past a fixed right end', 220, { ...wideLabels, max: 100 }, none, twoLargePoints],
];
const longTitle = 'A title that is much longer than its plot is wide';
/** A panel with rough strokes, and its chart on its own, 300 by 200. */
const alone: PanelSpec = linePanel('A', { title: 'x' });
const chart: ChartSpec = { width: 300, height: 200, axes: alone.axes, series: alone.series };

/** The texts that the figure itself writes, where it has them. */
const figureTexts = (layout: ChartLayout) => layout.nodes.flatMap((node) => (node.kind === 'text' ? [node.text] : []));

/** How high a panel is drawn, its texts aside. */
function heightOf(panel: ChartLayout): number {
  const ys = pointsOnCurves(panel).map(([, y]) => y);
  return Math.max(...ys) - Math.min(...ys);
}

describe('a panel', () => {
  it('is its chart, stroke by stroke, in the first cell', () => {
    expect(layoutPanels({ width: 300, height: 200, panels: [alone] }).nodes).toEqual([{ kind: 'group', x: 0, y: 0, nodes: layoutChart(chart).nodes }]);
  });

  // In a figure of one panel, what it needs beside its plot takes no tick from it.
  it.each(lone)('writes what its chart writes, also with %s', (_, width, x, y, series) => {
    const size = { width, height: 300, legend: 'none' } as const;
    const axes = { x: linear(x), y: linear(y) };
    const [panel] = panelsOf(figure([{ axes, series }], size));

    expect(texts(panel!)).toEqual(texts(layoutChart({ ...size, style: EXACT, axes, series })));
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
    const [title] = figureTexts(layout);

    expect(title!.text).toBe('North');
    expect(title!.box.x + title!.box.width / 2).toBeCloseTo((plot!.left + plot!.right) / 2, 1);
    expect(title!.box.y).toBeCloseTo(PAD, 1);
    expect(plot!.top).toBeGreaterThan(title!.box.y + title!.box.height);
  });

  it('has its title cut short to the width of its plot', () => {
    const layout = figure([{ title: longTitle, ...linePanel('A', {}, { title: 'Weight', format: { suffix: ' thousand' } }) }], { width: 260 });
    const [plot] = plotsOf(layout);
    const [title] = figureTexts(layout);

    expect(title!.text).toMatch(/^A title.*…$/);
    expect(title!.box.width).toBeLessThanOrEqual(plot!.right - plot!.left);
  });

  it('has its title over its own plot, beside another', () => {
    const layout = figure([{ title: 'North', ...linePanel('A') }, { column: 1, title: 'South', ...linePanel('B') }]);
    const [, plot] = plotsOf(layout);
    const [south] = placedAs(layout, 'South');

    expect(south!.box.x + south!.box.width / 2).toBeCloseTo((plot!.left + plot!.right) / 2, 1);
  });

  it('without axes is as large in a row with titles as in one without', () => {
    const [titled, plain] = panelsOf(figure([{ title: 'North', ...pie }, { row: 1, ...pie }]));

    expect(heightOf(titled!)).toBeCloseTo(heightOf(plain!), 1);
  });

  it('takes the style of the figure, under its own', () => {
    const [plain, own] = panelsOf(figure([linePanel('A'), { column: 1, style: { strokeWidth: 7 }, ...linePanel('B') }], { style: { ...EXACT, strokeWidth: 3 } }));

    expect([markPaths(plain!)[0]!.strokeWidth, markPaths(own!)[0]!.strokeWidth]).toEqual([3, 7]);
  });
});

describe('the layout of a figure', () => {
  it('has the size, the title and every label of its panels', () => {
    const layout = figure([{ title: 'North', ...linePanel('A', { title: 'Days' }) }, { column: 1, ...linePanel('B') }], { title: 'Two shops' });

    expect([layout.width, layout.height, layout.title]).toEqual([600, 400, 'Two shops']);
    expect(layout.labels).toEqual(expect.arrayContaining(['Two shops', 'North', 'Days', '2']));
  });
});
