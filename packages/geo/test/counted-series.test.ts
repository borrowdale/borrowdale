import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec, type Plan } from '@borrowdale/geo';
import { Drawing } from '@borrowdale/charts/internal';
import { excalifont } from '@borrowdale/text';
import { drawCells, type Cells } from '../src/hexagons.js';
import { besides, BLACK_TO_WHITE, GREY, GROUND, legendWords, marksOf, near, platesOf, reach, shapes, shapesOf, titles } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

// A hall 100 units wide and high, drawn 300 wide and high: with 10 units left free on each side and a padding of 9, a unit
// of the plan is 2.82 on the drawing.
const HALL: Plan = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V100H0Z' }] };
const draw = (series: object[], extra: object = {}) => layoutMap({ width: 320, height: 320, map: HALL, labels: 'none', legend: 'none', series, ...extra } as unknown as MapSpec);
const hexbin = (data: object[], extra: object = {}) => ({ type: 'hexbin', name: 'Visitors', data, ...extra });
const density = (data: object[], extra: object = {}) => ({ type: 'density', name: 'Visitors', data, ...extra });
const at = (x: number, y: number, value?: number | null) => ({ x, y, ...(value === undefined ? {} : { value }) });
/** The tooltips of a map's hexagons or bands: those after that of the hall. */
const said = (layout: ChartLayout) => titles(layout).slice(1);
/** The shapes of a map's hexagons or bands: those after that of the hall. */
const countedIn = (layout: ChartLayout) => marksOf(layout).slice(1);
const fillsOf = (layout: ChartLayout) => countedIn(layout).map(([sketch]) => sketch!.paths[0]!.fill);
const strokesOf = (layout: ChartLayout) => countedIn(layout).map(([sketch]) => sketch!.paths[0]!.stroke);
const hallReach = (layout: ChartLayout) => reach(shapesOf(layout, 'Hall'));
const legendLeft = (layout: ChartLayout) => Math.min(...besides(layout).map(({ x }) => x));
const legendReach = (layout: ChartLayout) => ({ top: Math.min(...besides(layout).map(({ y }) => y)), bottom: Math.max(...besides(layout).map(({ y, height }) => y + height)) });
/** What the legend says of one series, where it stands by default. */
const legendOf = (series: object, extra: object = {}) => legendWords(draw([series], { legend: undefined, ...extra }));
/** How many places each hexagon holds, the fewest first. */
const countsOf = (layout: ChartLayout) => said(layout).map((title) => parseInt(title, 10)).sort((a, b) => a - b);
/** How far each hexagon or band reaches. */
const reachesOf = (layout: ChartLayout) => countedIn(layout).map((mark) => reach(mark));
/** How many pieces each line of a density is drawn in, after those of so many regions; and how wide. */
const piecesOf = (layout: ChartLayout, regions = 1) => marksOf(layout).slice(regions).map((line) => line.length);
const strokeWidthsOf = (layout: ChartLayout) => countedIn(layout).map(([sketch]) => sketch!.paths[0]!.strokeWidth);
/** Every colour of the marks with a tooltip. */
const colorsIn = (layout: ChartLayout, title: string) => shapesOf(layout, title).map(({ paths }) => paths.map(({ fill, stroke }) => (fill === 'none' ? stroke : fill)));
/** How far what is counted on a map 320 wide and high reaches from the middle, after the three regions. */
const farthest = (layout: ChartLayout) => Math.max(...marksOf(layout).slice(3).flat().flatMap(({ paths }) => paths.flatMap(({ d }) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)]))
  .map(([, x, y]) => Math.sqrt((Number(x) - 160) ** 2 + (Number(y) - 160) ** 2)));
/** How wide each band of a density is. */
const widthsOf = (layout: ChartLayout) => countedIn(layout).map((band) => reach(band)).map(([left, , right]) => right - left);
/** What a layout draws, in order: a mark by its tooltip, a text by its words, or a shape. */
const drawnIn = (layout: ChartLayout) => layout.nodes.map((node) => (node.kind === 'mark' ? node.title : node.kind === 'text' ? node.text.text : 'shape'));
const FLAT = { roughness: 0 };
const TWO_AND_ONE = [at(20, 20), at(20, 20), at(80, 80)];
// A place every 11 units of a drawing 2,000 wide: 159 across and as many down.
const FAR_APART = Array.from({ length: 159 * 159 }, (_, i) => at(1 + 0.6 * (i % 159), 1 + 0.6 * Math.floor(i / 159)));
const crowd = (count: number, x: number, y: number) => Array.from({ length: count }, () => at(x, y));
const ONE_IN_300 = Array.from({ length: 300 }, (_, i) => ({ x: 20, y: 20, value: i === 0 ? 1 : 0 }));
const NEARLY_3 = Array.from({ length: 1000 }, (_, i) => ({ x: 20, y: 20, value: i === 0 ? 2 : 3 }));
const TWO_ROWS_ABOVE = [at(10, 41, 500_000), at(5, 28, 500_000), at(11, 8, null), at(94, 48, null), at(79, 64, -500_000)];
const TWO_ROWS_BELOW = [at(82, 71, -500_000), at(33, 91, null), at(85, 75, 500_000)];
const CROWDED_ROW = Array.from({ length: 1200 }, (_, i) => at((i % 100) + 0.5, 50 + (i % 7) / 10));
const ALONG_THE_EQUATOR = Array.from({ length: 35 }, (_, i) => ({ longitude: 10 * i - 170, latitude: 0 }));
/** A place 30 units from the next for each of `values`. */
const inARow = (...values: (number | null)[]) => values.map((value, i) => at(20 + 30 * i, 20, value));
const ONE_CELL = { series: { name: 'Visitors', reduce: 'count', style: {}, binWidth: 16 }, held: [{ key: [0, 0], count: 1, value: 1 }], color: { color: String } } as unknown as Cells;
const LEAVES_NOTHING = { ring: () => [], line: () => [], ofGlobe: false };

describe('hexagons', () => {
  it('count the places in each, from the top down', () => {
    expect(said(draw([hexbin(TWO_AND_ONE)]))).toEqual(['2 places', '1 place']);
  });

  it('are as wide as told, and hold their places', () => {
    const [left, top, right, bottom] = reach(countedIn(draw([hexbin([at(50, 50)], { binWidth: 40, style: FLAT })]))[0]!);

    expect([right - left, bottom - top]).toEqual(near([40, 40 * Math.sqrt(3) / 2], 0));
    expect([left <= 160, right >= 160, top <= 160, bottom >= 160]).toEqual([true, true, true, true]);
  });

  // Three places near a corner, where three hexagons meet: none is further from the middle of its own than its corners are.
  it.each([[73, 67], [41, 24], [20, 67]])('hold a place at %d, %d in the nearest', (x, y) => {
    const [left, top, right, bottom] = reach(countedIn(draw([hexbin([at(x, y)], { binWidth: 40, style: FLAT })]))[0]!);

    expect(Math.sqrt(((left + right) / 2 - 19 - 2.82 * x) ** 2 + ((top + bottom) / 2 - 19 - 2.82 * y) ** 2)).toBeLessThan(20);
  });

  it('are 16 units wide by default', () => {
    const [left, , right] = reach(countedIn(draw([hexbin([at(50, 50)], { style: FLAT })]))[0]!);

    expect(right - left).toBeCloseTo(16, 0);
  });

  it('take the colour of their count', () => {
    expect(fillsOf(draw([hexbin([...crowd(10, 20, 20), ...crowd(5, 80, 80)])], { colorAxis: BLACK_TO_WHITE }))).toEqual(['#ffffff', '#808080']);
  });

  it('are darker the more they hold by default', () => {
    const [many, few] = fillsOf(draw([hexbin([...crowd(10, 20, 20), ...crowd(1, 80, 80)])], { colorAxis: { type: 'linear', min: 1, max: 10 } }));

    expect([many, few]).toEqual(['#440154', '#fde725']);
  });

  it('take the colours of a scheme in place of these', () => {
    expect(fillsOf(draw([hexbin(TWO_AND_ONE)], { colorAxis: { type: 'linear', min: 1, max: 2, scheme: 'red-blue' } }))).toEqual(['#053061', '#67001f']);
  });

  it.each([
    ['sum', 12, '3 places, sum 12', '#ffffff'],
    ['mean', 10, '3 places, mean 6', '#999999'],
  ])('take the colour of a %s, which passes over places without a value', (reduce, max, tooltip, color) => {
    const layout = draw([hexbin([at(20, 20, 4), at(20, 20, 8), at(20, 20, null)], { reduce })], { colorAxis: { ...BLACK_TO_WHITE, max } });

    expect(said(layout)).toEqual([tooltip]);
    expect(fillsOf(layout)).toEqual([color]);
  });

  // On such a scale the grey of no value is that of a value too.
  it('are hatched in grey where none of their places has a value, whatever the style', () => {
    const layout = draw([hexbin([at(20, 20, 4), at(80, 80, null)], { reduce: 'sum', style: { fillStyle: 'solid' } })], { colorAxis: BLACK_TO_WHITE });

    expect(colorsIn(layout, '1 place, no value')).toEqual([[GROUND], [GREY]]);
  });

  // Added up in binary these are 14.299999999999999, and 4.766666666666667 on average.
  it.each([['sum', '3 places, sum 14.3'], ['mean', '3 places, mean 4.767']])('write a %s without the digits of binary arithmetic', (reduce, tooltip) => {
    expect(said(draw([hexbin([at(20, 20, 4.5), at(20, 20, 4.7), at(20, 20, 5.1)], { reduce })]))).toEqual([tooltip]);
  });

  // A mean of 0.003333, among others of 0 and of 0.01, would be 0 with two decimals.
  it('colour a mean as it is, and write as many digits of it as it takes to tell', () => {
    const layout = draw([hexbin([...ONE_IN_300, at(80, 20, 0), at(80, 80, 0.01)], { reduce: 'mean' })], { colorAxis: { ...BLACK_TO_WHITE, max: 0.01 } });

    expect(said(layout)).toEqual(['300 places, mean 0.00333', '1 place, mean 0', '1 place, mean 0.01']);
    expect(fillsOf(layout)).toEqual(['#555555', '#000000', '#ffffff']);
  });

  // The first is 2.999: as it is written, both would be 3, and there would be no two classes.
  it('have the classes of means as they are, not as they are written', () => {
    const layout = draw([hexbin([...NEARLY_3, at(80, 80, 3)], { binWidth: 40, reduce: 'mean' })], { colorAxis: { type: 'linear', scale: 'quantile', classes: 2, stops: ['#000000', '#ffffff'] } });

    expect(said(layout)).toEqual(['1,000 places, mean 3', '1 place, mean 3']);
    expect(fillsOf(layout)).toEqual(['#000000', '#ffffff']);
  });

  it('write a mean with the decimals of the colour axis, where it has any', () => {
    expect(said(draw([hexbin(ONE_IN_300, { reduce: 'mean' })], { colorAxis: { ...BLACK_TO_WHITE, format: { decimals: 5 } } }))).toEqual(['300 places, mean 0.00333']);
    expect(said(draw([hexbin(ONE_IN_300, { reduce: 'mean' })], { colorAxis: { ...BLACK_TO_WHITE, format: { decimals: 7 } } }))).toEqual(['300 places, mean 0.0033333']);
  });

  it.each([[5], [null]])('count places and leave their values alone, such as %s', (value) => {
    expect(draw([hexbin([at(20, 20, value), at(20, 20, 7), at(80, 80, 1)])], { legend: 'top' })).toEqual(draw([hexbin([at(20, 20), at(20, 20), at(80, 80)])], { legend: 'top' }));
  });

  it('name a sum or a mean by the title of the colour axis', () => {
    expect(said(draw([hexbin([at(20, 20, 4), at(20, 20, 5)], { reduce: 'mean' })], { colorAxis: { ...BLACK_TO_WHITE, title: 'age', format: { suffix: ' years' } } }))).toEqual(['2 places, mean age 4.5 years']);
  });

  it('show their colours in the legend, from the counts in view', () => {
    expect(legendOf(hexbin([...crowd(20, 20, 20), at(80, 80)]))).toEqual(['0', '20']);
    expect(legendOf(hexbin([...crowd(20, 20, 20), at(80, 80), ...crowd(500, 900, 900)]))).toEqual(['0', '20']);
  });

  it('leave room for a legend that is wider than the first', () => {
    const layout = draw([hexbin(crowd(12_000, 50, 50))], { width: 480, legend: 'right' });

    expect(hallReach(layout)[2]).toBeLessThan(legendLeft(layout));
  });

  // The two lie in one hexagon, where they add up to 0, or in one each. The numbers of the legend are narrow or wide with
  // that, and the map leaves room for them: it would go to and fro.
  it('leave room for the widest legend that one of the placings has', () => {
    const layout = draw([hexbin([at(31, 19, 500_000), at(34, 26, -500_000)], { binWidth: 80, reduce: 'sum' })], { width: 480, height: 400, legend: 'right' });

    expect(hallReach(layout)[2]).toBeLessThan(legendLeft(layout));
  });

  // The same with a second row, which the legend takes at one placing and not at the next.
  it('leave room for the highest legend that one of the placings has, above the map or below', () => {
    const above = draw([hexbin(TWO_ROWS_ABOVE, { binWidth: 60, reduce: 'sum' })], { legend: 'top', colorAxis: { type: 'linear', title: 'S' } });
    const below = draw([hexbin(TWO_ROWS_BELOW, { binWidth: 60, reduce: 'sum' })], { width: 300, legend: 'bottom', colorAxis: { type: 'linear', title: 'S' } });

    expect(legendReach(above).bottom).toBeLessThan(hallReach(above)[1]);
    expect(legendReach(below).top).toBeGreaterThan(hallReach(below)[3]);
  });

  // The numbers of the legend on the right take room, and so move places from one hexagon to another.
  it('are those that the legend beside them tells of', () => {
    const layout = draw([hexbin(CROWDED_ROW, { binWidth: 60 })], { legend: 'right', colorAxis: { type: 'linear', scale: 'quantile', classes: 2 } });
    const counts = countsOf(layout);

    expect(legendWords(layout)).toEqual(expect.arrayContaining([String(counts[0]), String(counts.at(-1))]));
  });

  // A place on the edge of the map is in view, and its hexagon can lie outside.
  it('are left out where the edge of the map leaves nothing of them', () => {
    const drawing = new Drawing({ seed: '1', font: excalifont, fontSize: 12, style: {} });
    drawCells(drawing, ONE_CELL, LEAVES_NOTHING);

    expect(drawing.nodes).toEqual([]);
  });

  it('are drawn alike whatever other places there are', () => {
    expect(countedIn(draw([hexbin([at(80, 80)])], { colorAxis: BLACK_TO_WHITE }))).toEqual(countedIn(draw([hexbin([at(80, 80), at(20, 20)])], { colorAxis: BLACK_TO_WHITE })).slice(1));
  });

  // Their colours are known once they are counted, on a map that had left room for the sizes alone, on the right.
  it('have the room free again that a legend had before it moved to the top', () => {
    const series = [hexbin([at(20, 20, 1), at(80, 80, 5)], { reduce: 'sum' }), { type: 'bubble', name: 'B', data: [{ ...at(50, 50), name: 'Here', size: 1 }] }];
    const extra = { colorAxis: { type: 'linear', title: 'Visits by all who came' } };

    expect(draw(series, { ...extra, legend: undefined })).toEqual(draw(series, { ...extra, legend: 'top' }));
  });

  // The two lie in one hexagon, where they add up to 0, or in one each. Only with the wide numbers of the latter are the
  // colours too wide for the right, and from there the map would bring the two together again.
  it('do not move the legend back to the right', () => {
    const series = [hexbin([at(59, 90, 500_000), at(64, 95, -500_000)], { binWidth: 40, reduce: 'sum' }), { type: 'bubble', name: 'B', data: [{ ...at(50, 50), name: 'Here', size: 1 }] }];

    expect(draw(series, { width: 273, legend: undefined, sizeAxis: { largest: 10 } })).toEqual(draw(series, { width: 273, legend: 'top', sizeAxis: { largest: 10 } }));
  });
});

describe('the colour axis of hexagons', () => {
  const TWO_CLASSES = { type: 'linear', scale: 'quantile', classes: 2 };
  const OPEN = { type: 'regions', name: 'Open to visitors', data: ['hall'] };
  const TWELVE = [at(32, 48), at(32, 55), at(18, 19), at(78, 70), at(93, 0), at(94, 49), at(73, 55), at(64, 73), at(37, 28), at(68, 32), at(45, 94), at(86, 0)];
  const TWENTY = [
    at(52, 40), at(47, 24), at(55, 73), at(26, 15), at(77, 52), at(19, 37), at(29, 54), at(29, 98), at(25, 88), at(19, 14),
    at(15, 29), at(55, 76), at(7, 92), at(55, 62), at(68, 97), at(63, 93), at(83, 4), at(17, 36), at(42, 2), at(8, 77),
  ];
  const BOTH_SIDES = [at(20, 20, -3), at(80, 80, 3)];
  // Before the legend stands above the map, two of the three are in one hexagon.
  const APART_BELOW_THE_LEGEND = [at(36, 66), at(55, 54), at(44, 57)];
  const BELOW_A_LEGEND = { width: 480, legend: undefined };

  it('is held against the hexagons that are drawn', () => {
    const axis = { type: 'linear', title: 'Visitors', max: 1 };

    expect(said(draw([hexbin(APART_BELOW_THE_LEGEND, { binWidth: 40 })], { ...BELOW_A_LEGEND, colorAxis: axis }))).toEqual(['1 place', '1 place', '1 place']);
    expect(() => draw([hexbin([...APART_BELOW_THE_LEGEND, ...APART_BELOW_THE_LEGEND], { binWidth: 40 })], { ...BELOW_A_LEGEND, colorAxis: axis })).toThrow('Invalid chart: colorAxis.max is 1, but the data reach 2');
  });

  // Before the legend has its room, too few of the hexagons have values of their own for two classes. A plain scale stands
  // in for the legend then.
  it.each<[what: string, series: object[], map: object]>([
    ['with a step made for its values', [hexbin([at(64.1, 97.9, 0.03), at(88.8, 6, 0.06), at(82.6, 88.1, 0.03)], { reduce: 'mean', binWidth: 58 })], { width: 200, height: 200, colorAxis: { ...TWO_CLASSES, step: 0.0005 } }],
    ['with a title that takes a row of the legend', [OPEN, hexbin(TWELVE, { binWidth: 40 })], { width: 320, height: 180, colorAxis: { ...TWO_CLASSES, title: 'Visits in a week' } }],
    ['with a title longer than a row', [OPEN, hexbin([at(89, 6), at(22, 12), at(96, 31)], { binWidth: 60 })], { width: 320, height: 200, colorAxis: { ...TWO_CLASSES, title: 'Visits in a week of the summer holidays' } }],
    ['with a title that has no room beside sizes', [hexbin([at(62, 62), at(77, 86), at(91, 84)], { binWidth: 40 }), { type: 'bubble', name: 'B', data: [{ ...at(50, 50), name: 'P', size: 1 }] }], { width: 145, height: 260, colorAxis: { ...TWO_CLASSES, title: 'Visits' } }],
    ['with a format that takes a row of it too', [OPEN, hexbin([at(42, 0), at(56, 99), at(10, 15)], { binWidth: 60 })], { width: 320, height: 200, colorAxis: { ...TWO_CLASSES, format: { suffix: ' visitors' } } }],
    ['with no more room for the legend than it needs', [hexbin([at(68, 58), at(73, 32), at(96, 9)], { binWidth: 60 })], { width: 320, height: 160, legend: 'right', colorAxis: TWO_CLASSES }],
    ['where that scale is wider than there is room', [hexbin(TWENTY, { binWidth: 40 })], { width: 240, height: 200, legend: 'right', colorAxis: { ...TWO_CLASSES, title: 'Visits' } }],
  ])('is held against the hexagons that are drawn, %s', (_, series, map) => {
    expect(() => draw(series, { legend: undefined, ...map })).not.toThrow();
  });

  it.each<[what: string, axis: object, data: object[], problem: string]>([
    ['ticks', { ticks: [0] }, [at(50, 50, 1e15), at(50, 50, 1e15)], 'series[0] adds up to 2000000000000000 in one hexagon'],
    ['a step and an end', { max: 4000, step: 2 }, [at(50, 50, 5000)], 'colorAxis.max is 4000, but the data reach 5000'],
  ])('is refused for its values and not for %s', (_, axis, data, problem) => {
    expect(() => draw([hexbin(data, { reduce: 'sum' })], { colorAxis: { type: 'linear', ...axis } })).toThrow(`Invalid chart: ${problem}`);
  });

  it('has its title cut short where there is no room for all of it', () => {
    const [title] = legendOf(hexbin([at(50, 50), at(20, 20), at(20, 20)]), { width: 240, legend: 'top', colorAxis: { type: 'linear', title: 'Visits in a week of the summer' } });

    expect(title).toMatch(/^Visits.*…$/);
  });

  it('is refused for its values and not for the room of a legend that it will not have', () => {
    expect(() => draw([hexbin([at(50, 50)])], { width: 100, legend: 'top', colorAxis: { ...TWO_CLASSES, title: 'Visits in a week' } })).toThrow('Invalid chart: colorAxis.classes is 2, but');
  });

  // Before the legend stands above the map, each is in a hexagon of its own: one value, for two classes.
  it('takes as many classes as the hexagons that are drawn have values for', () => {
    const quantiles = { type: 'linear', scale: 'quantile', classes: 2 };

    expect(said(draw([hexbin([at(94, 2), at(66, 51), at(67, 58)], { binWidth: 60 })], { legend: 'top', colorAxis: quantiles }))).toEqual(['1 place', '2 places']);
  });

  // Told of the axis as it is given, though another stands in for it until the map has its place.
  it.each<[what: string, series: object, axis: object, problem: string]>([
    ['a midpoint', hexbin([at(20, 20), at(50, 50), at(80, 80)]), { scale: 'diverging', midpoint: 1.5 }, 'colorAxis.midpoint must be inside the colour domain, 0 to 1, got 1.5'],
    ['breaks', hexbin([at(20, 20, 6e14), at(20, 20, 6e14)], { reduce: 'sum' }), { scale: 'threshold', breaks: [4e14] }, 'series[0] adds up to 1200000000000000 in one hexagon'],
  ])('is refused for what is wrong with it, with %s', (_, series, axis, problem) => {
    expect(() => draw([series], { colorAxis: { type: 'linear', ...axis } })).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([[1e15, 'adds up to 2000000000000000 in'], [-1e15, 'adds up to -2000000000000000 in']])('has no room for a sum of %d and as much again', (value, problem) => {
    expect(() => draw([hexbin([at(20, 20, value), at(20, 20, value)], { reduce: 'sum' })])).toThrow(`Invalid chart: series[0] ${problem} one hexagon, beyond the -1e15 to 1e15 that an axis shows`);
    expect(said(draw([hexbin([at(20, 20, value), at(20, 20, value)], { reduce: 'mean' })]))).toHaveLength(1);
  });

  it.each<[what: string, data: object[], reduce: string, axis: object, tooltips: string[]]>([
    ['a midpoint among the counts', [...crowd(15, 20, 20), ...crowd(25, 80, 80)], 'count', { scale: 'diverging', midpoint: 20 }, ['15 places', '25 places']],
    ['a midpoint and an end', [...crowd(15, 20, 20), ...crowd(25, 80, 80)], 'count', { scale: 'diverging', midpoint: 20, max: 50 }, ['15 places', '25 places']],
    ['a midpoint of 0', BOTH_SIDES, 'mean', { scale: 'diverging', midpoint: 0 }, ['1 place, mean -3', '1 place, mean 3']],
    ['an end below 0', [at(20, 20, -30), at(80, 80, -6)], 'mean', { max: -5 }, ['1 place, mean -30', '1 place, mean -6']],
    ['a start above what counts start at', crowd(15, 20, 20), 'count', { min: 10 }, ['15 places']],
    ['a step as fine as the values', [at(20, 20, 0.01), at(80, 80, 0.05)], 'mean', { step: 0.0005 }, ['1 place, mean 0.01', '1 place, mean 0.05']],
  ])('takes %s', (_, data, reduce, axis, tooltips) => {
    expect(said(draw([hexbin(data, { reduce })], { colorAxis: { type: 'linear', ...axis } }))).toEqual(tooltips);
  });

  it('is that of charts where it diverges, not the one that gets darker', () => {
    const [low, high] = fillsOf(draw([hexbin(BOTH_SIDES, { reduce: 'mean' })], { colorAxis: { type: 'linear', scale: 'diverging', min: -3, max: 3, scheme: 'red-blue' } }));

    expect(fillsOf(draw([hexbin(BOTH_SIDES, { reduce: 'mean' })], { colorAxis: { type: 'linear', scale: 'diverging', min: -3, max: 3 } }))).toEqual([low, high]);
  });

  it('shows "no value" in the legend for a hexagon without one', () => {
    expect(legendOf(hexbin(inARow(1, 2, null), { reduce: 'mean' }), { width: 480 })).toContain('no value');
    expect(legendOf(hexbin(inARow(1, 2, 3), { reduce: 'mean' }), { width: 480 })).not.toContain('no value');
  });
});

// So near to a corner of the hall that its density runs out of the drawing on two sides.
const IN_THE_CORNER = [at(1, 1)];
/** The points of the lines of a layout that lie within 3 units of the top left corner of what it draws on. */
const atTheCorner = (layout: ChartLayout) => countedIn(layout).flat().flatMap(({ paths }) => paths.flatMap(({ d }) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)]))
  .filter(([, x, y]) => Number(x) < 13 && Number(y) < 13);

describe('a density', () => {
  // Its peak is on the place, and it falls as a bell curve: to a half at 1.18 bandwidths, and to a tenth at 2.15.
  it('reaches as far around a place as its bandwidth says', () => {
    expect(widthsOf(draw([density([at(50, 50)], { bandwidth: 20, shares: [0.1, 0.5], style: FLAT })]))).toEqual([expect.closeTo(2 * 2.146 * 20, -0.3), expect.closeTo(2 * 1.177 * 20, -0.3)]);
  });

  it('is drawn in bands between its shares, the highest last', () => {
    expect(said(draw([density([at(50, 50)], { shares: [0.07, 0.5] })]))).toEqual(['7% to 50% of the peak density', '50% of the peak density or more']);
  });

  it('is drawn in lines where asked to', () => {
    const layout = draw([density([at(50, 50)], { display: 'lines', shares: [0.07, 0.5] })], { colorAxis: { type: 'linear', stops: ['#000000', '#ffffff'] } });

    expect(said(layout)).toEqual(['7% of the peak density', '50% of the peak density']);
    expect(strokesOf(layout)).toEqual(['#000000', '#ffffff']);
  });

  it('is drawn in lines of its own style', () => {
    expect(strokeWidthsOf(draw([density([at(50, 50)], { display: 'lines', shares: [0.07, 0.5], style: { strokeWidth: 3 } })]))).toEqual([3, 3]);
  });

  // The outer line is wider than the drawing is high.
  it('is drawn in both pieces of a line that the edge of the drawing cuts in two', () => {
    expect(piecesOf(draw([density([at(50, 50)], { display: 'lines', shares: [0.1, 0.9], bandwidth: 60 })], { width: 640, height: 200 }))).toEqual([2, 1]);
  });

  // The equator runs from corner to corner, so that its ends are nearer to the edge of the globe than to that of the drawing.
  it('is drawn in both pieces of a line that the edge of the globe cuts in two', () => {
    const layout = draw([density(ALONG_THE_EQUATOR, { display: 'lines', shares: [0.2, 0.9], bandwidth: 20 })], { map: ROW, projection: { type: 'azimuthalEqualArea', rotate: [0, 0, 45] } });

    expect(piecesOf(layout, 3)).toEqual([2, 2]);
  });

  it('counts places and leaves their values alone', () => {
    expect(draw([density([at(20, 20, 5), at(20, 20, null), at(80, 80, 1)])])).toEqual(draw([density([at(20, 20), at(20, 20), at(80, 80)])]));
  });

  // Bands lie over one another: hatched, or with edges drawn by hand, each would show those under it.
  it('is drawn in the same bands whatever the style', () => {
    const plain = countedIn(draw([density([at(50, 50)])]));

    expect(countedIn(draw([density([at(50, 50)], { style: { roughness: 4, fillStyle: 'hachure', stroke: '#ff0000' } })]))).toEqual(plain);
    expect(countedIn(draw([density([at(50, 50)])], { style: { roughness: 4, fillStyle: 'hachure' } }))).toEqual(plain);
  });

  it('is drawn in lines that end at the edge, and do not run along it', () => {
    expect(atTheCorner(draw([density(IN_THE_CORNER, { bandwidth: 40, display: 'filled', style: FLAT })])).length).toBeGreaterThan(0);
    expect(atTheCorner(draw([density(IN_THE_CORNER, { bandwidth: 40, display: 'lines', style: FLAT })]))).toEqual([]);
  });

  it.each<[where: string, style: object, map: object, problem: string]>([
    ['of the series', { style: { stroke: '#ff0000' } }, {}, 'series[0].style.stroke is not allowed: the colour axis colours it by value'],
    ['of the map', {}, { style: { stroke: '#ff0000' } }, 'style.stroke is not allowed: the lines of series[0] are coloured by value'],
  ])('refuses a stroke in the style %s where it is drawn in lines', (_, own, map, problem) => {
    expect(() => draw([density([at(50, 50)], { display: 'lines', ...own })], map)).toThrow(`Invalid chart: ${problem}`);
    expect(said(draw([density([at(50, 50)], own)], map))).toHaveLength(6);
  });

  it('is higher where places lie closer together', () => {
    const layout = draw([density([...crowd(10, 25, 50), at(75, 50)], { bandwidth: 10, shares: [0.05, 0.5], style: FLAT })]);
    const [low, high] = reachesOf(layout);

    expect([low![0] < 90, low![2] > 230]).toEqual([true, true]);
    expect([high![0] > 70, high![2] < 105]).toEqual([true, true]);
  });

  it.each([[640, 320], [320, 640]])('has a bandwidth of a 32nd of the shorter side by default, on %d by %d', (width, height) => {
    expect(countedIn(draw([density([at(50, 50)])], { width, height }))).toEqual(countedIn(draw([density([at(50, 50)], { bandwidth: 10 })], { width, height })));
  });

  it('shows its shares in the legend, on a title of its own or the one given', () => {
    expect(legendOf(density([at(50, 50)]), { width: 480 })).toEqual(['Share of the peak', '10%', '20%', '40%', '60%', '80%']);
    expect(legendOf(density([at(50, 50)]), { width: 480, colorAxis: { type: 'linear', title: 'Crowding', scheme: 'blue-red' } })[0]).toBe('Crowding');
  });

  // They have 292 units there, and take 240 without the title, which gives way.
  it('has its shares on the right beside bubbles, by default, where only its own title is too wide', () => {
    const series = [density([at(50, 50)]), { type: 'bubble', name: 'B', data: [{ ...at(20, 20), name: 'Here', size: 1 }] }];

    expect(draw(series, { width: 600, legend: undefined })).toEqual(draw(series, { width: 600, legend: 'right' }));
  });

  // On the right there would be 232 units for them, and they take 240.
  it('has its shares above the map beside bubbles too, by default', () => {
    const bubble = { type: 'bubble', name: 'B', data: [{ ...at(20, 20), name: 'Here', size: 1 }] };

    expect(legendWords(draw([density([at(50, 50)]), bubble], { width: 480, legend: undefined }))).toEqual(expect.arrayContaining(['10%', '80%']));
  });

  it('has no title of its own where there is no room for one', () => {
    expect(legendOf(density([at(50, 50)]), { width: 500, legend: 'right' })).toEqual(['10%', '20%', '40%', '60%', '80%']);
    // The same words given in the spec are a title as any other.
    expect(() => draw([density([at(50, 50)])], { width: 500, legend: 'right', colorAxis: { type: 'linear', title: 'Share of the peak' } })).toThrow('Invalid chart: colorAxis.title does not fit even cut short');
  });

  it('writes its shares to a ten-thousandth of a percent', () => {
    expect(said(draw([density([at(50, 50)], { shares: [1 / 3, 2 / 3] })]))).toEqual(['33.3333% to 66.6667% of the peak density', '66.6667% of the peak density or more']);
  });

  // Two thirds of a unit apart: 631 crossings across and down such a drawing, and 633 a unit further.
  it('is worked out at as many as 400,000 points', () => {
    expect(said(draw([density([at(50, 50)], { bandwidth: 2 })], { width: 440, height: 440 }))).toHaveLength(6);
    expect(() => draw([density([at(50, 50)], { bandwidth: 2 })], { width: 441, height: 441 })).toThrow('Invalid chart: series[0].bandwidth is 2, too narrow for a map this large: its density would be worked out at 400689 points, more than 400000');
  });

  it('is nothing without a place in view', () => {
    expect(said(draw([density([])]))).toEqual([]);
    expect(said(draw([density([at(900, 900)])]))).toEqual([]);
  });
});

const CUT_CONE = {
  width: 866, height: 238, map: mapOf(square('s', 'Square', [140, -10, 142, -8])), graticule: false,
  projection: { type: 'conicEqualArea', rotate: [30, 0], parallels: [54, 38] }, fit: { west: 133.7, east: 166.3, south: -56.1, north: 16.8 },
};
const BOTH_SIDES_OF_THE_CUT = [{ longitude: 140, latitude: -20 }, { longitude: 160, latitude: -20 }];

describe('places that are counted', () => {
  it('lie over the regions and under their names', () => {
    const layout = draw([hexbin(TWO_AND_ONE), { type: 'points', name: 'Doors', data: [at(5, 5)] }], { labels: 'name' });

    expect(drawnIn(layout)).toEqual(['Hall', '2 places', '1 place', 'shape', 'shape', 'Hall', '5, 5']);
  });

  const EVERYWHERE = [[-179.9, 0], [179.9, 0], [0, 89.9], [0, -89.9], [-179.9, 60], [179.9, -60]].map(([longitude, latitude]) => ({ longitude, latitude }));

  it.each([
    ['hexagons', hexbin(EVERYWHERE, { binWidth: 40, style: FLAT })],
    ['density', density(EVERYWHERE, { bandwidth: 20 })],
  ])('stay inside the edge of the globe, as %s', (_, series) => {
    const layout = draw([series], { map: ROW });

    // After the three regions; and the edge of the globe is what is drawn last.
    expect(reach(marksOf(layout).slice(3).flat())).toEqual(near(reach(shapes(layout).slice(-1)), -0.7));
  });

  // That edge is a circle here, 150 units from the middle.
  it.each([
    ['hexagons', hexbin(EVERYWHERE, { binWidth: 40, style: FLAT })],
    ['bands', density(EVERYWHERE, { bandwidth: 20 })],
    ['lines', density(EVERYWHERE, { bandwidth: 20, display: 'lines', style: FLAT })],
  ])('end where the edge of the globe curves, as %s', (_, series) => {
    expect(farthest(draw([series], { map: ROW, projection: { type: 'azimuthalEqualArea' } }))).toBeCloseTo(150, 0);
  });

  // This cone is cut open at 150° east, in the middle of the view, so that the edge of the globe has two pieces there.
  it.each([
    ['hexagons', hexbin(BOTH_SIDES_OF_THE_CUT), ['1 place', '1 place']],
    ['density', density(BOTH_SIDES_OF_THE_CUT, { shares: [0.5, 0.9] }), ['50% to 90% of the peak density', '90% of the peak density or more']],
  ])('are shown on both sides of the cut of a cone, as %s', (_, series, tooltips) => {
    const layout = draw([series], CUT_CONE);
    const [left, , right] = reach(countedIn(layout).flat());

    expect(said(layout)).toEqual(tooltips);
    expect([left < 200, right > 600]).toEqual([true, true]);
  });

  it.each<[what: string, series: object, extra: object, problem: string]>([
    ['on a map that stretches areas', hexbin([]), { map: ROW, projection: { type: 'mercator' } }, 'projection must keep areas in proportion for series[0], a hexbin series: equalEarth, azimuthalEqualArea or conicEqualArea, got mercator'],
    ['as density on a globe from afar', density([]), { map: ROW, projection: { type: 'orthographic' } }, 'projection must keep areas in proportion for series[0], a density series'],
    ['in too small hexagons', hexbin([], { binWidth: 3 }), {}, 'series[0].binWidth must be a number from 4 to 1000, got 3'],
    ['by a mean without values', hexbin([at(1, 1)], { reduce: 'mean' }), {}, 'series[0].reduce is mean, which needs a value in the rows'],
    ['by what is no way to', hexbin([], { reduce: 'median' }), {}, 'series[0].reduce must be one of count, sum, mean, got "median"'],
    ['in one share', density([], { shares: [0.5] }), {}, 'series[0].shares must have 2 to 12 entries, got 1'],
    ['by a sum without values', hexbin([at(1, 1)], { reduce: 'sum' }), {}, 'series[0].reduce is sum, which needs a value in the rows'],
    ['in two shares alike', density([], { shares: [0.5, 0.5] }), {}, 'series[0].shares[1] must be greater than the share before it (0.5), got 0.5'],
    ['in two shares alike as they are written', density([], { shares: [0.1, 0.5, 0.5000001] }), {}, 'series[0].shares[2] must be greater than the share before it (0.5), got 0.5'],
    ['in too narrow a density', density([], { bandwidth: 1.9 }), {}, 'series[0].bandwidth must be a number from 2 to 1000, got 1.9'],
    ['in too wide a density', density([], { bandwidth: 1001 }), {}, 'series[0].bandwidth must be a number from 2 to 1000, got 1001'],
    ['in more hexagons than a drawing holds', hexbin(FAR_APART, { binWidth: 4 }), { width: 2000, height: 2000 }, 'series[0].binWidth is 4, too narrow for places this far apart: they lie in 25281 hexagons, more than 25000'],
    ['in shares that fall', density([], { shares: [0.5, 0.2] }), {}, 'series[0].shares[1] must be greater than the share before it (0.5), got 0.2'],
    ['in a share past the peak', density([], { shares: [0.5, 1.2] }), {}, 'series[0].shares[1] must be a number from 0.001 to 0.999, got 1.2'],
    ['in more hexagons than that by default', hexbin(FAR_APART), { width: 4000, height: 4000 }, 'series[0] has the default binWidth, 16, which is too narrow for places this far apart: they lie in 25281 hexagons, more than 25000'],
    ['too finely by default for a long drawing', density([at(1, 1)]), { width: 10_000, height: 200 }, 'series[0] has the default bandwidth, 6.25, which is too narrow for a map this large: its density would be worked out at 421696 points, more than 400000'],
    ['with a fill of their own', hexbin([], { style: { fill: '#ff0000' } }), {}, 'series[0].style.fill is not allowed: the colour axis colours it by value'],
    ['with a fill of the map', hexbin([]), { style: { fill: '#ff0000' } }, 'style.fill is not allowed: series[0] is coloured by value, through the colour axis'],
    ['with a colour of their own', hexbin([], { color: 'red' }), {}, 'series[0].color is not allowed: the colour axis colours it by value'],
    ['with labels', hexbin([], { labels: 'name' }), {}, 'series[0] has an unknown key, "labels"'],
    ['on another scale of a density', density([]), { colorAxis: { type: 'log' } }, 'colorAxis.type must be "linear", got "log"'],
    ['on no scale of a density', density([]), { colorAxis: { title: 'Crowding' } }, 'colorAxis.type is missing'],
    ['with an end on a density', density([]), { colorAxis: { type: 'linear', max: 50 } }, 'colorAxis.max must be left out: series[0] is a density series, whose classes are its shares'],
    ['with classes on a density', density([]), { colorAxis: { type: 'linear', breaks: [1] } }, 'colorAxis.breaks must be left out: series[0] is a density series, whose classes are its shares'],
    ['with what no colour axis has', density([]), { colorAxis: { type: 'linear', colour: 'red' } }, 'colorAxis has an unknown key, "colour"'],
  ])('are refused %s', (_, series, extra, problem) => {
    expect(() => draw([series], extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([
    ['hexagons and density', hexbin([]), density([], { name: 'More' })],
    ['two of hexagons', hexbin([]), hexbin([], { name: 'More' })],
    ['hexagons and regions by value', hexbin([]), { type: 'choropleth', name: 'V', data: [] }],
    ['density and regions by two values', density([]), { type: 'bivariate', name: 'V', data: [], x: { title: 'X' }, y: { title: 'Y' } }],
    ['hexagons and regions by size', hexbin([]), { type: 'cartogram', name: 'V', data: [] }],
  ])('cannot be %s, in either order', (_, a, b) => {
    expect(() => draw([a, b])).toThrow('which cannot share a map with series[0]');
    expect(() => draw([b, a])).toThrow('which cannot share a map with series[0]');
  });

  it.each<[what: string, counted: object, marks: object]>([
    ['hexagons and bubbles', hexbin([at(1, 1)]), { type: 'bubble', name: 'B', data: [{ ...at(5, 5), name: 'Here', size: 1 }] }],
    ['hexagons and spikes', hexbin([at(1, 1)]), { type: 'spike', name: 'B', data: [{ ...at(5, 5), name: 'Here', size: 1 }] }],
    ['density and bubbles', density([at(1, 1)]), { type: 'bubble', name: 'B', data: [{ ...at(5, 5), name: 'Here', size: 1 }] }],
  ])('can be %s, in either order', (_, counted, marks) => {
    expect(titles(draw([counted, marks])).at(-1)).toBe('Here: 1');
    expect(titles(draw([marks, counted])).at(-1)).toBe('Here: 1');
  });

  // Of the hall, whose own name is left out, only what is counted could hide what is written.
  it.each([
    ['hexagons', hexbin([at(50, 50)])],
    ['density', density([at(50, 50)])],
  ])('have the names of places on plates, as %s', (_, counted) => {
    const dots = { type: 'points', name: 'D', labels: 'name', data: [{ ...at(50, 50), name: 'Here' }] };

    expect(platesOf(draw([counted, dots]))).toBe(1);
    expect(platesOf(draw([dots]))).toBe(0);
  });

  it.each(['mean', 'sum'])('need no rows for a %s', (reduce) => {
    expect(said(draw([hexbin([], { reduce })]))).toEqual([]);
  });

  it.each([
    ['hexagons', 'a hexbin series', hexbin([at(1, 1)])],
    ['density', 'a density series', density([at(1, 1)])],
  ])('share a map with groups and places, but not with places by value, as %s', (_, named, counted) => {
    const [group, dots] = [{ type: 'regions', name: 'G', data: ['hall'] }, { type: 'points', name: 'D', data: [at(5, 5)] }];

    expect(titles(draw([group, dots, counted])).at(-1)).toBe('5, 5');
    expect(() => draw([counted, { ...dots, data: [at(5, 5, 1)] }])).toThrow(`Invalid chart: series[1] is a points series, which cannot be on the colour axis beside series[0], ${named}: the axis serves one type of series at a time`);
  });

  // The bubble reaches over the bottom of the drawing, and the hall could move up for it. So would a hexagon above the hall.
  it('stay on the drawing beside a plan that makes room for a mark', () => {
    const layout = draw([hexbin([at(50, -28)], { binWidth: 30, style: FLAT }), { type: 'bubble', name: 'B', data: [{ ...at(50, 100), name: 'Large', size: 1 }] }], { height: 480, sizeAxis: { largest: 250 } });

    expect(titles(layout)).toEqual(['Hall', '1 place', 'Large: 1']);
    expect(reach(shapesOf(layout, '1 place'))[1]).toBeGreaterThan(8);
  });

  // The name of the hall stands in the middle, right beside the door.
  it('keep the names of places off those of regions', () => {
    const [hall, door] = besides(draw([density([at(20, 20)]), { type: 'points', name: 'D', labels: 'name', data: [{ ...at(46, 50), name: 'Door' }] }], { labels: 'name' }));

    expect([hall!.text, door!.text]).toEqual(['Hall', 'Door']);
    expect(door!.x + door!.width).toBeLessThan(hall!.x);
  });

  // Its data may be yet to come, or filtered down to nothing.
  it.each<[what: string, counted: object, empty: object]>([
    ['hexagons and dots', hexbin([at(50, 50)]), { type: 'points', name: 'E', data: [] }],
    ['density and spikes', density([at(50, 50)]), { type: 'spike', name: 'E', data: [] }],
  ])('share a map with places without rows, though there is a colour axis, as %s', (_, counted, empty) => {
    const extra = { colorAxis: { type: 'linear' } };

    expect(titles(draw([counted, empty], extra))).toEqual(titles(draw([counted], extra)));
    expect(titles(draw([empty, counted], extra))).toEqual(titles(draw([counted], extra)));
  });

  it('have the names of regions on plates, each in the middle of its region', () => {
    const layout = draw([density([at(50, 50)])], { labels: 'name' });
    const [name] = besides(layout);

    expect(platesOf(layout)).toBe(1);
    expect(name!.x + name!.width / 2).toBeCloseTo(160, 0);
  });
});
