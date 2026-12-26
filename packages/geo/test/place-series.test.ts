import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapSpec, type Plan } from '@borrowdale/geo';
import { legendWords, titles } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

const points = (data: unknown, extra: object = {}) => ({ type: 'points', name: 'Points', data, ...extra });
const bubble = (data: unknown, extra: object = {}) => ({ type: 'bubble', name: 'Bubbles', data, ...extra });
const spike = (data: unknown, extra: object = {}) => ({ type: 'spike', name: 'Spikes', data, ...extra });
const drawing = (series: object[], extra: object = {}) => () =>
  layoutMap({ width: 400, height: 300, map: ROW, projection: { type: 'equirectangular' }, fit: 'map', series, ...extra } as unknown as MapSpec);
/** The tooltips of the places on a map of three regions, which come after those of the regions. */
const placesOf = (series: object[], extra: object = {}) => titles(drawing(series, extra)()).slice(3);

const AT = { longitude: 5, latitude: 5 };
const NAMED = { ...AT, name: 'Here' };
const PLAN: Plan = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V50H0Z' }] };
const ON_PLAN = { map: PLAN, projection: undefined, fit: undefined };
// An island that a coarse map has reduced to a line.
const SPECK = mapOf(square('a', 'Ay', [0, 0, 10, 10]), square('speck', 'Speck', [15, 5, 15, 5]));
const PLAN_SPECK: Plan = { type: 'Plan', regions: [...PLAN.regions, { id: 'speck', path: 'M5 5h1h-1Z' }] };
const WITHOUT_IDS = mapOf(square(undefined, 'Nameless', [0, 0, 10, 10]));
const EMPTIES = Array.from({ length: 29 }, (_, i) => points([], { name: `Empty ${i}` }));
const AS_MANY_AS_CAN_BE = Array.from({ length: 100_000 }, () => ({ longitude: 100, latitude: 5 }));

describe('the places of a series', () => {
  it.each<[what: string, row: object, tooltip: string]>([
    ['at its own place', NAMED, 'Here'],
    ['without a name', { longitude: 5.25, latitude: 7.5 }, '7.5° N, 5.25° E'],
    ['with a value', { ...NAMED, value: 4.5 }, 'Here: 4.5'],
    ['whose value is not known', { ...NAMED, value: null }, 'Here: no value'],
    ['in the middle of a region', { id: 'a' }, 'Ay'],
    ['in a region that a number names', { id: 2 }, 'Bee'],
    ['in a region without a name', { id: 'c' }, 'c'],
    ['in a region, with a name of its own', { id: 'a', name: 'The capital' }, 'The capital'],
    ['of a region, at its own place', { id: 'a', ...AT }, 'Ay'],
    ['in a region, with an empty name', { id: 'a', name: '' }, 'Ay'],
    ['in a region without a name, with an empty one', { id: 'c', name: '' }, 'c'],
    ['at its own place, with an empty name', { longitude: 5.25, latitude: 7.5, name: '' }, '7.5° N, 5.25° E'],
    ['with an empty id', { ...AT, id: '' }, '5° N, 5° E'],
    ['with a name in place of an id that could not be one', { ...NAMED, id: 'a\nb' }, 'Here'],
  ])('takes one %s', (_, row, tooltip) => {
    expect(placesOf([points([row], { unmatched: 'leave-out' })])).toEqual([tooltip]);
  });

  it('writes south and west of a place without a name', () => {
    expect(placesOf([points([{ longitude: -5, latitude: -7.5 }])], { fit: 'sphere' })).toEqual(['7.5° S, 5° W']);
  });

  it('takes a place on a plan in its units', () => {
    expect(titles(drawing([points([{ x: 20, y: 10 }, { x: 30, y: 10, name: 'Door' }, { id: 'hall' }])], ON_PLAN)())).toEqual(['Hall', '20, 10', 'Door', 'Hall']);
  });

  it('takes a series without rows, with a colour axis or not', () => {
    expect(placesOf([points([])])).toEqual([]);
    expect(placesOf([points([])], { colorAxis: { type: 'linear', min: 0, max: 1 } })).toEqual([]);
    expect(placesOf([bubble([])], { colorAxis: { type: 'linear', min: 0, max: 1 } })).toEqual([]);
    expect(placesOf([points([], { labels: 'value' })])).toEqual([]);
  });

  // The hall is 100 wide and 50 high, and the drawing is higher than that asks for.
  it('takes a place beside a plan that is still on the drawing', () => {
    expect(titles(drawing([points([{ x: -2, y: 10, name: 'Gate' }, { x: 20, y: -10, name: 'Yard' }])], ON_PLAN)())).toEqual(['Hall', 'Gate', 'Yard']);
  });

  // The hall moves to the right to make room for the mark, whose place is out of view then.
  it('takes a place at the edge of the drawing of a plan, though the room for its mark pushes it out', () => {
    const square = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V100H0Z' }] };

    expect(titles(drawing([bubble([{ x: -31.5, y: 50, name: 'Edge', size: 1 }])], { ...ON_PLAN, map: square, width: 480, height: 320, legend: 'none' })())).toEqual(['Hall', 'Edge: 1']);
  });

  it('leaves out what is out of view', () => {
    expect(placesOf([points([{ longitude: 100, latitude: 5 }, NAMED])])).toEqual(['Here']);
    expect(titles(drawing([points([{ x: 200, y: 10 }, { x: 20, y: 90 }, { x: -40, y: 10 }, { x: 20, y: -40 }])], ON_PLAN)())).toEqual(['Hall']);
  });

  it('leaves out a row in the middle of a region of which nothing is drawn, unless it gives a place', () => {
    const rows = [{ id: 'speck' }, { id: 'speck', ...AT }, { id: 'a' }];

    expect(titles(drawing([points(rows)], { map: SPECK })())).toEqual(['Ay', 'Speck', 'Ay']);
    expect(titles(drawing([points([{ id: 'speck' }, { id: 'hall' }])], { ...ON_PLAN, map: PLAN_SPECK })())).toEqual(['Hall', 'Hall']);
  });

  it('leaves out a row whose region is not on the map, where told to', () => {
    expect(placesOf([points([{ id: 'x' }, { id: 'a' }], { unmatched: 'leave-out' })])).toEqual(['Ay']);
  });

  it('keeps a row whose region is not on the map at its own place, where told to leave such out', () => {
    expect(placesOf([points([{ id: 'x', ...NAMED }], { unmatched: 'leave-out' })])).toEqual(['Here']);
  });

  it('calls such a row by its id where it has no name', () => {
    expect(placesOf([points([{ id: 'x', ...AT }], { unmatched: 'leave-out' })])).toEqual(['x']);
    expect(placesOf([bubble([{ id: 7, ...AT, size: 3 }], { unmatched: 'leave-out' })])).toEqual(['7: 3']);
  });

  it('names a region in several rows and several series', () => {
    expect(placesOf([{ type: 'regions', name: 'Group', data: ['a'] }, points([{ id: 'a' }, { id: 'a' }]), bubble([{ id: 'a', size: 1 }])])).toEqual(['Ay: 1', 'Ay', 'Ay']);
  });

  it.each<[what: string, row: object | number, problem: string]>([
    ['that is no object', 5, 'series[0].data[0] must be an object, got 5'],
    ['without a place', { name: 'Nowhere' }, 'series[0].data[0] needs a longitude and a latitude, or the id of a region'],
    ['with half a place', { longitude: 5 }, 'series[0].data[0].latitude is missing'],
    ['with the other half', { latitude: 5 }, 'series[0].data[0].longitude is missing'],
    ['past the pole', { longitude: 5, latitude: 95 }, 'series[0].data[0].latitude must be a number from -90 to 90, got 95'],
    ['past 180°', { longitude: 200, latitude: 5 }, 'series[0].data[0].longitude must be a number from -180 to 180, got 200'],
    ['placed as on a plan', { x: 5, y: 5 }, 'series[0].data[0].x is not for this map: a place on a globe has a longitude and a latitude'],
    ['with an unknown key', { ...AT, lat: 5 }, 'series[0].data[0] has an unknown key, "lat"'],
    ['with a size a dot has not', { ...AT, size: 5 }, 'series[0].data[0] has an unknown key, "size"'],
    ['of a region the map has not', { id: 'x' }, 'series[0].data[0].id is "x", which no region has as its id: the map\'s are such as "a", "2" and "c"'],
    ['that gives a region by its name', { id: 'Ay' }, 'series[0].data[0].id is "Ay", the name of a region: give its id, "a"'],
    ['with a name that is no text', { ...AT, name: 5 }, 'series[0].data[0].name must be a string of at most 1000 characters, got 5'],
    ['with a value that is no number', { ...AT, value: 'high' }, 'series[0].data[0].value must be'],
    ['with too large a value', { ...AT, value: 2e15 }, 'series[0].data[0].value must be a number from -1e15 to 1e15 or null, got 2000000000000000'],
  ])('refuses one %s', (_, row, problem) => {
    expect(drawing([points([row])])).toThrow(`Invalid chart: ${problem}`);
  });

  // Told where the row is read, before the first of them stops the whole map as it is drawn.
  it.each<[what: string, row: object, problem: string]>([
    ['a character that SVG cannot hold', { ...AT, name: 'He\u0000re' }, 'series[0].data[0].name is not valid: Text contains U+0000, which SVG cannot hold'],
    ['half a character', { ...AT, name: 'Here\ud800' }, 'series[0].data[0].name is not valid: Text contains U+D800, which SVG cannot hold'],
    ['a line break', { ...AT, name: 'He\nre' }, 'series[0].data[0].name is not valid: Text must be a single line'],
    ['a carriage return', { ...AT, name: 'He\rre' }, 'series[0].data[0].name is not valid: Text must be a single line'],
    ['a next line', { ...AT, name: 'He\u0085re' }, 'series[0].data[0].name is not valid: Text must be a single line'],
    ['a line separator', { ...AT, name: 'He\u2028re' }, 'series[0].data[0].name is not valid: Text must be a single line'],
    ['a paragraph separator', { ...AT, name: 'He\u2029re' }, 'series[0].data[0].name is not valid: Text must be a single line'],
    // Each is drawn as three characters.
    ['too many characters once they are drawn', { ...AT, name: '\ufb2c'.repeat(334) }, 'series[0].data[0].name is not valid: Text is too long (more than 1000 characters)'],
    ['such a character in an id that is its name', { ...AT, id: 'x\u0000' }, 'series[0].data[0].id is not valid: Text contains U+0000, which SVG cannot hold'],
  ])('refuses a name with %s', (_, row, problem) => {
    expect(drawing([points([row], { unmatched: 'leave-out' })])).toThrow(`Invalid chart: ${problem}`);
  });

  it('takes a name that has 1,000 characters once it is drawn', () => {
    expect(drawing([points([{ ...AT, name: `${'\ufb2c'.repeat(333)}a` }, { ...AT, name: 'e\u0301'.repeat(500) }], { labels: 'name' })])).not.toThrow();
  });

  it('refuses a sized row with an empty name', () => {
    expect(drawing([bubble([{ ...AT, name: '', size: 3 }])])).toThrow('Invalid chart: series[0].data[0] needs a name, or the id of a region, for its tooltip to say what it is');
  });

  it('refuses degrees on a plan', () => {
    expect(drawing([points([AT])], ON_PLAN)).toThrow('Invalid chart: series[0].data[0].longitude is not for this map: a place on a plan has an x and a y, in its units');
    expect(drawing([points([{ name: 'Nowhere' }])], ON_PLAN)).toThrow('Invalid chart: series[0].data[0] needs an x and a y, or the id of a region');
    expect(drawing([points([{ x: 2e15, y: 5 }])], ON_PLAN)).toThrow('Invalid chart: series[0].data[0].x must be a number from -1e15 to 1e15, got 2000000000000000');
  });

  it('refuses an id on a map whose regions have none', () => {
    expect(drawing([points([{ id: 'a' }])], { map: WITHOUT_IDS })).toThrow('Invalid chart: map has no region with an id for its series to name: say in key which property holds it');
    expect(titles(drawing([points([NAMED])], { map: WITHOUT_IDS })())).toEqual(['Nameless', 'Here']);
  });

  it.each<[what: string, rows: object[], problem: string]>([
    ['a value after a row without', [NAMED, { ...NAMED, value: 5 }], 'series[0].data[1].value is not allowed: the first row has none, and either every row has one or none does'],
    ['no value after a row with one', [{ ...NAMED, value: 5 }, NAMED], 'series[0].data[1].value is missing'],
  ])('refuses %s', (_, rows, problem) => {
    expect(drawing([points(rows)])).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([['bubble', bubble], ['spike', spike]])('refuses a row of a %s without a size, a name or a size of 0 or more', (_, sized) => {
    expect(drawing([sized([NAMED])])).toThrow('Invalid chart: series[0].data[0].size is missing');
    expect(drawing([sized([{ ...AT, size: 5 }])])).toThrow('Invalid chart: series[0].data[0] needs a name, or the id of a region, for its tooltip to say what it is');
    expect(drawing([sized([{ ...NAMED, size: -1 }])])).toThrow('Invalid chart: series[0].data[0].size must be a number from 0 to 1e15 or null, got -1');
    expect(drawing([sized([{ ...NAMED, size: 2e15 }])])).toThrow('Invalid chart: series[0].data[0].size must be a number from 0 to 1e15 or null, got 2000000000000000');
  });

  it('refuses labels of a value where there is none, and dots out of range', () => {
    expect(drawing([points([NAMED], { labels: 'value' })])).toThrow('Invalid chart: series[0].labels is value, which needs a value in the rows');
    expect(drawing([points([NAMED], { symbolSize: 1 })])).toThrow('Invalid chart: series[0].symbolSize must be a number from 2 to 60, got 1');
    expect(drawing([bubble([], { symbolSize: 5 })])).toThrow('Invalid chart: series[0] has an unknown key, "symbolSize"');
  });

  it('takes as many rows as a map may have, and no more', () => {
    expect(placesOf([points(AS_MANY_AS_CAN_BE)])).toEqual([]);
    expect(drawing([points(AS_MANY_AS_CAN_BE), points([NAMED], { name: 'More' })])).toThrow('Invalid chart: series hold at least 100001 rows in all, more than 100000');
  });
});

const VALUES = { type: 'choropleth', name: 'Values', data: [['a', 1]] };
const GROUP = { type: 'regions', name: 'Group', data: ['a'] };
const PAIR = { type: 'bivariate', name: 'Pairs', data: [['a', 1, 1]], x: { title: 'X', breaks: [1, 2] }, y: { title: 'Y', breaks: [1, 2] } };
const SIZES = { type: 'cartogram', name: 'Sizes', data: [['a', 1]] };
const EQUAL = { projection: { type: 'equalEarth' } };

describe('series that share a map', () => {
  it.each([
    ['dots on values', points([NAMED]), VALUES, ['Here']],
    ['dots on two values', points([NAMED]), PAIR, ['Here']],
    ['dots on groups', points([NAMED]), GROUP, ['Here']],
    ['dots and bubbles', points([NAMED]), bubble([{ ...NAMED, size: 1 }]), ['Here: 1', 'Here']],
    ['dots and spikes', points([NAMED]), spike([{ ...NAMED, size: 1 }]), ['Here: 1', 'Here']],
    ['bubbles on values', bubble([{ ...NAMED, size: 1 }]), VALUES, ['Here: 1']],
    ['bubbles on two values', bubble([{ ...NAMED, size: 1 }]), PAIR, ['Here: 1']],
    ['spikes on groups', spike([{ ...NAMED, size: 1 }]), GROUP, ['Here: 1']],
    ['two of dots', points([NAMED]), points([NAMED], { name: 'More' }), ['Here', 'Here']],
  ])('can be %s, in either order', (_, a, b, tooltips) => {
    expect(placesOf([a, b])).toEqual(tooltips);
    expect(placesOf([b, a])).toEqual(tooltips);
  });

  it.each([
    ['bubbles and spikes', bubble([]), spike([])],
    ['dots and regions as large as a value', points([]), SIZES],
    ['bubbles and regions as large as a value', bubble([]), SIZES],
    ['spikes and regions as large as a value', spike([]), SIZES],
  ])('cannot be %s, in either order', (_, a, b) => {
    expect(drawing([a, b], EQUAL)).toThrow('Invalid chart: series[1] is a');
    expect(drawing([b, a], EQUAL)).toThrow('which cannot share a map with series[0]');
  });

  it.each([
    ['dots by value on regions by value', points([{ ...NAMED, value: 1 }]), VALUES, 'a choropleth series, which cannot be on the colour axis beside series[0], a points series'],
    ['dots and bubbles by value', points([{ ...NAMED, value: 1 }]), bubble([{ ...NAMED, size: 1, value: 1 }]), 'a bubble series, which cannot be on the colour axis beside series[0], a points series'],
  ])('cannot be %s, in either order, as one colour axis would serve both', (_, a, b, problem) => {
    expect(drawing([a, b], { sizeAxis: { title: 'Size' } })).toThrow(`Invalid chart: series[1] is ${problem}: the axis serves one type of series at a time`);
    expect(drawing([b, a], { sizeAxis: { title: 'Size' } })).toThrow('which cannot be on the colour axis beside series[0]');
  });

  // Its data may be yet to come, or filtered down to nothing.
  it.each<[what: string, empty: object, colored: object, axes: object]>([
    ['dots on regions by value', points([]), VALUES, {}],
    ['bubbles on regions by value', bubble([]), VALUES, {}],
    ['dots beside bubbles by value', points([]), bubble([{ ...NAMED, size: 1, value: 1 }]), { sizeAxis: { title: 'Size' } }],
    ['dots beside dots by value', points([], { name: 'More', color: '#c92a2a' }), points([{ ...NAMED, value: 1 }]), {}],
    ['dots with a fill beside dots by value', points([], { name: 'More', style: { fill: '#c92a2a' } }), points([{ ...NAMED, value: 1 }]), {}],
    ['spikes in a line of their own beside spikes by value', spike([], { name: 'More', style: { stroke: '#c92a2a' } }), spike([{ ...NAMED, size: 1, value: 1 }]), { sizeAxis: { title: 'Size' } }],
  ])('can be without rows beside the values of another, as %s', (_, empty, colored, axes) => {
    const extra = { colorAxis: { type: 'linear' }, ...axes };

    expect(titles(drawing([empty, colored], extra)())).toEqual(titles(drawing([colored], extra)()));
    expect(titles(drawing([colored, empty], extra)())).toEqual(titles(drawing([colored], extra)()));
  });

  // Its line is not what the colour axis colours: with rows by value it would keep it.
  it('stay on the colour axis without rows, where they have a line of their own round dots', () => {
    const outlined = points([], { name: 'More', style: { stroke: '#c92a2a' } });

    expect(legendWords(drawing([points([{ ...NAMED, value: 1 }]), outlined], { colorAxis: { type: 'linear', title: 'Rate', min: 0, max: 1 } })())).toEqual(['Rate', '0', '1']);
  });

  it('share the colour axis with one of the same type where neither has rows', () => {
    expect(legendWords(drawing([points([]), points([], { name: 'More' })], { colorAxis: { type: 'linear', title: 'Rate', min: 0, max: 1 } })())).toEqual(['Rate', '0', '1']);
  });

  it('take the colour axis one after the other where none has rows, the first of them with its type', () => {
    const extra = { colorAxis: { type: 'linear', title: 'Rate', min: 0, max: 1 } };

    expect(legendWords(drawing([points([]), bubble([])], extra)())).toEqual(['Bubbles', 'Rate', '0', '1']);
    expect(legendWords(drawing([bubble([]), points([])], extra)())).toEqual(['Points', 'Rate', '0', '1']);
  });

  // The colour axis is for the one that has none.
  it('can have a colour of its own beside another, where neither has rows', () => {
    const [plain, red] = [points([]), points([], { name: 'More', color: '#c92a2a' })];
    const extra = { colorAxis: { type: 'linear', title: 'Rate', min: 0, max: 1 } };

    expect(legendWords(drawing([plain, red], extra)())).toEqual(['More', 'Rate', '0', '1']);
    expect(legendWords(drawing([red, plain], extra)())).toEqual(['More', 'Rate', '0', '1']);
  });

  it('cannot have a colour of its own where the colour axis is for it alone, without rows', () => {
    expect(drawing([points([], { color: '#c92a2a' })], { colorAxis: { type: 'linear' } })).toThrow('Invalid chart: series[0].color is not allowed: the colour axis colours it by value');
  });

  // As many as the palette has colours for, and one more.
  it('take no colours beside one of their type by value, without rows', () => {
    expect(placesOf([points([{ ...NAMED, value: 1 }]), ...EMPTIES], { colorAxis: { type: 'linear' } })).toEqual(['Here: 1']);
  });

  it('are named in the legend where they have no rows and another has the colour axis', () => {
    expect(legendWords(drawing([points([]), VALUES], { colorAxis: { type: 'linear', title: 'Rate' } })()).slice(0, 2)).toEqual(['Points', 'Rate']);
  });

  it('share one colour axis where they are of one type', () => {
    expect(placesOf([points([{ ...NAMED, value: 1 }]), points([{ ...NAMED, value: 9 }], { name: 'More' })])).toEqual(['Here: 1', 'Here: 9']);
  });
});
