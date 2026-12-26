import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { countries } from '@borrowdale/geo/countries-110m';
import { formatOf, readMap } from '../src/map-source.js';
import { regionCentre } from '../src/region-centre.js';
import { isWithin, type Rings } from '../src/rings.js';
import type { Area, LonLat, Region, Ring } from '../src/shapes.js';
import { near } from './support/layout.js';
import { box } from './support/squares.js';

const region = (...areas: Area[]): Region => ({ id: 'r', name: undefined, areas, path: 'map' });
const square = (...corners: Parameters<typeof box>): Ring => box(...corners).slice(0, 4) as unknown as LonLat[];
const WORLD = readMap('map', countries, formatOf('map', countries), { object: undefined, names: { id: undefined, name: undefined }, width: 100, height: 100 });
const centreOf = (id: string) => regionCentre(WORLD.find((one) => one.id === id)!, true)!;
/** The ids of the countries whose centre lies in none of their areas. */
const outside = () => WORLD.filter((one) => !one.areas.some((area) => isWithin(area as unknown as Rings, [...regionCentre(one, true)!] as [number, number]))).map(({ id }) => id);
// Three times the holes that a map takes places for, row by row across a square.
const SIEVE = region([square(0, 0, 250, 250), ...Array.from({ length: 60_000 }, (_, i) => square(i % 249 + 0.2, Math.floor(i / 249) + 0.2, i % 249 + 0.6, Math.floor(i / 249) + 0.6))]);
// A cap round the north pole and one round the south pole, each a ring at one latitude.
const CAP: Ring = [[0, 60], [120, 60], [-120, 60]];
const SOUTHERN: Ring = [[0, -60], [-120, -60], [120, -60]];
/** A ring round the globe at one latitude, which starts at a longitude and runs east, or west where `turned`. */
const roundAt = (latitude: number, start: number, turned = false): Ring => {
  const ring = [0, 120, 240].map((step): LonLat => [((start + step + 540) % 360) - 180, latitude]);
  return turned ? ring.reverse() : ring;
};
/** The latitude of a line that goes from 20 to 40 and back twice round the globe. */
const bentAt = (longitude: number) => 40 - Math.abs(((longitude + 360) % 180) - 90) * 2 / 9;
/** That line as a ring, `up` degrees further north. */
const bentRound = (up: number, start: number, turned = false): Ring => {
  const ring = [0, 90, 180, 270].map((step) => ((start + step + 540) % 360) - 180).map((longitude): LonLat => [longitude, bentAt(longitude) + up]);
  return turned ? ring.reverse() : ring;
};
const LAND_ACROSS_180: Ring = [[110, -18], [-170, -18], [-90, -18], [-90, 18], [-170, 18], [110, 18]];
const ISLAND: Ring = [[-30, -18], [50, -18], [50, 18], [-30, 18]];
const HOLE_AT_180: Ring = [[100, -18], [180, -18], [-100, -18], [-100, 18], [180, 18], [100, 18]];
const HOLE_AT_0: Ring = [[-80, -18], [0, -18], [80, -18], [80, 18], [0, 18], [-80, 18]];
const HOLE_AT_0_FROM_THE_EAST: Ring = [[80, -18], [80, 18], [0, 18], [-80, 18], [-80, -18], [0, -18]];
/** A sea round most of the globe, and land in the middle of it that begins on the one side of 180 or on the other. */
const WIDE_SEA: Ring = [[30, 0], [130, 0], [-130, 0], [-30, 0], [-30, 40], [-130, 40], [130, 40], [30, 40]];
const WIDE_SEA_FROM_THE_WEST: Ring = [...WIDE_SEA.slice(4), ...WIDE_SEA.slice(0, 4)];
const LAND_FROM_THE_EAST: Ring = [[120, 10], [-120, 10], [-120, 30], [120, 30]];
const LAND_FROM_THE_WEST: Ring = [[-120, 10], [-120, 30], [120, 30], [120, 10]];

describe('the place that stands for a region', () => {
  it.each<[what: string, region: Region, globe: boolean, centre: LonLat]>([
    ['a square on a plan', region([square(0, 0, 40, 20)]), false, [20, 10]],
    ['a box on the equator', region([square(10, -20, 30, 20)]), true, [20, 0]],
    // Half of its ground lies north of 30° N, as the sine of 30° is a half.
    ['a box from the equator to the pole', region([square(10, 0, 30, 90)]), true, [20, 30]],
    ['the largest of its areas', region([square(0, 0, 4, 4)], [square(20, 0, 40, 20)], [square(50, 0, 55, 5)]), false, [30, 10]],
    ['an area with a hole elsewhere', region([square(0, 0, 40, 40), square(2, 2, 6, 6)]), false, [20, 20]],
    ['a box across 180°', region([[[170, -10], [-160, -10], [-160, 10], [170, 10]]]), true, [-175, 0]],
    ['a cap round the north pole', region([CAP]), true, [0, 90]],
    ['a cap round the south pole', region([SOUTHERN]), true, [0, -90]],
  ])('is the centre of %s', (_, given, globe, centre) => {
    expect(regionCentre(given, globe)).toEqual(near(centre, 0));
  });

  // Of a band round the globe between two rings, the pole is in its hole. Half of its ground lies on either side of its centre.
  it.each<[what: string, region: Region, latitude: number]>([
    ['round the north pole', region([roundAt(60, 0), roundAt(75, 0, true)]), 66.3],
    ['round the north pole, from other longitudes', region([roundAt(60, 170), roundAt(75, 40, true)]), 66.3],
    ['round the north pole, both rings alike', region([roundAt(60, 0), roundAt(75, 0)]), 66.3],
    ['round the south pole', region([roundAt(-60, 0), roundAt(-75, 0, true)]), -66.3],
    ['on both sides of the equator', region([roundAt(-20, 0), roundAt(20, 90, true)]), 0],
    ['that is narrow', region([roundAt(60, 0), roundAt(61, 0, true)]), 60.5],
  ])('lies in a band %s', (_, given, latitude) => {
    expect(regionCentre(given, true)![1]).toBeCloseTo(latitude, 0);
  });

  // Such a band between two zigzags, five degrees apart, is left at once by a step to another longitude: the two rings have to
  // be joined on one, wherever each of them starts.
  it.each<[start: number, turned: boolean]>([[0, true], [90, true], [180, false], [270, true]])('lies in a band that bends, whose upper ring starts at %d', (start, turned) => {
    const [longitude, latitude] = regionCentre(region([bentRound(0, 0), bentRound(5, start, turned)]), true)!;

    expect(latitude - bentAt(longitude)).toBeGreaterThan(0);
    expect(latitude - bentAt(longitude)).toBeLessThan(5);
  });

  // Where it is cut open for that, the way from one ring to the other has to end on the ring, which has no corner there.
  it('lies as far north in a band wherever its lower ring starts', () => {
    const [, latitude] = regionCentre(region([roundAt(-20, 0), bentRound(0, 0)]), true)!;

    expect(regionCentre(region([roundAt(-20, 45), bentRound(0, 0)]), true)![1]).toBeCloseTo(latitude, 6);
  });

  // One lies in the middle of the band as it is laid flat, the other across the longitude where it is cut open for that.
  it.each<[from: string, hole: Ring]>([['west', HOLE_AT_0], ['east', HOLE_AT_0_FROM_THE_EAST]])('lies between two holes in a band, one of which begins in the %s', (_, hole) => {
    const [longitude, latitude] = regionCentre(region([roundAt(-20, 0), roundAt(20, 0, true), HOLE_AT_180, hole]), true)!;

    expect(Math.abs(longitude)).toBeCloseTo(90, -0.5);
    expect(Math.abs(latitude)).toBeLessThan(20);
  });

  // Laid flat from 170 west on westwards, the sea is cut open through the land, which begins on the other side of 180.
  it('lies between land across the longitude where a band is cut open and an island', () => {
    const [longitude, latitude] = regionCentre(region([roundAt(-20, -170, true), roundAt(20, -170), LAND_ACROSS_180, ISLAND]), true)!;

    expect(longitude).toBeCloseTo(-60, -0.5);
    expect(Math.abs(latitude)).toBeLessThan(20);
  });

  // The sea lies between 30 east and 30 west on the far side of the globe. Laid flat, it runs on to 330, or to -330.
  it.each<[at: number, from: string, sea: Ring, land: Ring]>([
    [30, 'east', WIDE_SEA, LAND_FROM_THE_EAST],
    [30, 'west', WIDE_SEA, LAND_FROM_THE_WEST],
    [-30, 'east', WIDE_SEA_FROM_THE_WEST, LAND_FROM_THE_EAST],
    [-30, 'west', WIDE_SEA_FROM_THE_WEST, LAND_FROM_THE_WEST],
  ])('lies beside the land in a sea wider than half the globe, which begins at %d, and the land in the %s', (_, __, sea, land) => {
    expect(regionCentre(region([sea, land]), true)![1]).toBeLessThan(10);
  });

  // A frame open to the right: its centre of mass lies in its gap, and the first of its arms is as wide as it gets.
  it('is a place inside a region bent round its centre', () => {
    const bent: Ring = [[0, 0], [40, 0], [40, 12], [10, 12], [10, 28], [40, 28], [40, 40], [0, 40]];

    expect(regionCentre(region([bent]), false)).toEqual([20, 10]);
  });

  it.each<[what: string, region: Region, globe: boolean, place: LonLat]>([
    ['on a plan', region([square(0, 0, 40, 40), square(15, 15, 25, 25)]), false, [20, 10]],
    // Its hole is written from the other side of 180°.
    ['across 180°', region([[[160, -20], [-160, -20], [-160, 20], [160, 20]], [[-175, -5], [-175, 5], [175, 5], [175, -5]]]), true, [180, -10]],
  ])('is a place beside a hole in its middle, %s', (_, given, globe, place) => {
    expect(regionCentre(given, globe)!.map(Math.abs)).toEqual(near(place.map(Math.abs), 0));
  });

  it('is nowhere for a region whose rings enclose nothing', () => {
    expect(regionCentre(region(), true)).toBeUndefined();
  });

  // A list of its rings for each of them would take some 30 GB of memory.
  it('is found in a region with 60,000 holes', () => {
    expect(regionCentre(SIEVE, false)).toEqual(near([125, 125], 0));
  });

  it('lies inside every country of the country map', () => {
    expect(outside()).toEqual([]);
  });

  // Their centres of mass lie in Bosnia and Herzegovina, and in Sweden.
  it.each<[id: string, west: number, south: number, east: number, north: number]>([
    ['HRV', 15.5, 45, 19, 46.5],
    ['NOR', 5, 58, 11.5, 63],
  ])('of %s is on its own ground', (id, west, south, east, north) => {
    const [longitude, latitude] = centreOf(id);

    expect([longitude > west, longitude < east, latitude > south, latitude < north]).toEqual([true, true, true, true]);
  });
});
