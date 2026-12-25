import { describe, expect, it } from 'vitest';
import { countries } from '@borrowdale/geo/countries-110m';
import { mapEdges, pathsOf } from '../src/borders.js';
import { readMap } from '../src/map-source.js';
import type { LonLat } from '../src/shapes.js';

const regions = readMap('map', countries, 'TopoJSON', { object: undefined, names: { id: undefined, name: undefined }, width: 300, height: 200 });
const ids = regions.map(({ id }) => id);
const malformed = ids.filter((id) => !/^[A-Z]{3}$/.test(id ?? ''));
const names = new Map(regions.map(({ id, name }) => [id, name]));
const areas = new Map(regions.map((region) => [region.id, region.areas]));
const mapped = mapEdges(regions, true);
const [coast, shared, hidden] = [pathsOf(mapped, 'coast'), pathsOf(mapped, 'shared'), pathsOf(mapped, 'hidden')];
const edges = (paths: readonly (readonly LonLat[])[]) => paths.reduce((sum, path) => sum + path.length - 1, 0);

/** Whether a place lies in the box round Crimea: its isthmus included, Taman across the strait not. */
const inCrimea = ([longitude, latitude]: LonLat) => longitude > 32 && longitude < 36.6 && latitude > 44 && latitude < 46.5;
/** How many of a country's positions lie round Crimea. */
const crimean = (id: string) => areas.get(id)!.flat(2).filter(inCrimea).length;
/** An object and every object inside it. */
const objectsIn = (value: unknown): object[] => (typeof value === 'object' && value !== null ? [value, ...Object.values(value).flatMap(objectsIn)] : []);
const cuts = hidden.filter((path) => path.every(([longitude]) => Math.abs(longitude) === 180));
const others = hidden.filter((path) => !cuts.includes(path));
const elsewhere = others.flat().filter((place) => !inCrimea(place));

describe('the country map', () => {
  // Every map drawn from it shares it, so a program that changes it would change the others' maps.
  it('is frozen at every level', () => {
    expect(objectsIn(countries).every(Object.isFrozen)).toBe(true);
  });

  it('gives each of its 177 regions an id of its own, three letters long', () => {
    expect(ids).toHaveLength(177);
    expect(new Set(ids).size).toBe(177);
    expect(malformed).toEqual([]);
  });

  // The source leaves the usual code of the first two out, and has no ISO code for the last three.
  it.each([
    ['FRA', 'France'],
    ['NOR', 'Norway'],
    ['KOS', 'Kosovo'],
    ['CYN', 'Northern Cyprus'],
    ['SOL', 'Somaliland'],
  ])('calls %s %s', (id, name) => {
    expect(names.get(id)).toBe(name);
  });

  // Its source has a second one, under a metre across, which steps of a hundredth of a degree leave no room for.
  it('gives North Korea one area', () => {
    expect(countries.objects['countries']).toMatchObject({
      geometries: expect.arrayContaining([expect.objectContaining({ id: 'PRK', arcs: [[expect.any(Array)]] })]) as unknown,
    });
    expect(areas.get('PRK')).toHaveLength(1);
  });

  it('gives Crimea to Ukraine', () => {
    expect(areas.get('UKR')).toHaveLength(2);
    expect(crimean('UKR')).toBeGreaterThan(17);
    expect(crimean('RUS')).toBe(0);
  });

  it('shares each border between neighbours, position for position', () => {
    expect(edges(shared)).toBeGreaterThan(2_500);
    expect(edges(coast)).toBeGreaterThan(4_800);
  });

  // Russia, Fiji and Antarctica are cut at the antimeridian. Ukraine is in two pieces that meet at the isthmus.
  it('hides the cuts of its source, and the edges between the two pieces of Ukraine', () => {
    expect(cuts.length).toBeGreaterThan(2);
    expect(others.length).toBeGreaterThan(0);
    expect(elsewhere).toEqual([]);
  });
});
