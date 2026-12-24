import { describe, expect, it } from 'vitest';
import type { NameKeys } from '../src/map-file.js';
import { formatOf, MAX_POSITIONS, MAX_REGIONS, readMap } from '../src/map-source.js';
import { DEFAULT_NAMES, messageOf } from './support/reading.js';

const BY_ISO: NameKeys = { id: 'iso', name: 'title' };
const read = (raw: unknown, names = DEFAULT_NAMES, object?: string) => readMap('map', raw, formatOf('map', raw), { object, names, width: 300, height: 200 });
/** The id and the name of each region. */
const labelsOf = (raw: unknown, names: NameKeys) => read(raw, names).map(({ id, name }) => [id, name]);
/** What reading `raw` is refused with, whole, or `undefined`. */
const problemOf = (raw: unknown, names = DEFAULT_NAMES, object?: string) => messageOf(() => read(raw, names, object));

const LOOP = [[0, 0], [10, 0], [10, 10], [0, 0]];
const POLYGON = { type: 'Polygon', coordinates: [LOOP] };
const feature = (members: object = {}, geometry: object = POLYGON) => ({ type: 'Feature', ...members, geometry });
const features = (...list: unknown[]) => ({ type: 'FeatureCollection', features: list });
const LAND = { type: 'Polygon', arcs: [[0]] };
const TOPOLOGY = { type: 'Topology', objects: { land: LAND }, arcs: [LOOP] };
const TWO_OBJECTS = { ...TOPOLOGY, objects: { land: LAND, lakes: { ...LAND, id: 'L' } } };

/** A closed ring of `count` different positions, zigzagging along the equator and back to its start. */
const ringOf = (count: number) => [...Array.from({ length: count }, (_, i) => [(i * 100) / count, i % 2]), [0, 0]];
const areaOf = (count: number) => ({ type: 'Polygon', coordinates: [ringOf(count)] });
/** A topology of `count` regions, all around the same arc of 1,000 positions. */
const sharing = (count: number) => ({
  type: 'Topology',
  objects: { land: { type: 'GeometryCollection', geometries: Array.from({ length: count }, () => LAND) } },
  arcs: [ringOf(1000)],
});
const regions = (count: number) => features(...Array.from({ length: count }, () => feature()));
// A ring with nothing in it, one position over the limit: reading any of it would name the position.
const EMPTY = { type: 'Polygon', coordinates: [new Array<unknown>(MAX_POSITIONS + 2)] };

describe('the format of a map', () => {
  it.each([
    ['a FeatureCollection', features(feature()), 'map.features[0]'],
    ['a Feature', feature(), 'map'],
    ['a Polygon', POLYGON, 'map'],
    ['a MultiPolygon', { type: 'MultiPolygon', coordinates: [[LOOP]] }, 'map'],
    ['a GeometryCollection', { type: 'GeometryCollection', geometries: [POLYGON] }, 'map'],
    ['a Topology', TOPOLOGY, 'map.objects.land'],
  ])('reads %s by its type', (_, raw, path) => {
    expect(read(raw)).toEqual([{ id: undefined, name: undefined, areas: [[[[0, 0], [10, 0], [10, 10]]]], path }]);
  });

  it('reads the object of a topology it is given the name of', () => {
    expect(read(TWO_OBJECTS, DEFAULT_NAMES, 'lakes')[0]).toMatchObject({ id: 'L', path: 'map.objects.lakes' });
  });

  it.each<[string, unknown, string]>([
    ['text', '{}', 'map must be an object, got "{}"'],
    ['no type', { features: [] }, 'map.type is missing'],
    ['another type', { type: 'Map' }, 'map.type must be one of FeatureCollection, Feature, Polygon, MultiPolygon, GeometryCollection, Topology, Plan, got "Map"'],
    ['a line', { type: 'LineString', coordinates: LOOP }, 'map is a LineString: a map needs areas, each a Polygon or a MultiPolygon'],
  ])('refuses %s', (_, raw, message) => {
    expect(problemOf(raw)).toBe(`Invalid chart: ${message}`);
  });

  it('refuses the name of an object where there are none', () => {
    expect(problemOf(POLYGON, DEFAULT_NAMES, 'land')).toBe('Invalid chart: object must be left out: map is GeoJSON, which has no objects to choose from');
  });
});

describe('the limits on a map', () => {
  it('allows 100,000 positions and 5,000 regions', () => {
    expect([MAX_POSITIONS, MAX_REGIONS]).toEqual([100_000, 5_000]);
  });

  it('counts the positions of every region together', () => {
    expect(read(areaOf(100_000))[0]!.areas[0]![0]).toHaveLength(100_000);
    expect(read(features(feature({}, areaOf(60_000)), feature({}, areaOf(40_000))))).toHaveLength(2);
    expect(problemOf(areaOf(100_001))).toBe('Invalid chart: map has more than 100000 positions: simplify its outlines');
    expect(problemOf(features(feature({}, areaOf(60_000)), feature({}, areaOf(40_001))))).toBe('Invalid chart: map has more than 100000 positions: simplify its outlines');
  });

  it('counts the positions of an arc for every region along it', () => {
    expect(read(sharing(100))).toHaveLength(100);
    expect(problemOf(sharing(101))).toBe('Invalid chart: map has more than 100000 positions: simplify its outlines');
  });

  it('refuses too many positions before reading them', () => {
    expect(problemOf(EMPTY)).toBe('Invalid chart: map has more than 100000 positions: simplify its outlines');
  });

  it('counts the regions', () => {
    expect(read(regions(5_000))).toHaveLength(5_000);
    expect(problemOf(regions(5_001))).toBe('Invalid chart: map has 5001 regions, more than 5000');
  });

  // Reading any of these would name it: there is nothing in the lists.
  it.each([
    ['GeoJSON', features(...new Array<unknown>(5_001))],
    ['TopoJSON', { ...TOPOLOGY, objects: { land: { type: 'GeometryCollection', geometries: new Array<unknown>(5_001) } } }],
  ])('refuses too many regions of %s before reading them', (_, raw) => {
    expect(problemOf(raw)).toBe('Invalid chart: map has 5001 regions, more than 5000');
  });
});

describe('the ids and names of a map', () => {
  it('reads them from the properties it is given', () => {
    expect(read(feature({ id: 'B', properties: { iso: 'AA', title: 'Ash', name: 'Other' } }), BY_ISO)[0]).toMatchObject({ id: 'AA', name: 'Ash' });
  });

  it('allows regions without an id or a name beside those with one', () => {
    const raw = features(feature({ properties: { iso: 'AA', title: 'Ash' } }), feature(), feature());
    expect(labelsOf(raw, BY_ISO)).toEqual([['AA', 'Ash'], [undefined, undefined], [undefined, undefined]]);
  });

  it('allows two regions of one name', () => {
    expect(read(features(feature({ id: 1, properties: { name: 'Ash' } }), feature({ id: 2, properties: { name: 'Ash' } })))).toHaveLength(2);
  });

  it.each<[string, unknown, NameKeys, string]>([
    ['two regions of one id', features(feature({ id: 'A' }), feature(), feature({ id: 'A' })), DEFAULT_NAMES, 'map.features[2] has the id "A", as map.features[0] does: each region needs an id of its own'],
    ['an id as a number and as text', features(feature({ id: 1 }), feature({ id: '1' })), DEFAULT_NAMES, 'map.features[1] has the id "1", as map.features[0] does: each region needs an id of its own'],
    ['a property for the ids that no region has', features(feature({ id: 'A' }), feature({ id: 'B' })), { id: 'iso', name: undefined }, 'map has no region whose property "iso" gives an id'],
    ['a property for the names that no region has', feature({ properties: { name: 'Ash' } }), { id: undefined, name: 'title' }, 'map has no region whose property "title" gives a name'],
  ])('refuses %s', (_, raw, names, message) => {
    expect(problemOf(raw, names)).toBe(`Invalid chart: ${message}`);
  });
});
