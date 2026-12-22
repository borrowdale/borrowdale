import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { HALF_PI, PI, RADIANS } from '../src/math.js';
import type { LonLat } from '../src/shapes.js';
import { polygonContains, rotation, sided, sweepOf, type Place } from '../src/sphere.js';

type Turn = readonly [longitude: number, latitude: number, roll: number];

const radians = ([longitude, latitude]: LonLat): Place => [longitude * RADIANS, latitude * RADIANS];
/** A place turned, in degrees, to compare to 9 digits after the point. */
function turned([longitude, latitude, roll]: Turn, place: LonLat): LonLat {
  const [lambda, phi] = rotation(longitude * RADIANS, latitude * RADIANS, roll * RADIANS)(...radians(place));
  return [lambda / RADIANS, phi / RADIANS];
}
const close = (place: LonLat): unknown[] => place.map((value) => expect.closeTo(value, 9) as unknown);
/** Those of the places that the polygon holds. */
const held = (polygon: readonly (readonly LonLat[])[], places: readonly LonLat[]): LonLat[] =>
  places.filter((place) => polygonContains(polygon.map((ring) => ring.map(radians)), radians(place)));

const SQUARE: LonLat[] = [[-10, -10], [-10, 10], [10, 10], [10, -10]];
const ACROSS: LonLat[] = [[170, -10], [170, 10], [-170, 10], [-170, -10]];
// Round the north pole at 70° N, with the south of the globe to its right going east.
const EASTWARDS: LonLat[] = [[-180, 70], [-90, 70], [0, 70], [90, 70]];
const reversed = (ring: readonly LonLat[]): LonLat[] => [...ring].reverse();

// The places are those of d3-geo's geoRotation.
describe('rotation', () => {
  it.each([
    [[0, 0, 0], [120, -30], [120, -30]],
    [[90, 0, 0], [120, -30], [-150, -30]],
    [[-19, -47, 0], [19, 47], [0, 0]],
    [[-19, -47, 0], [120, -30], [119.36721406811556, -12.717627085574232]],
    [[100, 20, 45], [0, 0], [102.46193341000651, 40.871771335506935]],
    [[100, 20, 45], [-180, 10], [-83.14364093469854, -31.940899296859516]],
  ] as [Turn, LonLat, LonLat][])('turns by %j as d3 does, %j to %j', (by, place, expected) => {
    expect(turned(by, place)).toEqual(close(expected));
  });

  it('keeps a latitude to the bit when the globe only spins', () => {
    expect(rotation(1, 0, 0)(0.5, 0.123456789)).toEqual([1.5, 0.123456789]);
  });
});

// The areas are those of d3-geo's geoArea, which gives the rest of the globe, of 4π, where these are below 0.
describe('sweepOf', () => {
  it.each([
    ['a square', SQUARE, 0.12243718284297217, 0],
    ['a square wound the other way', reversed(SQUARE), -0.12243718284297217, 0],
    ['an eighth of the globe', [[0, 0], [0, 90], [90, 0]], PI / 2, 0],
    ['a ring across the antimeridian', ACROSS, 0.12243718284297217, 0],
    ['a ring east round the globe', EASTWARDS, 12.317721080809608, 1],
    ['a ring west round the globe', reversed(EASTWARDS), -12.317721080809608, -1],
  ] as [string, LonLat[], number, number][])('measures %s', (_, ring, area, turns) => {
    expect(sweepOf(ring.map(radians))).toEqual({ area: expect.closeTo(area, 12) as unknown, turns });
  });
});

// The answers are those of d3-geo's geoContains.
describe('polygonContains', () => {
  // The great circle between the square's upper corners runs up to 10.15° N.
  it.each([
    ['a square', SQUARE, [[0, 0], [0, 10.05]], [[0, 10.2], [11, 0], [0, -89], [170, 0]]],
    ['a square wound the other way', reversed(SQUARE), [[11, 0], [0, -89]], [[0, 0]]],
    ['a ring across the antimeridian', ACROSS, [[180, 0], [-175, 5]], [[0, 0], [160, 0]]],
    ['a ring east round the globe', EASTWARDS, [[0, 0], [0, -90]], [[0, 89]]],
    ['a ring west round the globe', reversed(EASTWARDS), [[0, 89]], [[0, 0], [0, -90]]],
  ] as [string, LonLat[], LonLat[], LonLat[]][])('tells what %s holds', (_, ring, inside, outside) => {
    expect(held([ring], inside)).toEqual(inside);
    expect(held([ring], outside)).toEqual([]);
  });

  it('leaves out what is in a hole', () => {
    expect(held([SQUARE, [[-5, -5], [5, -5], [5, 5], [-5, 5]]], [[0, 0], [0, 7]])).toEqual([[0, 7]]);
  });

  // An area with the pole for a corner lies north of it.
  it('takes the south pole for outside a ring with a corner there', () => {
    expect(held([[[-30, -90], [-30, -60], [30, -60]]], [[-10, -90]])).toEqual([]);
  });
});

describe('sided', () => {
  it('puts places on the antimeridian on the side the one before is on', () => {
    expect(sided([[3, 0], [-PI, 0.1], [-PI, 0.2], [3, 0.3]], false)).toEqual([[3, 0], [PI, 0.1], [PI, 0.2], [3, 0.3]]);
    expect(sided([[-3, 0], [PI - 1e-15, 0.1], [-3, 0.3]], false)).toEqual([[-3, 0], [-PI, 0.1], [-3, 0.3]]);
  });

  it('puts the first places on the side of the first that has one', () => {
    expect(sided([[-PI, 0], [PI, 0.1], [3, 0.2]], false)).toEqual([[PI, 0], [PI, 0.1], [3, 0.2]]);
  });

  it('keeps a line that is all along the antimeridian on one side', () => {
    expect(sided([[PI, 0], [-PI, 0.1], [PI, 0.2]], false)).toEqual([[PI, 0], [PI, 0.1], [PI, 0.2]]);
  });

  // The middle meridian runs on over a pole along the antimeridian, and is on neither side of it.
  it.each([
    ['the next place', [[0, 0], [PI, 1], [-PI, 0.9], [3, 0.8]], [[0, 0], [PI, 1], [PI, 0.9], [3, 0.8]]],
    ['the next place, mirrored', [[0, 0], [PI, 1], [-PI, 0.9], [-3, 0.8]], [[0, 0], [-PI, 1], [-PI, 0.9], [-3, 0.8]]],
    ['the first place, after the last', [[3, 0.8], [0, 0], [-PI, 1]], [[3, 0.8], [0, 0], [PI, 1]]],
    ['the first place, mirrored', [[-3, 0.8], [0, 0], [PI, 1]], [[-3, 0.8], [0, 0], [-PI, 1]]],
    ['the next place, past the middle again', [[0, 0], [PI, 1], [0, 0.5], [PI, 1], [3, 0.8]], [[0, 0], [PI, 1], [0, 0.5], [PI, 1], [3, 0.8]]],
  ] as [string, Place[], Place[]][])('puts a line that comes from the middle meridian on the side of %s', (_, places, expected) => {
    expect(sided(places, false)).toEqual(expected);
  });

  it('keeps a line along the middle meridian and over a pole on one side', () => {
    expect(sided([[0, 0], [PI, 1], [-PI, 0.9]], false)).toEqual([[0, 0], [-PI, 1], [-PI, 0.9]]);
  });

  // Turned to a pole, a place has the longitude rounding gives it. Without a tilt it is the file's own.
  it('gives a place at a pole the longitude of the one before, on a tilted globe only', () => {
    expect(sided([[1, 1.5], [-2, HALF_PI], [1.2, 1.5]], true)).toEqual([[1, 1.5], [1, HALF_PI], [1.2, 1.5]]);
    expect(sided([[1, 1.5], [-2, HALF_PI], [1.2, 1.5]], false)).toEqual([[1, 1.5], [-2, HALF_PI], [1.2, 1.5]]);
  });
});
