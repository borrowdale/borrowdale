import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { textBounds } from '@borrowdale/text';
import { fills, legendShapes, lines, reach, strokedIn, titles, written } from './support/layout.js';
import { ROW } from './support/squares.js';

const GREY = '#b8b8b8';
const GROUND = '#ececec';
/** Nine colours that say which class they stand for: that of the first value, then that of the second, each from 0. */
const NINE = ['#000000', '#100000', '#200000', '#001000', '#101000', '#201000', '#002000', '#102000', '#202000'];
const X = { title: 'Rain', breaks: [1, 2] };
const Y = { title: 'Ferries', breaks: [10, 20] };
const two = (data: unknown, own: object = {}) => ({ type: 'bivariate', name: 'Both', data, x: X, y: Y, colors: NINE, ...own });
const group = (data: unknown, own: object = {}) => ({ type: 'regions', name: 'Members', data, ...own });
const drawing = (series: object[], extra: object = {}) => () => layoutMap({
  width: 400, height: 240, map: ROW, sphere: false, graticule: false, borders: 'none', projection: { type: 'equirectangular' }, fit: 'map', legend: 'none', series, ...extra,
} as unknown as MapSpec);
const draw = (series: object[], extra: object = {}) => drawing(series, extra)();
const ALL: [string | number, number, number][] = [['a', 0, 5], [2, 1.5, 15], ['c', 9, 25]];
/** Where a text of a layout stands outside its regions. */
function boxOf(layout: ChartLayout, text: string) {
  const box = layout.nodes.flatMap((node) => (node.kind === 'text' && node.text.text === text ? [textBounds(node.text)] : []))[0]!;
  return { left: box.x, top: box.y, right: box.x + box.width, bottom: box.y + box.height };
}

describe('regions coloured by two values', () => {
  it('fills each in the colour of its two classes', () => {
    expect(fills(draw([two(ALL)]))).toEqual(['#000000', '#101000', '#202000']);
    expect(fills(draw([two([['a', 5, 5], [2, 0, 25], ['c', 1.5, 0]])]))).toEqual(['#200000', '#002000', '#100000']);
  });

  it('puts a value equal to a break in the class above it', () => {
    expect(fills(draw([two([['a', 1, 9.9], [2, 2, 10], ['c', 0.9, 20]])]))).toEqual(['#100000', '#201000', '#002000']);
  });

  it('says both values in the tooltip, by their titles and in their formats', () => {
    const own = { x: { ...X, format: { decimals: 1, suffix: ' mm' } }, y: { ...Y, format: { prefix: '~' } } };

    expect(titles(draw([two(ALL, own)]))).toEqual(['Ay: Rain 0.0 mm, Ferries ~5', 'Bee: Rain 1.5 mm, Ferries ~15', 'c: Rain 9.0 mm, Ferries ~25']);
  });

  it('writes both values on the regions', () => {
    expect(written(draw([two(ALL)], { labels: 'value', width: 800, height: 400 })).map(({ text }) => text)).toEqual(['0, 5', '1.5, 15', '9, 25']);
  });

  it.each([
    ['its first value', [2, null, 15]],
    ['its second value', [2, 1.5, null]],
    ['both', [2, null, null]],
  ])('draws a region without %s as one with no value', (_, row) => {
    const layout = draw([two([['a', 0, 5], row, ['c', 9, 25]])]);

    expect(titles(layout)[1]).toBe('Bee: no value');
    expect(fills(layout)).toEqual(['#000000', GROUND, '#202000']);
    expect(strokedIn(layout, GREY)).toHaveLength(1);
  });

  it('has classes of a third each where it gives no breaks, over the regions with both values', () => {
    const own = { x: { title: 'Rain' }, y: { title: 'Ferries' } };

    expect(fills(draw([two([['a', 3, 100], [2, 1, 300], ['c', 2, 200]], own)]))).toEqual(['#200000', '#002000', '#101000']);
    expect(draw([two([['a', 3, 100], [2, 1, 300], ['c', 2, 200], ['x', 900, 900]], { ...own, unmatched: 'leave-out' })])).toEqual(draw([two([['a', 3, 100], [2, 1, 300], ['c', 2, 200]], own)]));
  });

  it.each([
    ['no rows', []],
    ['one value of each region alone', [['a', 1, null], [2, null, 5]]],
  ])('draws every region as one with no value for %s, and the square without breaks', (_, data) => {
    const layout = draw([two(data, { x: { title: 'Rain' }, y: { title: 'Ferries', format: { decimals: 1 } } })], { legend: undefined });

    expect(titles(layout)).toEqual(['Ay: no value', 'Bee: no value', 'c: no value']);
    expect(layout.labels).toEqual(['Ferries', 'Rain', 'no value']);
    expect(fills({ ...layout, nodes: layout.nodes.slice(0, 9) })).toEqual(NINE);
  });

  it('has colours of its own by default', () => {
    expect(fills(draw([two(ALL, { colors: undefined })]))).toEqual(['#f5f0e1', '#976a88', '#41192d']);
  });

  it('takes the style of the map and its own', () => {
    expect(strokedIn(draw([two(ALL)], { style: { fillStyle: 'hachure' } }), '#101000')).toHaveLength(1);
    expect(fills(draw([two(ALL, { style: { fillStyle: 'hachure' } })]))).toEqual([]);
  });

  it('stands beside groups', () => {
    const layout = draw([two([['a', 0, 5]]), group([2])], { legend: undefined });

    expect(titles(layout)).toEqual(['Ay: Rain 0, Ferries 5', 'Bee: Members', 'c: no value']);
    expect(layout.labels).toEqual(['Members', 'Ferries', '10', '20', '1', '2', 'Rain', 'no value']);
  });
});

describe('the square of the legend', () => {
  const layout = draw([two(ALL)], { legend: undefined, width: 600, fontSize: 20 });
  const cells = legendShapes(layout).map((cell) => ({ fill: cell.paths[0]!.fill, box: reach([cell]) }));
  const cellOf = (fill: string) => cells.find((cell) => cell.fill === fill)!.box;

  it('has a cell for each pair of classes, the first growing to the right and the second up', () => {
    const [left, top, right, bottom] = cellOf('#101000');

    expect(cells.map(({ fill }) => fill)).toEqual(NINE);
    expect(cellOf('#200000')).toEqual([right, bottom, 2 * right - left, 2 * bottom - top].map((edge) => expect.closeTo(edge, 1) as number));
    expect(cellOf('#002000')).toEqual([2 * left - right, 2 * top - bottom, left, top].map((edge) => expect.closeTo(edge, 1) as number));
  });

  it('stands on the right by default, clear of the map', () => {
    const [left] = cellOf('#000000');

    expect(left).toBeGreaterThan(300);
    expect(boxOf(layout, '10').left).toBeGreaterThan(reach(strokedIn(draw([two([])], { legend: undefined, width: 600, fontSize: 20 }), GREY).slice(1))[2]);
  });

  it('writes the breaks beside the lines between its cells, and the titles above and below', () => {
    const [left, top, right, bottom] = cellOf('#101000');
    const [low, high, first, second] = ['10', '20', '1', '2'].map((text) => boxOf(layout, text)) as [Box, Box, Box, Box];

    expect([(low.top + low.bottom) / 2, (high.top + high.bottom) / 2]).toEqual([expect.closeTo(bottom, 1), expect.closeTo(top, 1)]);
    expect([(first.left + first.right) / 2, (second.left + second.right) / 2]).toEqual([expect.closeTo(left, 1), expect.closeTo(right, 1)]);
    expect(boxOf(layout, 'Ferries').bottom).toBeLessThan(high.top);
    expect(boxOf(layout, 'Rain').top).toBeGreaterThanOrEqual(first.bottom);
  });

  it('writes breaks wider than a cell side by side, under the square', () => {
    const wide = draw([two(ALL, { x: { ...X, format: { suffix: ' mm a year' } } })], { legend: undefined, width: 600 });
    const [first, second] = [boxOf(wide, '1 mm a year'), boxOf(wide, '2 mm a year')];
    const [square] = [reach(legendShapes(wide))];

    expect(second.left - first.right).toBeCloseTo(8, 5);
    expect(first.left).toBeGreaterThanOrEqual(square[0] - 0.01);
    expect(second.right).toBeLessThanOrEqual(square[2] + 0.01);
  });

  // The higher the text, the farther its middle lies from the square.
  it.each([6, 8, 11, 12, 30])('keeps the arrow that points up clear of its cells at a font size of %d', (fontSize) => {
    const small = draw([two(ALL)], { legend: undefined, width: 900, height: 600, fontSize, style: { roughness: 0 } });
    const [up] = lines(small, '#333', 1);

    expect(reach([up!])[3]).toBeLessThanOrEqual(reach(legendShapes(small))[1] + 0.01);
  });

  it('makes room for a title wider than it is', () => {
    const title = boxOf(draw([two(ALL, { x: { ...X, title: 'Rain on a working day in winter' } })], { legend: undefined, width: 600 }), 'Rain on a working day in winter');

    // The margin of the drawing, the arrow after the title and the room between them.
    expect(title.right).toBeCloseTo(600 - 8 - 14 - 4, 5);
  });

  it('cuts a long title short', () => {
    const { labels } = draw([two(ALL, { y: { ...Y, title: 'Ferries that leave the harbour on a working day in winter' } })], { legend: undefined });

    expect(labels[0]).toMatch(/^Ferries that leave .*…$/);
  });

  it('hatches its cells where the regions are hatched', () => {
    expect(fills(draw([two(ALL, { style: { fillStyle: 'hachure' } })], { legend: undefined }))).toEqual([]);
  });

  it('is left out where the legend is none', () => {
    expect(draw([two(ALL)]).labels).toEqual([]);
  });

  it('needs room, by default as where the spec gives its place', () => {
    expect(drawing([two(ALL)], { legend: undefined, width: 100 })).toThrow('Invalid chart: the legend, at the right by default, needs 66 units of width for the square of two values, but 42 are left');
    expect(drawing([two(ALL)], { legend: 'top', height: 90 })).toThrow('Invalid chart: a 400 × 90 chart leaves no room');
  });
});

describe('a series of two values', () => {
  it.each([
    ['a row of one value', two([['a', 1]]), {}, 'series[0].data[0] must be an [id, x, y] array, got ["a", 1]'],
    ['a second value that is no number', two([['a', 1, '2']]), {}, 'series[0].data[0][2] must be a number from -1e15 to 1e15 or null, got "2"'],
    ['no first value', two(ALL, { x: undefined }), {}, 'series[0].x is missing'],
    ['a value without a title', two(ALL, { y: { breaks: [10, 20] } }), {}, 'series[0].y.title is missing'],
    ['a title longer than one can be', two(ALL, { x: { ...X, title: 'x'.repeat(101) } }), {}, 'series[0].x.title must be a string of at most 100 characters'],
    ['one break', two(ALL, { x: { ...X, breaks: [1] } }), {}, 'series[0].x.breaks must have 2 entries, got 1'],
    ['breaks that do not rise', two(ALL, { x: { ...X, breaks: [2, 2] } }), {}, 'series[0].x.breaks[1] must be greater than the break before it (2), got 2'],
    ['a break its format does not write', two(ALL, { x: { ...X, breaks: [0.5, 2], format: { decimals: 0 } } }), {}, 'series[0].x.breaks[0] is 0.5, which series[0].x.format.decimals 0 writes as 1: give a value it writes exactly, or more decimals'],
    ['an option of a colour axis', two(ALL, { x: { ...X, scale: 'quantile' } }), {}, 'series[0].x has an unknown key, "scale"'],
    ['too few values for three classes', two([['a', 1, 1], [2, 2, 2]], { x: { title: 'Rain' } }), {}, 'series[0].x has 3 classes, the default, but the values have only 2 distinct values: give breaks'],
    ['values too alike for three classes', two([['a', 1, 1], [2, 1, 2], ['c', 3, 3]], { x: { title: 'Rain' }, y: { title: 'Ferries' } }), {}, 'series[0].x has 3 classes, the default, but the values have only 2 distinct values: give breaks'],
    ['thirds that its format writes alike', two([['a', 1, 1], [2, 1.2, 2], ['c', 1.4, 3]], { x: { title: 'Rain', format: { decimals: 0, suffix: ' mm' } } }), {}, 'series[0].x has classes that start at 1.1333333333333333 and 1.2666666666666666, which its format writes alike, as "1 mm": give more decimals, or breaks'],
    ['eight colours', two(ALL, { colors: NINE.slice(1) }), {}, 'series[0].colors must have 9 entries, got 8'],
    ['a colour that is none', two(ALL, { colors: [...NINE.slice(1), 'url(#x)'] }), {}, 'series[0].colors[8] must be a colour'],
    ['a colour of its own', two(ALL, { color: '#ff0000' }), {}, 'series[0].color is not allowed: its two values colour it'],
    ['a fill of its own', two(ALL, { style: { fill: '#ff0000' } }), {}, 'series[0].style.fill is not allowed: its two values colour it'],
    ['a fill of the map', two(ALL), { style: { fill: '#ff0000' } }, 'style.fill is not allowed: series[0] is coloured by its two values'],
    ['a colour of the land', two(ALL), { color: '#ff0000' }, 'color is not allowed: series[0] colours the regions by value, and one with no value is grey'],
    ['a colour axis', two(ALL), { colorAxis: { type: 'linear' } }, 'colorAxis needs a series coloured by value: choropleth'],
  ])('refuses %s', (_, series, extra, problem) => {
    expect(drawing([series], extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([
    ['another of two values', two([['c', 1, 1]], { name: 'More' }), 'series[2] is a bivariate series, which cannot share a map with series[0], a bivariate series'],
    ['another with faults of its own', two([['c', 1, 1]], { name: 'More', x: { title: 'Rain' }, unit: 'mm' }), 'series[2] is a bivariate series, which cannot share a map with series[0], a bivariate series'],
    ['one of a single value', { type: 'choropleth', name: 'More', data: [['c', 1]] }, 'series[2] is a choropleth series, which cannot share a map with series[0], a bivariate series'],
  ])('refuses %s beside it', (_, series, problem) => {
    expect(drawing([two([['a', 1, 1]]), group([2]), series])).toThrow(`Invalid chart: ${problem}`);
  });

  it('refuses it beside a series of a single value', () => {
    expect(drawing([{ type: 'choropleth', name: 'One', data: [['c', 1]] }, two([['a', 1, 1]])]))
      .toThrow('Invalid chart: series[1] is a bivariate series, which cannot share a map with series[0], a choropleth series');
  });
});

type Box = ReturnType<typeof boxOf>;
