import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { titles } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

const values = (data: unknown, extra: object = {}) => ({ type: 'choropleth', name: 'Values', data, ...extra });
const group = (data: unknown, extra: object = {}) => ({ type: 'regions', name: 'Group', data, ...extra });
const drawing = (series: object[], extra: object = {}) => () =>
  layoutMap({ width: 300, height: 200, map: ROW, projection: { type: 'equirectangular' }, fit: 'map', series, ...extra } as unknown as MapSpec);

const ONE = values([['a', 1]]);
const TWICE_AS_MANY = Array.from({ length: 50_001 }, () => ['x', 1]);
const AS_MANY_AS_CAN_BE = Array.from({ length: 100_000 }, () => ['x', 1]);
/** `count` groups of no region, none with a colour of its own. */
const groups = (count: number) => Array.from({ length: count }, (_, i) => group([], { name: `G${i}` }));
const NAMED_BY_ITS_PROTOTYPE = Object.assign(Object.create({ name: 'Values' }) as object, { type: 'choropleth', data: [] });
const WITH_A_PROTO_KEY = JSON.parse('{ "type": "regions", "name": "G", "data": [], "__proto__": 1 }') as object;
/** Rows past the limit, with a list of what is read of them. */
function watched(): { data: unknown[]; read: number[] } {
  const read: number[] = [];
  const data = Array.from({ length: 50_001 }, () => ['x', 1] as unknown);
  Object.defineProperty(data, 0, { get: () => { read.push(0); return ['x', 1]; } });
  return { data, read };
}
// One region without an id, beside two with one.
const PARTLY = mapOf(square(undefined, 'Nameless', [0, 0, 10, 10]), square('b', 'Bee', [10, 0, 20, 10]), square('c', 'Cee', [20, 0, 30, 10]));
const FOUR = mapOf(...['p', 'q', 'r', 's'].map((id, i) => square(id, undefined, [10 * i, 0, 10 * i + 10, 10])));

describe('the series of a map', () => {
  it.each([
    ['no series', [], {}, 'series must have 1 to 100 entries, got 0'],
    ['a type no map has', [{ ...ONE, type: 'bar' }], {}, 'series[0].type must be one of choropleth, regions, bivariate, cartogram, points, bubble, spike, pie, route, flow, hexbin, density, got "bar"'],
    ['a series without a name', [{ ...ONE, name: undefined }], {}, 'series[0].name is missing'],
    ['a name longer than one can be', [{ ...ONE, name: 'x'.repeat(101) }], {}, 'series[0].name must be a string of at most 100 characters'],
    ['a name with a character SVG cannot hold', [{ ...ONE, name: 'a\u0001b' }], {}, 'series[0].name is not valid'],
    ['a colour that is none', [group(['a'], { color: 'url(#x)' })], {}, 'series[0].color must be a colour'],
    ['a fill that is no colour', [group(['a'], { style: { fill: 'url(#x)' } })], {}, 'series[0].style.fill must be a colour'],
    ['a style with an unknown key', [group(['a'], { style: { fil: 'red' } })], {}, 'series[0].style is not valid'],
    ['two series of one name', [ONE, group(['c'], { name: 'Values' })], {}, 'series[1].name repeats "Values"'],
    ['a series without data', [values(undefined)], {}, 'series[0].data is missing'],
    ['an unknown key', [{ ...ONE, stack: 's' }], {}, 'series[0] has an unknown key, "stack"'],
    ['a row that is no pair', [values([['a', 1, 2]])], {}, 'series[0].data[0] must be an [id, value] array, got ["a", 1, 2]'],
    ['a row that is no array', [values(['a'])], {}, 'series[0].data[0] must be an [id, value] array, got "a"'],
    ['a value that is no number', [values([['a', '1']])], {}, 'series[0].data[0][1] must be a number from -1e15 to 1e15 or null, got "1"'],
    ['an id that is neither text nor a number', [values([[null, 1]])], {}, 'series[0].data[0][0] must be a string or a number, got null'],
    ['NaN as an id', [values([[NaN, 1]], { unmatched: 'leave-out' })], {}, 'series[0].data[0][0] must be a string or a number, got NaN'],
    ['an id longer than one can be', [values([['x'.repeat(1001), 1]])], {}, 'series[0].data[0][0] must be a string of at most 1000 characters'],
    ['more than 100 series', groups(101), {}, 'series must have 1 to 100 entries, got 101'],
    ['a 29th group without a colour of its own', groups(29), {}, 'series[28] needs a color: the 28 colour and hatching pairs of the palette are used up'],
    ['a name the series only inherits', [NAMED_BY_ITS_PROTOTYPE], {}, 'series[0].name is missing'],
    ['an own "__proto__" key, as JSON.parse makes it', [WITH_A_PROTO_KEY], {}, 'series[0] has an unknown key, "__proto__"'],
    ['a stroke of its own', [{ ...ONE, style: { stroke: '#000000' } }], {}, 'series[0].style.stroke is not allowed: outlines are drawn in the style of the map'],
    ['more than 100,000 rows in all', [values(TWICE_AS_MANY, { unmatched: 'leave-out' }), values(TWICE_AS_MANY, { name: 'More', unmatched: 'leave-out' })], {}, 'series hold at least 100002 rows in all, more than 100000'],
    ['an unknown way with rows that match nothing', [{ ...ONE, unmatched: 'skip' }], {}, 'series[0].unmatched must be one of refuse, leave-out, got "skip"'],
  ])('refuses %s', (_, series, extra, problem) => {
    expect(drawing(series, extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([
    ['an id no region has', [values([['a', 1], ['b', 2]])], 'series[0].data[1][0] is "b", which no region has as its id: the map\'s are such as "a", "2" and "c"'],
    ['such an id in a group', [group(['c', 'd'])], 'series[0].data[1] is "d", which no region has as its id: the map\'s are such as "a", "2" and "c"'],
    ['a name in place of an id', [values([['Bee', 1]])], 'series[0].data[0][0] is "Bee", the name of a region: give its id, "2"'],
    ['a region twice in a series', [values([['a', 1], [2, 5], ['2', 5]])], 'series[0].data[2][0] is "2", as series[0].data[1][0] is: a region takes one row'],
    ['a region twice in a group', [group(['a', 'c', 'a'])], 'series[0].data[2] is "a", as series[0].data[0] is: a region takes one row'],
    ['a region in two series', [ONE, group(['c', 'a'])], 'series[1].data[1] is "a", as series[0].data[0][0] is: a region takes one row'],
  ])('refuses %s, at its row', (_, series, problem) => {
    expect(drawing(series)).toThrow(`Invalid chart: ${problem}`);
  });

  it('names three ids of a map at most', () => {
    expect(drawing([values([['x', 1]])], { map: mapOf(square('b', 'Bee', [10, 0, 20, 10])) })).toThrow(/the map's are such as "b"$/);
    expect(drawing([values([['x', 1]])], { map: PARTLY })).toThrow(/the map's are such as "b" and "c"$/);
    expect(drawing([values([['x', 1]])], { map: FOUR })).toThrow(/the map's are such as "p", "q" and "r"$/);
  });

  it('gives no id for the name of a region without one', () => {
    expect(drawing([values([['Nameless', 1]])], { map: PARTLY })).toThrow('Invalid chart: series[0].data[0][0] is "Nameless", which no region has as its id');
  });

  it('finds the regions behind one without an id', () => {
    expect(titles(drawing([values([['b', 7]])], { map: PARTLY })())).toEqual(['Nameless: no value', 'Bee: 7', 'Cee: no value']);
  });

  it('refuses series on a map whose regions have no ids', () => {
    expect(drawing([ONE], { map: mapOf(square(undefined, 'a', [0, 0, 10, 10])) })).toThrow('Invalid chart: map has no region with an id for its series to name: say in key which property holds it');
  });

  it('takes 100,000 rows in all', () => {
    expect(drawing([values(AS_MANY_AS_CAN_BE, { unmatched: 'leave-out' })])).not.toThrow();
  });

  it('refuses too many rows before it reads the first of them', () => {
    const { data, read } = watched();

    expect(drawing([values(TWICE_AS_MANY, { unmatched: 'leave-out' }), group(data)])).toThrow('Invalid chart: series hold at least 100002 rows in all');
    expect(read).toEqual([]);
  });

  it('matches an id written as a number and as text', () => {
    expect(titles(drawing([values([['2', 7]])])())).toEqual(['Ay: no value', 'Bee: 7', 'c: no value']);
    expect(titles(drawing([values([[2, 7]])])())).toEqual(['Ay: no value', 'Bee: 7', 'c: no value']);
  });

  it('leaves out rows that match nothing where the series says so', () => {
    expect(titles(drawing([values([['x', 1], ['a', 3]], { unmatched: 'leave-out' })])())).toEqual(['Ay: 3', 'Bee: no value', 'c: no value']);
    expect(titles(drawing([group(['x', 'c'], { unmatched: 'leave-out' })])())).toEqual(['Ay', 'Bee', 'c: Group']);
  });

  it('leaves the values of such rows off the colour axis', () => {
    const three = [['a', 1], [2, 3], ['c', 5]];

    expect(drawing([values([...three, ['x', 1000]], { unmatched: 'leave-out' })])()).toEqual(drawing([values(three)])());
  });

  it('refuses a row that matches nothing beside a series that leaves such rows out', () => {
    expect(drawing([values([['x', 1]], { unmatched: 'leave-out' }), group(['x'])])).toThrow('Invalid chart: series[1].data[0] is "x"');
  });
});

describe('the colours of a map', () => {
  it.each([
    ['a colour axis with nothing to colour', [group(['a'])], { colorAxis: { type: 'linear' } }, 'colorAxis needs a series coloured by value: choropleth, hexbin, density, or cartogram, points, bubble, spike, route or flow with a value in its rows'],
    ['a colour of the land', [ONE], { color: '#ff0000' }, 'color is not allowed: series[0] colours the regions by value, and one with no value is grey'],
    ['a fill of the map', [group(['c']), ONE], { style: { fill: '#ff0000' } }, 'style.fill is not allowed: series[1] is coloured by value, through the colour axis'],
    ['a fill of the series', [{ ...ONE, style: { fill: '#ff0000' } }], {}, 'series[0].style.fill is not allowed: the colour axis colours it by value'],
    ['a colour of the series', [{ ...ONE, color: '#ff0000' }], {}, 'series[0].color is not allowed: the colour axis colours it by value'],
    ['classes with no values to divide', [values([['a', null]])], { colorAxis: { type: 'linear', scale: 'quantile', classes: 3 } }, 'colorAxis.classes is 3, but there are no values'],
    ['values as labels where no region has one', [group(['a'])], { labels: 'value' }, 'labels is value, which needs a choropleth, bivariate or cartogram: without one, no region has a value'],
  ])('refuse %s', (_, series, extra, problem) => {
    expect(drawing(series, extra)).toThrow(`Invalid chart: ${problem}`);
  });
});
