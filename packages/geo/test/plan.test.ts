import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { mapEdges, pathsOf } from '../src/borders.js';
import { readMap } from '../src/map-source.js';
import { fills, legendShapes, lines, reach, shapes, titles, withHole, written } from './support/layout.js';
import { DEFAULT_NAMES } from './support/reading.js';

const planOf = (...regions: unknown[]) => ({ type: 'Plan', regions });
/** A region without an id for each path. */
const paths = (...given: unknown[]) => planOf(...given.map((path) => ({ path })));
const read = (plan: unknown, [width, height] = [100, 100]) => readMap('map', plan, 'plan', { object: undefined, names: DEFAULT_NAMES, width, height });
const reading = (plan: unknown) => () => read(plan);
/** The rings of each region of a plan. */
const ringsOf = (plan: unknown, size?: [number, number]) => read(plan, size).map(({ areas }) => areas.flat());
const draw = (plan: unknown, extra: object = {}) => layoutMap({ width: 300, height: 200, map: plan, ...extra } as unknown as MapSpec);
const drawing = (plan: unknown, extra: object = {}) => () => draw(plan, extra);

const SQUARE = 'M0 0H100V100H0Z';
const ROUND = 'M0 50A50 50 0 0 1 100 50A50 50 0 0 1 0 50Z';
/** Two rooms with a curved wall between them, which each draws the other way round. */
const CURVED = [
  ['curves', 'M0 0H50C80 30 20 70 50 100H0Z', 'M50 100C20 70 80 30 50 0H100V100Z'],
  ['curves of one control point', 'M0 0H50Q90 50 50 100H0Z', 'M100 0V100H50Q90 50 50 0Z'],
  ['arcs', 'M0 0H50A60 60 0 0 1 50 100H0Z', 'M50 100A60 60 0 0 0 50 0H100V100Z'],
] as const;
const ROOMS = planOf({ id: 1, name: 'Hall', path: 'M0 0H100V100H0Z' }, { id: 'shop', name: 'Shop', path: 'M100 0H200V100H100Z' });
/** A ring of `count` places from `left` on, there and back in two rows. */
const long = (count: number, left = 0) => `M${left} 0${Array.from({ length: count - 1 }, (_, i) => (i < count / 2 ? `L${left + i + 1} 0` : `L${left + count - i} 9`)).join('')}Z`;
const MUCH_TO_READ = `${SQUARE}${'z '.repeat(300_000)}`;
/** Curves of the largest extent, one above the other. */
const CURVES = Array.from({ length: 1200 }, (_, i) => `M0 ${i}C${1e5 + i} -4e5 -4e5 4e5 1e5 ${i}Z`).join('');

describe('the regions of a plan', () => {
  it('are read with their ids and names as text, and their outlines as rings', () => {
    expect(read(planOf({ id: 7, name: 'Hall', path: SQUARE }))).toEqual([{ id: '7', name: 'Hall', path: 'map.regions[0]', areas: [[[[0, 0], [100, 0], [100, 100], [0, 100]]]] }]);
  });

  it('have all the outlines of a path in one area, holes and parts alike', () => {
    const [region] = read(paths('M0 0H100V100H0Z M20 20H40V40H20Z M120 0h50v50h-50z'));

    expect(region!.areas).toHaveLength(1);
    expect(region!.areas[0]).toEqual([
      [[0, 0], [100, 0], [100, 100], [0, 100]], [[20, 20], [40, 20], [40, 40], [20, 40]], [[120, 0], [170, 0], [170, 50], [120, 50]],
    ]);
  });

  it('are closed where their path leaves them open', () => {
    expect(ringsOf(paths('M0 0H100V100H0'))).toEqual(ringsOf(paths(SQUARE)));
  });

  it.each([
    ['a line', 'M10 10H50'],
    ['a line there and back', 'M10 10L50 40L30 25Z'],
    ['a place', 'M10 10Z'],
    ['nothing', ''],
  ])('leave out an outline that encloses nothing: %s', (_, path) => {
    expect(ringsOf(paths(SQUARE, path))[1]).toEqual([]);
    expect(ringsOf(paths(`${SQUARE}${path}`))).toEqual(ringsOf(paths(SQUARE)));
  });

  // Lines left over in a drawing can lie far from it. The curves are as fine as without them.
  it.each([
    ['a place far away', [`${ROUND}M9000 9000`]],
    ['a line far away', [`${ROUND}M9000 9000h500`]],
    ['a line there and back, far away', [`${ROUND}M9000 9000l50 40l-20 -16z`]],
    ['a region of a line', [ROUND, 'M0 0H90000']],
    ['a region of a curve along a line', [ROUND, 'M0 0C3e4 3e4 6e4 6e4 9e4 9e4']],
  ])('have curves as fine as they are drawn large, beside %s', (_, given) => {
    expect(ringsOf(paths(...given))[0]).toEqual(ringsOf(paths(ROUND))[0]);
  });

  it('may be tiny and far from 0', () => {
    expect(ringsOf(paths('M1e5 1e5q-5e-9 5e-9 -1e-8 0z'))[0]).toHaveLength(1);
  });

  it.each(CURVED)('share a wall both draw, though from either end: %s', (_, left, right) => {
    const edges = mapEdges(read(paths(left, right), [800, 800]), false);

    expect(pathsOf(edges, 'shared')).toHaveLength(1);
    expect(pathsOf(edges, 'shared')[0]!.length).toBeGreaterThan(8);
    expect(pathsOf(edges, 'coast')).toHaveLength(1);
  });

  it('have more places on their curves the larger they are drawn, whatever the units of the plan', () => {
    const [small, large] = [ringsOf(paths(ROUND), [50, 50])[0]![0]!.length, ringsOf(paths(ROUND), [1000, 1000])[0]![0]!.length];

    expect(large).toBeGreaterThan(2 * small);
    expect(ringsOf(paths('M0 .05A.05 .05 0 0 1 .1 .05A.05 .05 0 0 1 0 .05Z'), [1000, 1000])[0]![0]).toHaveLength(large);
    expect(ringsOf(paths('M0 5e4A5e4 5e4 0 0 1 1e5 5e4A5e4 5e4 0 0 1 0 5e4Z'), [1000, 1000])[0]![0]).toHaveLength(large);
  });

  it.each([
    ['no regions', { type: 'Plan' }, 'map.regions is missing'],
    ['an empty list of regions', planOf(), 'map.regions must have at least 1 region, got 0'],
    ['a key no plan has', { ...ROOMS, name: 'Rooms' }, 'map has an unknown key, "name"'],
    ['a region without a path', planOf({ id: 'a' }), 'map.regions[0].path is missing'],
    ['a key no region has', planOf({ path: SQUARE, transform: 'scale(2)' }), 'map.regions[0] has an unknown key, "transform"'],
    ['a path that is a list', paths([[0, 0], [1, 1]]), 'map.regions[0].path must be a string of SVG path data, got [an array of 2, an array of 2]'],
    ['path data that is none', paths(SQUARE, 'M0 0 K5'), 'map.regions[1].path is not valid: Invalid shape: path.d: unexpected "K5"'],
    ['a place too far out', paths('M0 0H2e6V5Z'), 'map.regions[0].path is not valid: Invalid shape: path.d contains 2000000, outside ±1000000'],
    ['an id used twice', planOf({ id: 1, path: SQUARE }, { id: '1', path: ROUND }), 'map.regions[1] has the id "1", as map.regions[0] does: each region needs an id of its own'],
    ['lines alone', paths('M0 0L50 50', 'M0 50L50 0'), 'map has no region that encloses anything'],
    ['no width', paths('M0 0V50Z'), 'map has no region that encloses anything'],
    ['more than 5,000 regions', planOf(...new Array<unknown>(5_001)), 'map has 5001 regions, more than 5000'],
    ['more than 100,000 places', paths(long(100_001)), 'map has more than 100000 positions: simplify its outlines'],
    ['more than 100,000 places in two outlines', paths(`${long(60_000)}${long(60_000, 70_000)}`), 'map has more than 100000 positions: simplify its outlines'],
    ['a plan too small to be scaled up', paths('M0 0H1e-307V1e-307H0Z'), 'map has no region that encloses anything'],
    ['more work than reading may take in all its paths', paths(MUCH_TO_READ, MUCH_TO_READ), 'map.regions[1].path is not valid: Drawing too complex (more than 1000000 operations)'],
    ['curves that take the rest of that work', paths(SQUARE, `${CURVES}${'z '.repeat(465_000)}`), 'map.regions[1].path is not valid: Drawing too complex (more than 1000000 operations)'],
    ['more work than reading may take', paths(`${SQUARE}${'z '.repeat(500_000)}`), 'map.regions[0].path is not valid: Drawing too complex (more than 1000000 operations)'],
  ])('refuse %s', (_, plan, problem) => {
    expect(reading(plan)).toThrow(`Invalid chart: ${problem}`);
  });

  it('may have 100,000 places', () => {
    expect(ringsOf(paths(long(100_000)))[0]![0]).toHaveLength(100_000);
  });
});

describe('a drawn plan', () => {
  it('fills the drawing, in proportion, centred, and the way up it is written', () => {
    const layout = draw(ROOMS, { labels: 'none', style: { roughness: 0 } });
    const [left, top, right, bottom] = reach(shapes(layout));

    expect([left + right, top + bottom]).toEqual([expect.closeTo(300, 0), expect.closeTo(200, 0)]);
    expect((right - left) / (bottom - top)).toBeCloseTo(2, 1);
    // The margins of a drawing, and off its edge by a share of its height.
    expect(left).toBeGreaterThan(14);
    expect(right - left).toBeGreaterThan(260);
    expect(reach(shapes(draw(paths(SQUARE, 'M0 100H100V150H0Z'))).slice(1, 2))[1]).toBeGreaterThan(100);
  });

  it('has no lines of longitude and latitude, and no edge of a globe', () => {
    expect(lines(draw(ROOMS), '#c8c8c8', 0.5)).toEqual([]);
    expect(lines(draw(ROOMS), '#333', 1)).toEqual([]);
  });

  // On a globe those along its edge, at 180 and 90 degrees, are left out.
  it('has all its walls, wherever they lie', () => {
    const [walls] = lines(draw(paths('M0 0H180V90H0Z'), { style: { roughness: 0 } }), '#333', 0.75);

    expect(reach([walls!])).toEqual([15.4, 32.7, 284.6, 167.3]);
    // Two strokes for each of the four.
    expect(walls!.paths[0]!.d.match(/M/g)).toHaveLength(8);
  });

  it('writes names by default, and nothing where it is told so', () => {
    expect(written(draw(ROOMS)).map(({ text }) => text)).toEqual(['Hall', 'Shop']);
    expect(written(draw(ROOMS, { labels: 'none' }))).toEqual([]);
    expect(titles(draw(ROOMS))).toEqual(['Hall', 'Shop']);
  });

  it('leaves the hole in a room open', () => {
    expect(withHole(draw(paths('M0 0H100V100H0ZM30 30H60V60H30Z'), { borders: 'none' }))).toHaveLength(1);
  });

  it('shows values and groups as any map does', () => {
    const series = [{ type: 'choropleth', name: 'Visitors', data: [[1, 40], ['shop', null]] }];

    expect(titles(draw(ROOMS, { series }))).toEqual(['Hall: 40', 'Shop: no value']);
    expect(fills(draw(ROOMS, { legend: 'none', colorAxis: { type: 'linear', scale: 'threshold', breaks: [10], stops: ['#000000', '#ffffff'] }, series: [{ ...series[0], data: [[1, 40], ['shop', 5]] }] }))).toEqual(['#ffffff', '#000000']);
    expect(titles(draw(ROOMS, { series: [{ type: 'regions', name: 'Open', data: ['1'] }] }))).toEqual(['Hall: Open', 'Shop']);
  });

  it.each([
    ['projection', { type: 'equalEarth' }, 'which is flat as it is'],
    ['sphere', false, 'which is flat as it is'],
    ['graticule', false, 'which is flat as it is'],
    ['object', 'rooms', 'whose regions say their own id and name'],
    ['key', 'id', 'whose regions say their own id and name'],
    ['nameKey', 'name', 'whose regions say their own id and name'],
  ])('takes no %s', (key, value, why) => {
    expect(drawing(ROOMS, { [key]: value })).toThrow(`Invalid chart: ${key} must be left out: map is a plan, ${why}`);
  });

  it('shows two values, the square of the legend among them', () => {
    const series = [{ type: 'bivariate', name: 'Both', x: { title: 'Visits', breaks: [1, 2] }, y: { title: 'Sales', breaks: [1, 2] }, data: [[1, 0, 0], ['shop', 3, 3]] }];

    expect(titles(draw(ROOMS, { series }))).toEqual(['Hall: Visits 0, Sales 0', 'Shop: Visits 3, Sales 3']);
    expect(fills(draw(ROOMS, { series, legend: 'none' }))).toEqual(['#f5f0e1', '#41192d']);
    expect(legendShapes(draw(ROOMS, { series }))).toHaveLength(9);
  });

  it('says what to do where its regions have no ids for a series', () => {
    expect(drawing(paths(SQUARE), { series: [{ type: 'regions', name: 'Open', data: ['a'] }] }))
      .toThrow('Invalid chart: map has no region with an id for its series to name: give its regions an id');
  });

  it('is fitted whole', () => {
    expect(draw(ROOMS, { fit: 'map' })).toEqual(draw(ROOMS));
    expect(drawing(ROOMS, { fit: 'sphere' })).toThrow('Invalid chart: fit must be map or left out, as map is a plan, which fills the drawing, got "sphere"');
    expect(drawing(ROOMS, { fit: { west: 0, south: 0, east: 1, north: 1 } })).toThrow('Invalid chart: fit must be map or left out');
  });
});
