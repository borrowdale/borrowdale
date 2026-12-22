import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { Added } from '../src/added.js';
import type { LonLat } from '../src/shapes.js';
import { wound } from '../src/winding.js';

const turned = (area: LonLat[][]) => wound(area, new Added());
const reversed = (ring: readonly LonLat[]): LonLat[] => [...ring].reverse();
/** The ring of a box, clockwise, with the places halfway along its edges. */
function box(west: number, south: number, east: number, north: number): LonLat[] {
  const [middle, level] = [(west + east) / 2, (south + north) / 2];
  return [[west, south], [west, level], [west, north], [middle, north], [east, north], [east, level], [east, south], [middle, south]];
}

const SQUARE: LonLat[] = [[0, 0], [0, 10], [10, 10], [10, 0]];
const HOLE: LonLat[] = [[2, 2], [8, 2], [8, 8], [2, 8]];
// A C open to the east: the middle of its box, and of its corners, is outside it.
const CONCAVE: LonLat[] = [[0, 0], [0, 30], [40, 30], [40, 28], [2, 28], [2, 2], [40, 2], [40, 0]];
// A coast round the south pole, eastwards, which has the pole on its right.
const SOUTH: LonLat[] = [[-180, -70], [-90, -65], [0, -72], [90, -66]];
const NORTH: LonLat[] = [[90, 66], [0, 72], [-90, 65], [-180, 70]];

/** A ring round the globe along a parallel, eastwards: the south is on its right. */
const round = (latitude: number): LonLat[] => [[-180, latitude], [-90, latitude], [0, latitude], [90, latitude]];
/** A square `size` degrees wide at 47° N. */
const small = (west: number, size: number): LonLat[] => [[west, 47], [west, 47 + size], [west + size, 47 + size], [west + size, 47]];
const TOO_LARGE = 'has an area of more than half the globe, which cannot be told from the rest of it: draw the sea with sphere';

describe('wound', () => {
  it.each([
    ['a square', SQUARE],
    ['a concave ring', CONCAVE],
    ['a ring across the antimeridian', [[170, 0], [170, 10], [-170, 10], [-170, 0]]],
    ['a ring round the south pole', SOUTH],
    ['a ring round the north pole', NORTH],
    ['a coast led down the antimeridian to the pole', [...SOUTH, [180, -70], [180, -90], [-180, -90]]],
    ['a band all round the globe', [[-180, -20], [-180, 20], [180, 20], [180, -20]]],
  ] as [string, LonLat[]][])('turns %s so that its inside is on its right', (_, ring) => {
    expect(turned([ring])).toEqual([ring]);
    expect(turned([reversed(ring)])).toEqual([ring]);
  });

  it('turns a hole the other way', () => {
    expect(turned([SQUARE, HOLE])).toEqual([SQUARE, HOLE]);
    expect(turned([reversed(SQUARE), reversed(HOLE)])).toEqual([SQUARE, HOLE]);
  });

  // Each on its own would hold the smaller side of the globe, and the two together all of it but the band.
  it.each([
    ['over the equator', -23.5, 23.5],
    ['south of it', -45, -10],
    ['north of it', 10, 45],
    // Half the globe, and a little more by the great circles between places 2° apart, which bulge to the poles.
    ['of exactly half the globe', -30, 30],
  ])('takes two rings round the globe for the band between them, %s', (_, south, north) => {
    const [lower, upper] = [reversed(round(south)), round(north)];

    expect(turned([round(south), round(north)])).toEqual([lower, upper]);
    expect(turned([upper, lower])).toEqual([upper, lower]);
    expect(turned([reversed(round(north)), round(south)])).toEqual([upper, lower]);
  });

  it('keeps the other holes of a band', () => {
    expect(turned([round(20), round(0), reversed(HOLE)])).toEqual([round(20), reversed(round(0)), HOLE]);
  });

  it.each([
    ['a band of more than half the globe', [round(-31), round(31)], TOO_LARGE],
    ['a hole larger than the area around it', [SQUARE, [[60, 0], [60, 20], [80, 20], [80, 0]]], 'has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several'],
    ['a hole round the globe in an area that is not', [SQUARE, round(10)], 'has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several'],
    ['a hole smaller than a town larger than the area around it', [small(19, 0.05), small(19.1, 0.06)], 'has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several'],
    ['three areas in one, each of the others smaller than the first', [SQUARE, small(20, 9.9), small(40, 9.9)], 'has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several'],
    ['an uncut hole round the pole in an area that is cut', [[...round(60), [180, 60], [180, 90], [-180, 90]], round(75)], 'has a hole that runs round the globe in an area that does not: cut both at 180°, or neither'],
    ['a second hole round the globe', [round(20), round(0), round(-20)], 'has more than one hole that runs round the globe'],
  ] as [string, LonLat[][], string][])('refuses %s', (_, area, problem) => {
    expect(turned(area)).toBe(problem);
  });

  // Between 60° S and 60° N lie 0.866 of each meridian's share of the globe: more than half in all from 208°
  // of longitude on.
  it('refuses an area of more than half the globe', () => {
    expect(turned([box(-104, -60, 104, 60)])).toBe(TOO_LARGE);
    expect(turned([reversed(box(-104, -60, 104, 60))])).toBe(TOO_LARGE);
  });

  it('keeps an area of just under half the globe', () => {
    expect(turned([reversed(box(-103, -60, 103, 60))])).toEqual([box(-103, -60, 103, 60)]);
  });

  // Rounding makes the second a hair more.
  it.each([box(-90, -90, 90, 90), box(-145, -90, 35, 90)])('keeps exactly half the globe, on the side the ring has inside', (...ring) => {
    expect(turned([ring])).toEqual([ring]);
    expect(turned([reversed(ring)])).toEqual([ring]);
  });

  // The great circle between its lower places runs above its upper one: a place in the middle of it is
  // outside it on the globe.
  it('keeps a sliver thinner than the bulge of its edge', () => {
    expect(turned([[[0, 50], [1, 50.003], [2, 50]]])).toHaveLength(1);
  });
});
