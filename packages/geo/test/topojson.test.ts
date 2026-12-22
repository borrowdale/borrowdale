import { describe, expect, it } from 'vitest';
import { readGeoJson } from '../src/geojson.js';
import type { Region } from '../src/shapes.js';
import { readTopoJson } from '../src/topojson.js';
import { DEFAULT_NAMES, messageOf, refuse, unlimited } from './support/reading.js';

const read = (raw: unknown, object?: string, names = DEFAULT_NAMES) => readTopoJson('map', raw, object, names, unlimited);
const pathsOf = (regions: readonly Region[]) => regions.map(({ path }) => path);
/** What regions are, wherever a file has them. */
const withoutPaths = (regions: readonly Region[]) => regions.map(({ id, name, areas }) => ({ id, name, areas }));
/** What reading `raw` is refused with, whole, or `undefined`. */
const problemOf = (raw: unknown, object?: string, limits = unlimited) =>
  messageOf(() => readTopoJson('map', raw, object, DEFAULT_NAMES, limits));
/** The counts the limit on positions is told while `raw` is read, added up. */
function countOf(raw: unknown): number {
  let total = 0;
  readTopoJson('map', raw, undefined, DEFAULT_NAMES, {
    ...unlimited,
    positions(count) {
      total += count;
    },
  });
  return total;
}

// Two squares side by side, Ash west of Birch, both starting where the side between them does.
const SQUARES = {
  type: 'FeatureCollection',
  features: [
    { type: 'Feature', id: 'A', properties: { name: 'Ash' }, geometry: { type: 'Polygon', coordinates: [[[10, 0], [10, 10], [0, 10], [0, 0], [10, 0]]] } },
    { type: 'Feature', id: 'B', properties: { name: 'Birch' }, geometry: { type: 'Polygon', coordinates: [[[10, 10], [10, 0], [20, 0], [20, 10], [10, 10]]] } },
  ],
};
const FROM_GEOJSON = withoutPaths(readGeoJson('map', SQUARES, DEFAULT_NAMES, unlimited));
// The same as arcs: the side between them, going north, then the rest of each square.
const TWO_SQUARES = {
  type: 'GeometryCollection',
  geometries: [
    { type: 'Polygon', id: 'A', properties: { name: 'Ash' }, arcs: [[0, 1]] },
    { type: 'MultiPolygon', id: 'B', properties: { name: 'Birch' }, arcs: [[[-1, 2]]] },
  ],
};
const ARCS = [[[10, 0], [10, 10]], [[10, 10], [0, 10], [0, 0], [10, 0]], [[10, 0], [20, 0], [20, 10], [10, 10]]];
const PLAIN = { type: 'Topology', objects: { squares: TWO_SQUARES }, arcs: ARCS };
// The arcs in steps of 5° by 2° from 10° W, 10° S, each position from the one before it.
const QUANTISED = {
  ...PLAIN,
  transform: { scale: [5, 2], translate: [-10, -10] },
  arcs: [[[4, 5], [0, 5]], [[4, 10], [-2, 0], [0, -5], [2, 0]], [[4, 5], [2, 0], [0, 5], [-2, 0]]],
};
// The same with a bend in the side between them.
const BENT = { ...PLAIN, arcs: [[[10, 0], [11, 5], [10, 10]], ARCS[1], ARCS[2]] };

const LAND = { type: 'Polygon', arcs: [[0]] };
const LOOP = [[0, 0], [10, 0], [10, 10], [0, 0]];
/** A topology of one arc, a closed one unless `members` says otherwise, around one region. */
const topology = (members: object = {}) => ({ type: 'Topology', objects: { land: LAND }, arcs: [LOOP], ...members });
/** A topology of one closed arc, whose object `land` is a polygon with the ring `ring`. */
const around = (ring: unknown, arcs: unknown = [LOOP]) => topology({ objects: { land: { type: 'Polygon', arcs: [ring] } }, arcs });
/** A topology whose arcs are the plain one's, in steps under `transform`. */
const stepped = (transform: unknown, arcs: unknown = [[[0, 0], [10, 0], [0, 10], [-10, -10]]]) => topology({ transform, arcs });
const UNIT = { scale: [1, 1], translate: [0, 0] };
/** `count` objects named o1, o2 and so on, each the same area. */
const objects = (count: number) => Object.fromEntries(Array.from({ length: count }, (_, i) => [`o${i + 1}`, LAND]));
const TEN = '"o1", "o2", "o3", "o4", "o5", "o6", "o7", "o8", "o9", "o10"';

/** Half the globe, to its corners, in `steps` steps each way from the corner at `from` 1 or -1 times 180° W, 90° S. */
const toCorner = (steps: number, from: 1 | -1) => stepped(
  { scale: [(from * 360) / steps, (from * 180) / steps], translate: [-180 * from, -90 * from] },
  [[[0, 0], [steps, 0], [0, steps], [-steps, -steps]]],
);

describe('the arcs of a topology', () => {
  it.each([
    ['plain arcs', PLAIN],
    ['quantised arcs', QUANTISED],
  ])('reads %s as the regions of the same map in GeoJSON', (_, raw) => {
    expect(withoutPaths(read(raw))).toEqual(FROM_GEOJSON);
  });

  it('decodes an arc once, for both regions along it', () => {
    const [ash, birch] = read(BENT);
    expect(ash!.areas[0]![0]![1]).toEqual([11, 5]);
    expect(birch!.areas[0]![0]![1]).toBe(ash!.areas[0]![0]![1]);
  });

  it('passes over a height', () => {
    expect(read(topology({ arcs: [[[0, 0, 1], [10, 0, 1], [10, 10, 1], [0, 0, 1]]] }))[0]!.areas).toEqual([[[[0, 0], [10, 0], [10, 10]]]]);
    expect(read(stepped(UNIT, [[[0, 0, 1], [10, 0, 1], [0, 10, 1], [-10, -10, 1]]]))[0]!.areas).toEqual([[[[0, 0], [10, 0], [10, 10]]]]);
  });

  it('drops a position that a step of nothing repeats', () => {
    expect(read(stepped(UNIT, [[[0, 0], [10, 0], [0, 0], [0, 10], [-10, -10]]]))[0]!.areas).toEqual([[[[0, 0], [10, 0], [10, 10]]]]);
  });

  // 169 steps of 360/169 from -180 add up to 180.00000000000006, and 39 of 360/39 to 179.99999999999994.
  it.each([
    ['just past 180° E and 90° N', toCorner(169, 1), [[-180, -90], [180, -90], [180, 90]]],
    ['just short of 180° E and 90° N', toCorner(39, 1), [[-180, -90], [180, -90], [180, 90]]],
    ['just past 180° W and 90° S', toCorner(169, -1), [[180, 90], [-180, 90], [-180, -90]]],
    ['just short of 180° W and 90° S', toCorner(39, -1), [[180, 90], [-180, 90], [-180, -90]]],
  ])('ends a grid that rounding leaves %s exactly there', (_, raw, ring) => {
    expect(read(raw)[0]!.areas).toEqual([[ring]]);
  });

  it.each([
    ['past', 180.00000000000006, 90.00000000000003],
    ['short of', 179.99999999999994, 89.99999999999997],
  ])('reads a plain arc that rounding leaves just %s 180° E and 90° N as there', (_, east, north) => {
    expect(read(topology({ arcs: [[[0, 0], [east, 0], [east, north], [0, 0]]] }))[0]!.areas).toEqual([[[[0, 0], [180, 0], [180, 90]]]]);
  });

  it('leaves a position that is short of 180° by more than rounding', () => {
    expect(read(stepped({ scale: [17.999999, 1], translate: [0, 0] }))[0]!.areas).toEqual([[[[0, 0], [179.99999, 0], [179.99999, 10]]]]);
  });

  it('counts the positions of an arc each time a ring uses it, as GeoJSON would write them', () => {
    expect(countOf(PLAIN)).toBe(8);
    expect(countOf(QUANTISED)).toBe(8);
  });

  it('counts them before reading them, and only those of the arcs in use', () => {
    expect(problemOf(topology({ arcs: [[null, null]] }), undefined, refuse)).toBe('no room');
    expect(read(topology({ arcs: [LOOP, 'not used'] }))).toHaveLength(1);
  });
});

describe('the objects of a topology', () => {
  it('reads the only object without its name', () => {
    expect(read(topology())).toEqual([{ id: undefined, name: undefined, areas: [[[[0, 0], [10, 0], [10, 10]]]], path: 'map.objects.land' }]);
  });

  it('reads the object it is given the name of', () => {
    const raw = { ...PLAIN, objects: { squares: TWO_SQUARES, ash: TWO_SQUARES.geometries[0] } };
    expect(pathsOf(read(raw, 'ash'))).toEqual(['map.objects.ash']);
    expect(pathsOf(read(raw, 'squares'))).toEqual(['map.objects.squares.geometries[0]', 'map.objects.squares.geometries[1]']);
  });

  it('quotes a name that is no plain word in the place of a region', () => {
    expect(read(topology({ objects: { 'my land': LAND } }))[0]!.path).toBe('map.objects["my land"]');
  });

  it('reads a collection within the object as one region', () => {
    const nested = { type: 'GeometryCollection', geometries: [{ type: 'GeometryCollection', id: 'AB', geometries: TWO_SQUARES.geometries }] };
    expect(withoutPaths(read({ ...PLAIN, objects: { land: nested } }))).toEqual([
      { id: 'AB', name: undefined, areas: [...FROM_GEOJSON[0]!.areas, ...FROM_GEOJSON[1]!.areas] },
    ]);
  });

  it('takes ids and names from the properties it is given', () => {
    const land = { ...LAND, id: 1, properties: { iso: 'AA', title: 'Ash' } };
    expect(read(topology({ objects: { land } }), 'land', { id: 'iso', name: 'title' })[0]).toMatchObject({ id: 'AA', name: 'Ash' });
  });

  it.each<[string, unknown, string | undefined, string]>([
    ['no objects', topology({ objects: undefined }), undefined, 'map.objects is missing'],
    ['objects that are a list', topology({ objects: [LAND] }), undefined, 'map.objects must be an object, got [an object]'],
    ['an empty set of objects', topology({ objects: {} }), 'land', 'map.objects must have at least 1 object, got 0'],
    ['two objects and no name', topology({ objects: objects(2) }), undefined, 'map.objects has 2 objects: object must name one of "o1", "o2"'],
    ['a name no object has', topology({ objects: objects(2) }), 'o3', 'map.objects has no "o3": object must name one of "o1", "o2"'],
    ['a name the only object does not have', topology(), 'sea', 'map.objects has no "sea": object must name one of "land"'],
    ['a name the objects inherit', topology(), 'constructor', 'map.objects has no "constructor": object must name one of "land"'],
    ['ten objects, listed whole', topology({ objects: objects(10) }), undefined, `map.objects has 10 objects: object must name one of ${TEN}`],
    ['eleven objects, listed in part', topology({ objects: objects(11) }), undefined, `map.objects has 11 objects: object must name one of ${TEN} and 1 more`],
    ['an object of points', topology({ objects: { towns: { type: 'MultiPoint' } } }), undefined, 'map.objects.towns is a MultiPoint: a map needs areas, each a Polygon or a MultiPolygon'],
    ['an empty collection', topology({ objects: { land: { type: 'GeometryCollection', geometries: [] } } }), undefined, 'map.objects.land.geometries must have at least 1 geometry, got 0'],
    ['a region without a geometry', topology({ objects: { land: { type: 'GeometryCollection', geometries: [{ type: null }] } } }), undefined, 'map.objects.land.geometries[0].type is null: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a polygon without arcs', topology({ objects: { land: { type: 'Polygon' } } }), undefined, 'map.objects.land.arcs is missing'],
  ])('refuses %s', (_, raw, object, message) => {
    expect(problemOf(raw, object)).toBe(`Invalid chart: ${message}`);
  });
});

describe('the rings of a topology', () => {
  it('takes the first and the last arc, forwards and backwards', () => {
    expect(problemOf(around([0]))).toBeUndefined();
    expect(problemOf(around([-1]))).toBeUndefined();
    expect(problemOf(around([2], [LOOP, LOOP, LOOP]))).toBeUndefined();
    expect(problemOf(around([-3], [LOOP, LOOP, LOOP]))).toBeUndefined();
  });

  it.each<[string, unknown, string]>([
    ['past the last arc', 1, '1'],
    ['before the first arc backwards', -2, '-2'],
    ['between two arcs', 0.5, '0.5'],
    ['of text', '0', '"0"'],
  ])('refuses an index %s', (_, index, shown) => {
    expect(problemOf(around([index]))).toBe(`Invalid chart: map.objects.land.arcs[0][0] must be the index of an arc, an integer from -1 to 0, got ${shown}`);
  });

  it.each<[string, unknown, string]>([
    ['of no arcs', around([]), ' must have at least 1 arc, got 0'],
    ['whose only arc is open', around([0], [[[0, 0], [10, 0], [10, 10]]]), '[0] ends at [10, 10], but the next arc around the ring starts at [0, 0]: a ring must close'],
    ['whose arcs do not meet', around([0, 1], [[[0, 0], [10, 0]], [[10, 5], [0, 0]]]), '[0] ends at [10, 0], but the next arc around the ring starts at [10, 5]: a ring must close'],
    ['whose last arc does not come back', around([0, 1], [[[0, 0], [10, 0]], [[10, 0], [0, 5]]]), '[1] ends at [0, 5], but the next arc around the ring starts at [0, 0]: a ring must close'],
  ])('refuses a ring %s', (_, raw, message) => {
    expect(problemOf(raw)).toBe(`Invalid chart: map.objects.land.arcs[0]${message}`);
  });

  it('leaves out a ring that runs out along an arc and back', () => {
    expect(read(around([0, -1], [[[0, 0], [10, 0]]]))).toMatchObject([{ areas: [] }]);
  });

  it.each<[string, unknown, string]>([
    ['no arcs', undefined, ' is missing'],
    ['arcs that are no list', {}, ' must be an array, got an object'],
    ['an empty list of arcs', [], ' must have at least 1 arc, got 0'],
    ['an arc that is no list', ['north'], '[0] must be an array, got "north"'],
    ['an arc of one position', [[[0, 0]]], '[0] must have at least 2 positions, got 1'],
    ['a position of one number', [[[0, 0], [1]]], '[0][1] must be a [longitude, latitude] array, got [1]'],
    ['a list of arcs whose length is no whole number', new Proxy([LOOP], { get: (list, key) => (key === 'length' ? 1.5 : Reflect.get(list, key) as unknown) }), ' must have at least 1 arc, got 1.5'],
    ['a longitude past 180', [[[0, 0], [181, 0]]], '[0][1][0] must be a longitude, a number from -180 to 180, got 181'],
    ['a latitude past 90', [[[0, 0], [0, 91]]], '[0][1][1] must be a latitude, a number from -90 to 90, got 91'],
  ])('refuses %s', (_, arcs, message) => {
    expect(problemOf(topology({ arcs }))).toBe(`Invalid chart: map.arcs${message}`);
  });
});

describe('the transform of a topology', () => {
  it.each<[string, unknown, string]>([
    ['that is no object', 2, ' must be an object, got 2'],
    ['without a scale', { translate: [0, 0] }, '.scale is missing'],
    ['without a translate', { scale: [1, 1] }, '.translate is missing'],
    ['with a scale of one number', { ...UNIT, scale: [1] }, '.scale must be a [longitude, latitude] array, got [1]'],
    ['with an infinite scale', { ...UNIT, scale: [Infinity, 1] }, '.scale[0] must be a number from -1e15 to 1e15, got Infinity'],
    ['with a scale that is not a number', { ...UNIT, scale: [1, NaN] }, '.scale[1] must be a number from -1e15 to 1e15, got NaN'],
    ['with an infinite translate', { ...UNIT, translate: [-Infinity, 0] }, '.translate[0] must be a number from -1e15 to 1e15, got -Infinity'],
    ['with a translate of text', { ...UNIT, translate: [0, '0'] }, '.translate[1] must be a number from -1e15 to 1e15, got "0"'],
  ])('refuses one %s', (_, transform, message) => {
    expect(problemOf(stepped(transform))).toBe(`Invalid chart: map.transform${message}`);
  });

  it.each<[string, unknown, string]>([
    ['a step east that is not a number', [[[0, 0], [null, 0]]], '[0][1][0] must be a number from -1e15 to 1e15, got null'],
    ['a step north that is not a number', [[[0, 0], [0, '1']]], '[0][1][1] must be a number from -1e15 to 1e15, got "1"'],
    ['steps that lead past 180', [[[100, 0], [81, 0]]], '[0][1][0] must be a longitude, a number from -180 to 180, got 181 once decoded'],
    ['steps that lead past 90', [[[0, -50], [0, -41]]], '[0][1][1] must be a latitude, a number from -90 to 90, got -91 once decoded'],
    ['a step past 180 by more than rounding', [[[180.00001, 0], [0, 1]]], '[0][0][0] must be a longitude, a number from -180 to 180, got 180.00001 once decoded'],
  ])('refuses %s', (_, arcs, message) => {
    expect(problemOf(stepped(UNIT, arcs))).toBe(`Invalid chart: map.arcs${message}`);
  });
});
