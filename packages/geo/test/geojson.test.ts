import { describe, expect, it } from 'vitest';
import { readGeoJson } from '../src/geojson.js';
import type { NameKeys } from '../src/map-file.js';
import type { LonLat } from '../src/shapes.js';
import { DEFAULT_NAMES, messageOf, refuse, unlimited } from './support/reading.js';

const read = (raw: unknown, names = DEFAULT_NAMES) => readGeoJson('map', raw, names, unlimited);
/** The areas of a map of one region. */
const areasOf = (raw: unknown) => read(raw)[0]!.areas;
/** What reading `raw` is refused with, whole, or `undefined`. */
const problemOf = (raw: unknown, names = DEFAULT_NAMES, limits = unlimited) =>
  messageOf(() => readGeoJson('map', raw, names, limits));
/** The counts the limit on positions is told while `raw` is read. */
function countsOf(raw: unknown): number[] {
  const counts: number[] = [];
  readGeoJson('map', raw, DEFAULT_NAMES, { ...unlimited, positions: (count) => counts.push(count) });
  return counts;
}

// A square, and the same as a file writes it, its first position repeated last.
const SQUARE: LonLat[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
const CLOSED = [...SQUARE, [0, 0]];
const TRIANGLE: LonLat[] = [[20, 0], [30, 0], [30, 10]];
const CLOSED_TRIANGLE = [...TRIANGLE, [20, 0]];
const HOLE: LonLat[] = [[2, 2], [2, 4], [4, 4]];
const CLOSED_HOLE = [...HOLE, [2, 2]];

const polygon = (...rings: unknown[]) => ({ type: 'Polygon', coordinates: rings });
const POLYGON = polygon(CLOSED);
const MULTI = { type: 'MultiPolygon', coordinates: [[CLOSED, CLOSED_HOLE], [CLOSED_TRIANGLE]] };
const collection = (...geometries: unknown[]) => ({ type: 'GeometryCollection', geometries });
const feature = (members: object = {}) => ({ type: 'Feature', properties: null, geometry: POLYGON, ...members });
const features = (...list: unknown[]) => ({ type: 'FeatureCollection', features: list });
/** The id and the name read from a feature with `members`. */
const labelsOf = (members: object, names?: NameKeys) => {
  const [region] = read(feature(members), names);
  return [region!.id, region!.name];
};
// Properties a feature inherits, which are not the file's.
const INHERITED = Object.create({ name: 'Inherited', iso: 'XX' }) as object;
const INHERITED_ID = Object.assign(Object.create({ id: 'XX' }) as object, feature());

/** A list that gives `lengths` in turn as its length, then the last of them again. */
const changing = (list: unknown[], ...lengths: unknown[]) =>
  new Proxy(list, { get: (target, key) => (key === 'length' && lengths.length > 1 ? lengths.shift() : key === 'length' ? lengths[0] : Reflect.get(target, key) as unknown) });
/** The same map with a list whose length is `lengths` in turn, for its features, a polygon's rings or a ring. */
const LISTS: [string, (...lengths: unknown[]) => unknown, number, string][] = [
  ['features', (...lengths) => ({ type: 'FeatureCollection', features: changing([feature(), feature()], ...lengths) }), 2, 'map.features'],
  ['rings', (...lengths) => ({ type: 'Polygon', coordinates: changing([CLOSED, CLOSED_HOLE], ...lengths) }), 2, 'map.coordinates'],
  ['positions', (...lengths) => polygon(changing(CLOSED, ...lengths)), 5, 'map.coordinates[0]'],
];

const LONGEST_WORD = 'k'.repeat(100);
const TOO_LONG = 'k'.repeat(101);

describe('the kinds of GeoJSON', () => {
  it('reads each feature of a collection as a region, with its place', () => {
    expect(read(features(feature({ id: 'A', properties: { name: 'Ash' } }), feature({ id: 'B', geometry: MULTI })))).toEqual([
      { id: 'A', name: 'Ash', areas: [[SQUARE]], path: 'map.features[0]' },
      { id: 'B', name: undefined, areas: [[SQUARE, HOLE], [TRIANGLE]], path: 'map.features[1]' },
    ]);
  });

  it('reads a feature alone', () => {
    expect(read(feature({ id: 'A', properties: { name: 'Ash' } }))).toEqual([{ id: 'A', name: 'Ash', areas: [[SQUARE]], path: 'map' }]);
  });

  it.each([
    ['a polygon', POLYGON, [[SQUARE]]],
    ['a polygon with a hole', polygon(CLOSED, CLOSED_HOLE), [[SQUARE, HOLE]]],
    ['several polygons', MULTI, [[SQUARE, HOLE], [TRIANGLE]]],
    ['a collection of both', collection(polygon(CLOSED_TRIANGLE), MULTI), [[TRIANGLE], [SQUARE, HOLE], [TRIANGLE]]],
  ])('reads %s, bare or in a feature, as one region', (_, geometry, areas) => {
    expect(read(geometry)).toEqual([{ id: undefined, name: undefined, areas, path: 'map' }]);
    expect(read(feature({ geometry }))).toEqual([{ id: undefined, name: undefined, areas, path: 'map' }]);
  });

  it('allows members it does not know', () => {
    expect(areasOf({ ...POLYGON, bbox: [0, 0, 10, 10], crs: null })).toEqual([[SQUARE]]);
    expect(read({ ...features({ ...feature(), title: 'Ash' }), generator: 'by hand' })).toHaveLength(1);
  });
});

describe('positions', () => {
  it('passes over a height and anything after it', () => {
    expect(areasOf(polygon([[0, 0, 5], [10, 0, null], [10, 10, 1, 2], [0, 10], [0, 0, 6]]))).toEqual([[SQUARE]]);
  });

  it('keeps the way a ring turns', () => {
    expect(areasOf(polygon([...CLOSED].reverse()))).toEqual([[[[0, 0], [0, 10], [10, 10], [10, 0]]]]);
  });

  it.each([
    ['at the start', [[0, 0], [0, 0], [10, 0], [10, 10], [0, 10], [0, 0]]],
    ['in the middle', [[0, 0], [10, 0], [10, 0], [10, 0], [10, 10], [0, 10], [0, 0]]],
    ['at the end', [[0, 0], [10, 0], [10, 10], [0, 10], [0, 0], [0, 0]]],
  ])('drops a position that repeats the one before it %s', (_, ring) => {
    expect(areasOf(polygon(ring))).toEqual([[SQUARE]]);
  });

  it('keeps a place a ring comes back to later', () => {
    expect(areasOf(polygon([[0, 0], [10, 0], [5, 5], [10, 10], [0, 10], [5, 5], [0, 0]])))
      .toEqual([[[[0, 0], [10, 0], [5, 5], [10, 10], [0, 10], [5, 5]]]]);
  });

  it('takes the whole globe, to its edges', () => {
    expect(areasOf(polygon([[-180, -90], [180, -90], [180, 90], [-180, 90], [-180, -90]])))
      .toEqual([[[[-180, -90], [180, -90], [180, 90], [-180, 90]]]]);
  });

  // 169 steps of 360/169 from -180 add up to the first of these, and 39 of 360/39 to the second.
  it.each([
    ['just past', 180.00000000000006, 90.00000000000003],
    ['just short of', 179.99999999999994, 89.99999999999997],
  ])('reads a position that rounding leaves %s 180° or 90° as there', (_, east, north) => {
    expect(areasOf(polygon([[0, 0], [east, 0], [east, north], [-east, -north], [0, 0]]))).toEqual([[[[0, 0], [180, 0], [180, 90], [-180, -90]]]]);
  });

  it('leaves a position that is short of 180° by more than rounding', () => {
    expect(areasOf(polygon([[0, 0], [179.99999, 0], [179.99999, 10], [0, 0]]))).toEqual([[[[0, 0], [179.99999, 0], [179.99999, 10]]]]);
  });

  it('counts the positions of each ring before reading them, without the one that closes it', () => {
    expect(countsOf(features(feature({ geometry: MULTI }), feature()))).toEqual([4, 3, 3, 4]);
    expect(problemOf(polygon([null, null, null, null]), DEFAULT_NAMES, refuse)).toBe('no room');
  });
});

// All of these enclose something, though the places of the second and the third add up to an area of 0 on paper.
describe('rings that look flat', () => {
  it.each([
    ['a sliver', [[0, 0], [10, 0], [10, 0.000001]]],
    ['a bow tie', [[0, 0], [10, 10], [10, 0], [0, 10]]],
    ['a ring round a pole', [[-180, 70], [-90, 70], [0, 70], [90, 70]]],
    ['a triangle with a spike', [[0, 0], [10, 0], [20, 0], [10, 0], [10, 10]]],
  ])('keeps %s', (_, ring) => {
    expect(areasOf(polygon([...ring, ring[0]]))).toEqual([[ring]]);
  });
});

describe('ids and names', () => {
  it.each([
    ['an id of text', { id: 'A' }, ['A', undefined]],
    ['an id that is a number', { id: 7 }, ['7', undefined]],
    ['an id of 0', { id: 0 }, ['0', undefined]],
    ['an id of null', { id: null }, [undefined, undefined]],
    ['an empty id', { id: '' }, [undefined, undefined]],
    ['a name of undefined', { properties: { name: undefined } }, [undefined, undefined]],
    ['no properties', { properties: undefined }, [undefined, undefined]],
    ['the property name', { properties: { NAME: 'ASH', name: 'Ash' } }, [undefined, 'Ash']],
    ['the property NAME without a name', { properties: { NAME: 'ASH' } }, [undefined, 'ASH']],
    ['the property NAME beside a null name', { properties: { name: null, NAME: 'ASH' } }, [undefined, 'ASH']],
    ['the property NAME beside an empty name', { properties: { name: '', NAME: 'ASH' } }, [undefined, 'ASH']],
    ['a name that is a number', { properties: { name: 12 } }, [undefined, '12']],
    ['a property id, which is not the id', { properties: { id: 'A' } }, [undefined, undefined]],
  ])('reads %s', (_, members, labels) => {
    expect(labelsOf(members)).toEqual(labels);
  });

  it('reads them from the properties it is given', () => {
    const properties = { iso: 'AA', title: 'Ash', name: 'Other' };
    expect(labelsOf({ id: 'B', properties }, { id: 'iso', name: 'title' })).toEqual(['AA', 'Ash']);
    expect(labelsOf({ id: 'B', properties }, { id: 'iso', name: undefined })).toEqual(['AA', 'Other']);
    expect(labelsOf({ id: 'B', properties }, { id: undefined, name: 'title' })).toEqual(['B', 'Ash']);
  });

  it('gives none where the property it is given is missing', () => {
    expect(labelsOf({ id: 'B', properties: { name: 'Ash' } }, { id: 'iso', name: 'title' })).toEqual([undefined, undefined]);
  });

  it('reads own properties only', () => {
    expect(labelsOf({ properties: INHERITED })).toEqual([undefined, undefined]);
    expect(labelsOf({ properties: INHERITED }, { id: 'iso', name: 'constructor' })).toEqual([undefined, undefined]);
    expect(read(INHERITED_ID)[0]!.id).toBeUndefined();
  });
});

describe('what it refuses', () => {
  it.each<[string, unknown, string]>([
    ['nothing', null, 'map must be an object, got null'],
    ['a list', [], 'map must be an object, got []'],
    ['no type', {}, 'map.type is missing'],
    ['another type', { type: 'Map' }, 'map.type must be one of FeatureCollection, Feature, Polygon, MultiPolygon, GeometryCollection, got "Map"'],
    ['no features', { type: 'FeatureCollection' }, 'map.features is missing'],
    ['features that are no list', { type: 'FeatureCollection', features: {} }, 'map.features must be an array, got an object'],
    ['an empty list of features', features(), 'map.features must have at least 1 feature, got 0'],
    ['a hole in the features', features(...new Array<unknown>(1)), 'map.features[0] must be an object, got undefined'],
    ['a bare geometry among the features', features(feature(), POLYGON), 'map.features[1].type must be Feature, got "Polygon"'],
  ])('refuses %s', (_, raw, message) => {
    expect(problemOf(raw)).toBe(`Invalid chart: ${message}`);
  });

  it.each<[string, unknown, string]>([
    ['no geometry', undefined, 'geometry is missing'],
    ['a null geometry', null, 'geometry is null: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a geometry of null type', { type: null }, 'geometry.type is null: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a Point', { type: 'Point', coordinates: [0, 0] }, 'geometry is a Point: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a MultiPoint', { type: 'MultiPoint', coordinates: [[0, 0]] }, 'geometry is a MultiPoint: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a LineString', { type: 'LineString', coordinates: SQUARE }, 'geometry is a LineString: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a MultiLineString', { type: 'MultiLineString', coordinates: [SQUARE] }, 'geometry is a MultiLineString: a map needs areas, each a Polygon or a MultiPolygon'],
    ['another type', { type: 'Circle' }, 'geometry.type must be one of Polygon, MultiPolygon, GeometryCollection, got "Circle"'],
    ['a polygon without coordinates', { type: 'Polygon' }, 'geometry.coordinates is missing'],
    ['a polygon of no rings', polygon(), 'geometry.coordinates must have at least 1 ring, got 0'],
    ['a multipolygon of no polygons', { type: 'MultiPolygon', coordinates: [] }, 'geometry.coordinates must have at least 1 polygon, got 0'],
    ['a multipolygon with an empty polygon', { type: 'MultiPolygon', coordinates: [[CLOSED], []] }, 'geometry.coordinates[1] must have at least 1 ring, got 0'],
    ['a collection without geometries', { type: 'GeometryCollection' }, 'geometry.geometries is missing'],
    ['an empty collection', collection(), 'geometry.geometries must have at least 1 geometry, got 0'],
    ['a line in a collection', collection(POLYGON, { type: 'LineString' }), 'geometry.geometries[1] is a LineString: a map needs areas, each a Polygon or a MultiPolygon'],
    ['a collection in a collection', collection(collection(POLYGON)), 'geometry.geometries[0].type must be one of Polygon, MultiPolygon, got "GeometryCollection"'],
  ])('refuses a feature with %s', (_, geometry, message) => {
    expect(problemOf(features(feature({ geometry })))).toBe(`Invalid chart: map.features[0].${message}`);
  });

  it.each<[string, unknown, string]>([
    ['that is no list', 'round', 'must be an array, got "round"'],
    ['of 3 positions', [[0, 0], [10, 0], [0, 0]], 'must have at least 4 positions, got 3'],
    ['open in longitude', [...SQUARE, [1, 0]], 'must end where it starts, at [0, 0], got [1, 0]'],
    ['open in latitude', [...SQUARE, [0, 1]], 'must end where it starts, at [0, 0], got [0, 1]'],
  ])('refuses a ring %s', (_, ring, message) => {
    expect(problemOf(polygon(CLOSED, ring))).toBe(`Invalid chart: map.coordinates[1] ${message}`);
  });

  describe.each([
    ['one place', [[1, 1], [1, 1], [1, 1], [1, 1]]],
    ['two places', [[0, 0], [10, 0], [10, 0], [0, 0]]],
    ['two places in turn', [[0, 0], [10, 0], [0, 0], [10, 0], [0, 0]]],
    ['three places on a line', [[0, 0], [10, 0], [20, 0], [0, 0]]],
    ['places on a line but for rounding', [[0, 0], [0.1, 0.3], [0.2, 0.6], [0.30000000000000004, 0.8999999999999999], [0, 0]]],
    ['a bent line and back', [[0, 0], [10, 0], [20, 10], [10, 0], [0, 0]]],
    ['a line all the way round and back', [[-180, 0], [0, 0], [180, 0], [-180, 0]]],
  ])('a ring of %s', (_, ring) => {
    it('is left out as a hole', () => {
      expect(read(polygon(CLOSED, ring))).toEqual(read(polygon(CLOSED)));
    });

    it('leaves its polygon out, holes included, as an outer ring', () => {
      expect(read({ type: 'MultiPolygon', coordinates: [[ring, CLOSED], [CLOSED]] })).toEqual(read({ type: 'MultiPolygon', coordinates: [[CLOSED]] }));
    });

    it('leaves a region without areas when it is all it has', () => {
      expect(read(feature({ id: 'speck', geometry: polygon(ring) }))).toMatchObject([{ id: 'speck', areas: [] }]);
    });
  });

  it.each<[string, unknown, string]>([
    ['that is no list', '1, 1', ' must be a [longitude, latitude] array, got "1, 1"'],
    ['of one number', [1], ' must be a [longitude, latitude] array, got [1]'],
    ['too far east', [180.5, 0], '[0] must be a longitude, a number from -180 to 180, got 180.5'],
    ['too far east by more than rounding', [180.001, 0], '[0] must be a longitude, a number from -180 to 180, got 180.001'],
    ['too far west', [-180.5, 0], '[0] must be a longitude, a number from -180 to 180, got -180.5'],
    ['too far north', [0, 90.5], '[1] must be a latitude, a number from -90 to 90, got 90.5'],
    ['too far south', [0, -90.5], '[1] must be a latitude, a number from -90 to 90, got -90.5'],
    ['that is not a number', [NaN, 0], '[0] must be a longitude, a number from -180 to 180, got NaN'],
    ['of text', [0, '1'], '[1] must be a latitude, a number from -90 to 90, got "1"'],
  ])('refuses a position %s', (_, position, message) => {
    expect(problemOf(polygon([[0, 0], [10, 0], position, [0, 0]]))).toBe(`Invalid chart: map.coordinates[0][2]${message}`);
  });

  it.each<[string, object, NameKeys, string]>([
    ['properties that are no object', { properties: 'Ash' }, DEFAULT_NAMES, 'properties must be an object, got "Ash"'],
    ['an id that is an object', { id: {} }, DEFAULT_NAMES, 'id must be a string or a number, got an object'],
    ['an id that is not a number', { id: NaN }, DEFAULT_NAMES, 'id must be a string or a number, got NaN'],
    ['a name of true', { properties: { name: true } }, DEFAULT_NAMES, 'properties.name must be a string or a number, got true'],
    ['a name of two lines', { properties: { name: 'a\nb' } }, DEFAULT_NAMES, 'properties.name is not valid: Text must be a single line'],
    ['an id of true in a property', { properties: { iso: true } }, { id: 'iso', name: undefined }, 'properties.iso must be a string or a number, got true'],
    ['a property whose name is no word', { properties: { 'a\nb': true } }, { id: undefined, name: 'a\nb' }, 'properties["a\\nb"] must be a string or a number, got true'],
    ['a property with the longest name written out', { properties: { [LONGEST_WORD]: true } }, { id: undefined, name: LONGEST_WORD }, `properties.${LONGEST_WORD} must be a string or a number, got true`],
    ['a property with a longer name', { properties: { [TOO_LONG]: true } }, { id: undefined, name: TOO_LONG }, 'properties[a string of 101 characters] must be a string or a number, got true'],
  ])('refuses %s', (_, members, names, message) => {
    expect(problemOf(features(feature(members)), names)).toBe(`Invalid chart: map.features[0].${message}`);
  });
});

// Only a list that code makes up can do this, never one from a file.
describe.each(LISTS)('the length of the %s', (_, raw, length, path) => {
  it('is read once', () => {
    expect(read(raw(length, 1_000_000))).toEqual(read(raw(length)));
  });

  it.each([[NaN], [4.5], ['5'], [undefined], [Infinity]])('is refused when it is %s', (untrue) => {
    expect(problemOf(raw(untrue))).toMatch(`Invalid chart: ${path} must have at least`);
  });
});
