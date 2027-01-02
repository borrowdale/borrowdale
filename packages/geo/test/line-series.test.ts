import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapSpec, type Plan } from '@borrowdale/geo';
import { titles } from './support/layout.js';
import { ROW } from './support/squares.js';

const at = (longitude: number, latitude: number, extra: object = {}) => ({ longitude, latitude, ...extra });
const HERE = at(5, 5, { name: 'Here' });
const THERE = at(25, 5, { name: 'There' });
const LINE = { from: HERE, to: THERE };
const route = (data: unknown, extra: object = {}) => ({ type: 'route', name: 'Routes', data, ...extra });
const flow = (data: unknown, extra: object = {}) => ({ type: 'flow', name: 'Flows', data, ...extra });
const drawing = (series: object[], extra: object = {}) => () =>
  layoutMap({ width: 400, height: 300, map: ROW, projection: { type: 'equirectangular' }, fit: 'map', series, ...extra } as unknown as MapSpec);
/** The tooltips of the lines on a map of three regions, which come after those of the regions. */
const linesOf = (series: object[], extra: object = {}) => titles(drawing(series, extra)()).slice(3);

const PLAN: Plan = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V50H0Z' }, { id: 'shop', name: 'Shop', path: 'M100 0H200V50H100Z' }] };
const ON_PLAN = { map: PLAN, projection: undefined, fit: undefined };
const COLORS = { colorAxis: { type: 'linear', min: 0, max: 10 } };
const SIZES = { sizeAxis: { title: 'Flights' } };
const AS_MANY_BUT_ONE = Array.from({ length: 99_999 }, () => LINE);
const stops = (count: number) => Array.from({ length: count }, (_, i) => at(6 + (i % 2), 5));

describe('the lines of a series', () => {
  it.each<[what: string, row: object, tooltip: string]>([
    ['between two places', LINE, 'Here to There'],
    ['with a name of its own', { ...LINE, name: 'The night train' }, 'The night train'],
    ['with an empty name', { ...LINE, name: '' }, 'Here to There'],
    ['between places without names', { from: at(5.25, 7.5), to: at(25, 5) }, '7.5° N, 5.25° E to 5° N, 25° E'],
    ['from the middle of a region', { from: { id: 'a' }, to: THERE }, 'Ay to There'],
    ['to a region without a name', { from: HERE, to: { id: 'c' } }, 'Here to c'],
    ['between regions, one by a number', { from: { id: 'a' }, to: { id: 2 } }, 'Ay to Bee'],
    ['from a region at a place of its own', { from: { id: 'a', ...at(2, 2) }, to: THERE }, 'Ay to There'],
    ['with stops, which its tooltip leaves out', { ...LINE, via: [at(15, 8, { name: 'Between' }), { id: 2 }] }, 'Here to There'],
    ['without any stops', { ...LINE, via: [] }, 'Here to There'],
    ['that ends where it starts, by a stop', { from: HERE, via: [THERE], to: HERE }, 'Here to Here'],
    ['with a value', { ...LINE, value: 4.5 }, 'Here to There: 4.5'],
    ['whose value is not known', { ...LINE, value: null }, 'Here to There: no value'],
  ])('take one %s', (_, row, tooltip) => {
    expect(linesOf([route([row])])).toEqual([tooltip]);
  });

  it('say how large they are, and with a value what both are', () => {
    expect(linesOf([flow([{ ...LINE, size: 1200 }])])).toEqual(['Here to There: 1,200']);
    expect(linesOf([flow([{ ...LINE, size: 1200, value: 4 }])], { ...SIZES, colorAxis: { type: 'linear', min: 0, max: 10, title: 'Delay' } })).toEqual(['Here to There: Flights 1,200, Delay 4']);
  });

  it('are left out without a size, or with one of 0', () => {
    expect(linesOf([flow([{ ...LINE, size: null }, { ...LINE, size: 0 }, { ...LINE, size: 1, name: 'One' }])])).toEqual(['One: 1']);
  });

  it('run between places and regions of a plan, in its units', () => {
    expect(titles(drawing([route([{ from: { x: 20, y: 10, name: 'Door' }, to: { id: 'shop' }, via: [{ x: 20, y: 40 }] }, { from: { x: 5, y: 5 }, to: { x: 150, y: 45 } }, { from: { id: 'hall' }, via: [{ id: 'shop' }], to: { id: 'hall' } }])], ON_PLAN)()).slice(2))
      .toEqual(['Door to Shop', '5, 5 to 150, 45', 'Hall to Hall']);
  });

  // On a globe the first would be one place by two longitudes, and the second two places opposite each other.
  it('run between places of a plan whatever their numbers would be on a globe', () => {
    expect(drawing([route([{ from: { x: 10, y: 0 }, to: { x: 370, y: 0 } }, { from: { x: 10, y: 0 }, to: { x: 190, y: 0 } }])], ON_PLAN)).not.toThrow();
  });

  it('may be yet to come, with a colour axis or not', () => {
    expect(linesOf([route([]), flow([])])).toEqual([]);
    expect(linesOf([route([])], COLORS)).toEqual([]);
    expect(linesOf([flow([])], COLORS)).toEqual([]);
    expect(linesOf([route([], { labels: 'value' })])).toEqual([]);
  });

  it('leave a colour axis to the series that has values, while they have no rows', () => {
    expect(linesOf([{ type: 'points', name: 'Points', data: [{ ...HERE, value: 3 }] }, route([])], COLORS)).toEqual(['Here: 3']);
  });

  it('keep a colour of their own beside values, while they have no rows', () => {
    const dots = { type: 'points', name: 'Points', data: [{ ...HERE, value: 3 }] };

    expect(linesOf([dots, route([], { color: '#ff0000' }), flow([], { name: 'F', style: { fill: '#ff0000' } })], COLORS)).toEqual(['Here: 3']);
    expect(linesOf([route([{ ...LINE, value: 3 }]), route([], { name: 'Own', style: { stroke: '#ff0000' } })], COLORS)).toEqual(['Here to There: 3']);
  });

  it('are left out where one of their places is a region that the map does not have, if the series says so', () => {
    const rows = [{ from: { id: 'x' }, to: THERE }, { from: HERE, to: { id: 'x' } }, { ...LINE, via: [{ id: 'x' }] }, { from: { id: 'x', ...at(2, 2) }, to: THERE }];

    expect(linesOf([route(rows, { unmatched: 'leave-out' })])).toEqual(['x to There']);
  });

  it('have at most 1,000 stops', () => {
    expect(drawing([route([{ ...LINE, via: stops(1000) }])], { width: 200, height: 100 })).not.toThrow();
    expect(drawing([route([{ ...LINE, via: stops(1001) }])])).toThrow('Invalid chart: series[0].data[0].via must have 0 to 1000 entries, got 1001');
  });

  it('count their stops before they are read', () => {
    expect(drawing([route(AS_MANY_BUT_ONE), route([{ ...LINE, via: ['not read'] }], { name: 'More' })])).toThrow('Invalid chart: series hold at least 100001 rows in all');
  });
});

describe('a series of lines', () => {
  it.each<[what: string, series: object[], extra: object, problem: string]>([
    ['a line without a start', [route([{ to: THERE }])], {}, 'series[0].data[0].from is missing'],
    ['a line without an end', [route([{ from: HERE }])], {}, 'series[0].data[0].to is missing'],
    ['an end without a place', [route([{ from: { name: 'Nowhere' }, to: THERE }])], {}, 'series[0].data[0].from needs a longitude and a latitude, or the id of a region'],
    ['an end with a size', [route([{ from: { ...HERE, size: 3 }, to: THERE }])], {}, 'series[0].data[0].from has an unknown key, "size"'],
    ['an end with a value', [route([{ from: HERE, to: { ...THERE, value: 3 } }])], {}, 'series[0].data[0].to has an unknown key, "value"'],
    ['a stop off the globe', [route([{ ...LINE, via: [HERE, at(5, 95)] }])], {}, 'series[0].data[0].via[1].latitude must be a number from -90 to 90, got 95'],
    ['a region that the map does not have', [route([{ from: HERE, to: { id: 'x' } }])], {}, 'series[0].data[0].to.id is "x", which no region has as its id'],
    ['degrees on a plan', [route([LINE])], ON_PLAN, 'series[0].data[0].from.longitude is not for this map'],
    ['a line to where it starts', [route([{ from: HERE, to: at(5, 5) }])], {}, 'series[0].data[0].to is the same place as series[0].data[0].from: a line needs to get from one place to another'],
    ['a stop where the line is already', [route([{ ...LINE, via: [at(9, 5), at(9, 5)] }])], {}, 'series[0].data[0].via[1] is the same place as series[0].data[0].via[0]'],
    ['a line on a plan to where it starts', [route([{ from: { x: 5, y: 5 }, to: { x: 5, y: 5 } }])], ON_PLAN, 'series[0].data[0].to is the same place as series[0].data[0].from'],
    ['a line to the opposite side of the globe', [route([{ from: HERE, to: at(-175, -5) }])], {}, 'series[0].data[0].to is opposite series[0].data[0].from on the globe, where every way is as short: give a stop in series[0].data[0].via'],
    ['a size in a route', [route([{ ...LINE, size: 3 }])], {}, 'series[0].data[0] has an unknown key, "size"'],
    ['a flow without a size', [flow([LINE])], {}, 'series[0].data[0].size is missing'],
    ['a size below 0', [flow([{ ...LINE, size: -1 }])], {}, 'series[0].data[0].size must be a number from 0'],
    ['a value in a later row alone', [route([LINE, { ...LINE, value: 3 }])], {}, 'series[0].data[1].value is not allowed: the first row has none'],
    ['a value in the first row alone', [route([{ ...LINE, value: 3 }, LINE])], {}, 'series[0].data[1].value is missing'],
    ['a name on two lines', [route([{ ...LINE, name: 'Night\ntrain' }])], {}, 'series[0].data[0].name is not valid: Text must be a single line'],
    ['a bend past half of its length', [route([LINE], { bend: 0.6 })], {}, 'series[0].bend must be a number from -0.5 to 0.5, got 0.6'],
    ['links of another kind', [route([LINE], { links: 'ribbon' })], {}, 'series[0].links must be one of line, arrow, got "ribbon"'],
    ['values as labels where it has none', [route([LINE], { labels: 'value' })], {}, 'series[0].labels is value, which needs a value in the rows'],
    ['a width of its own', [route([LINE], { symbolSize: 4 })], {}, 'series[0] has an unknown key, "symbolSize"'],
    ['sizes and values without a title', [flow([{ ...LINE, size: 1, value: 3 }])], {}, 'sizeAxis is missing'],
    ['a colour beside values', [route([{ ...LINE, value: 3 }], { color: '#ff0000' })], {}, 'series[0].color is not allowed: the colour axis colours it by value'],
    ['a stroke over the colours of routes', [route([{ ...LINE, value: 3 }], { style: { stroke: '#ff0000' } })], {}, 'series[0].style.stroke is not allowed: the colour axis colours it by value'],
    ['a fill over the colours of flows', [flow([{ ...LINE, size: 1, value: 3 }], { style: { fill: '#ff0000' } })], SIZES, 'series[0].style.fill is not allowed: the colour axis colours it by value'],
  ])('refuses %s', (_, series, extra, problem) => {
    expect(drawing(series, extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it('takes values as labels of flows without a value, which have a size', () => {
    expect(drawing([flow([{ ...LINE, size: 1 }], { labels: 'value' })])).not.toThrow();
  });
});

const PLAIN_ROUTE = route([LINE]);
const PLAIN_FLOW = flow([{ ...LINE, size: 1 }]);
const VALUED_ROUTE = route([{ ...LINE, value: 3 }]);
const VALUED_FLOW = flow([{ ...LINE, size: 1, value: 3 }]);
const GROUP = { type: 'regions', name: 'Group', data: ['a'] };
const VALUES = { type: 'choropleth', name: 'Values', data: [['a', 1]] };
const TWO_VALUES = { type: 'bivariate', name: 'Two', data: [['a', 1, 1]], x: { title: 'X', breaks: [1, 2] }, y: { title: 'Y', breaks: [1, 2] } };
const DOTS = { type: 'points', name: 'Dots', data: [HERE] };
const VALUED_DOTS = { type: 'points', name: 'Dots', data: [{ ...HERE, value: 3 }] };
const BUBBLES = { type: 'bubble', name: 'Bubbles', data: [{ ...HERE, size: 1 }] };
const SPIKES = { type: 'spike', name: 'Spikes', data: [{ ...HERE, size: 1 }] };
const PIES = { type: 'pie', name: 'Pies', parts: [{ name: 'P' }, { name: 'Q' }], data: [{ ...HERE, values: [1, 2] }] };
const PIES_BY_TOTAL = { ...PIES, area: 'total' };
const HEXAGONS = { type: 'hexbin', name: 'Hexagons', data: [HERE] };
const DENSITY = { type: 'density', name: 'Density', data: [HERE, at(7, 5)] };
const SIZED_REGIONS = { type: 'cartogram', name: 'Sizes', data: [['a', 1]] };
const EQUAL_AREA = { projection: { type: 'equalEarth' } };

describe('on one map', () => {
  it.each<[what: string, line: object, other: object]>([
    ['routes and groups of regions', PLAIN_ROUTE, GROUP],
    ['routes and regions by value', PLAIN_ROUTE, VALUES],
    ['routes and regions by two values', PLAIN_ROUTE, TWO_VALUES],
    ['routes by value and regions by two values', VALUED_ROUTE, TWO_VALUES],
    ['routes and dots', PLAIN_ROUTE, DOTS],
    ['routes and dots by value', PLAIN_ROUTE, VALUED_DOTS],
    ['routes by value and dots', VALUED_ROUTE, DOTS],
    ['routes and bubbles', PLAIN_ROUTE, BUBBLES],
    ['routes and spikes', PLAIN_ROUTE, SPIKES],
    ['routes and pies by their total', PLAIN_ROUTE, PIES_BY_TOTAL],
    ['routes and hexagons', PLAIN_ROUTE, HEXAGONS],
    ['routes and a density', PLAIN_ROUTE, DENSITY],
    ['routes and flows', PLAIN_ROUTE, PLAIN_FLOW],
    ['routes by value and flows', VALUED_ROUTE, PLAIN_FLOW],
    ['routes and more routes', PLAIN_ROUTE, route([LINE], { name: 'More' })],
    ['flows and groups of regions', PLAIN_FLOW, GROUP],
    ['flows and regions by value', PLAIN_FLOW, VALUES],
    ['flows and dots', PLAIN_FLOW, DOTS],
    ['flows and pies of one size', PLAIN_FLOW, PIES],
    ['flows and hexagons', PLAIN_FLOW, HEXAGONS],
    ['flows and a density', PLAIN_FLOW, DENSITY],
    ['flows and more flows', PLAIN_FLOW, flow([{ ...LINE, size: 2 }], { name: 'More' })],
  ])('stand %s, in either order', (_, line, other) => {
    expect(drawing([line, other], EQUAL_AREA)).not.toThrow();
    expect(drawing([other, line], EQUAL_AREA)).not.toThrow();
  });

  it.each<[line: string, other: string, lineSeries: object, otherSeries: object]>([
    ['a flow series', 'a bubble series', PLAIN_FLOW, BUBBLES],
    ['a flow series', 'a spike series', PLAIN_FLOW, SPIKES],
    ['a flow series', 'a pie series', PLAIN_FLOW, PIES_BY_TOTAL],
  ])('the size axis does not serve %s beside %s, in either order', (line, other, lineSeries, otherSeries) => {
    expect(drawing([lineSeries, otherSeries])).toThrow(`Invalid chart: series[1] is ${other}, which cannot be on the size axis beside series[0], ${line}`);
    expect(drawing([otherSeries, lineSeries])).toThrow(`Invalid chart: series[1] is ${line}, which cannot be on the size axis beside series[0], ${other}`);
  });

  it.each<[line: string, other: string, lineSeries: object, otherSeries: object]>([
    ['a route series', 'a choropleth series', VALUED_ROUTE, VALUES],
    ['a route series', 'a points series', VALUED_ROUTE, VALUED_DOTS],
    ['a route series', 'a hexbin series', VALUED_ROUTE, HEXAGONS],
    ['a route series', 'a density series', VALUED_ROUTE, DENSITY],
    ['a route series', 'a flow series', VALUED_ROUTE, VALUED_FLOW],
    ['a flow series', 'a choropleth series', VALUED_FLOW, VALUES],
    ['a flow series', 'a density series', VALUED_FLOW, DENSITY],
  ])('the colour axis does not serve %s beside %s, in either order', (line, other, lineSeries, otherSeries) => {
    expect(drawing([lineSeries, otherSeries], { ...EQUAL_AREA, ...SIZES })).toThrow(`Invalid chart: series[1] is ${other}, which cannot be on the colour axis beside series[0], ${line}`);
    expect(drawing([otherSeries, lineSeries], { ...EQUAL_AREA, ...SIZES })).toThrow(`Invalid chart: series[1] is ${line}, which cannot be on the colour axis beside series[0], ${other}`);
  });

  it.each<[line: string, series: object]>([['a route series', PLAIN_ROUTE], ['a flow series', PLAIN_FLOW]])('regions as large as their size leave no room for %s, in either order', (line, series) => {
    expect(drawing([series, SIZED_REGIONS], EQUAL_AREA)).toThrow(`Invalid chart: series[1] is a cartogram series, which cannot share a map with series[0], ${line}`);
    expect(drawing([SIZED_REGIONS, series], EQUAL_AREA)).toThrow(`Invalid chart: series[1] is ${line}, which cannot share a map with series[0], a cartogram series`);
  });
});
