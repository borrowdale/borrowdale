import { describe, expect, it } from 'vitest';
import { bordersOf } from '../src/borders.js';
import type { Area, LonLat, Region, Ring } from '../src/shapes.js';

/** A region of the areas `areas`, each given as its rings. */
const region = (...areas: Area[]): Region => ({ id: undefined, name: undefined, areas, path: 'map' });
/** The regions as `bordersOf` takes them, one for each ring. */
const alone = (...rings: Ring[]) => rings.map((ring) => region([ring]));
const NONE = { coast: [], shared: [], hidden: [] };

// Three squares in a row, 10° wide, and the row of two above the first two.
const WEST: Ring = [[0, 0], [10, 0], [10, 10], [0, 10]];
const MIDDLE: Ring = [[10, 0], [20, 0], [20, 10], [10, 10]];
const EAST: Ring = [[20, 0], [30, 0], [30, 10], [20, 10]];
const ABOVE: Ring = [[0, 10], [10, 10], [20, 10], [20, 20], [0, 20]];
// A square with a square hole, and what fills the hole, turning the other way.
const OUTER: Ring = [[0, 0], [30, 0], [30, 30], [0, 30]];
const HOLE: Ring = [[10, 10], [10, 20], [20, 20], [20, 10]];
const INSIDE: Ring = [[10, 10], [20, 10], [20, 20], [10, 20]];
// Two triangles that touch at one corner.
const LEFT_WING: Ring = [[0, 0], [10, 5], [0, 10]];
const RIGHT_WING: Ring = [[10, 5], [20, 0], [20, 10]];
// A square whose side runs out along a line to 10° E, 10° N and back.
const SPIKED: Ring = [[0, 0], [5, 0], [5, 5], [10, 10], [5, 5], [0, 5]];

// Squares whose first edge lies along the antimeridian, from each side of it, or along a pole.
const AT_EAST_END: Ring = [[180, 0], [180, 10], [170, 10], [170, 0]];
// What lies east of it, its longitude there written as 180.
const EAST_OF_IT: Ring = [[180, 10], [180, 0], [-170, 0], [-170, 10]];
const AT_WEST_END: Ring = [[-180, 0], [-180, 10], [-170, 10], [-170, 0]];
const AT_NORTH_POLE: Ring = [[0, 90], [10, 90], [10, 80], [0, 80]];
const AT_SOUTH_POLE: Ring = [[0, -90], [10, -90], [10, -80], [0, -80]];

const closed = (ring: Ring): LonLat[] => [...ring, ring[0]!];
/** A ring of `count` positions around the middle of the map. */
const roundRing = (count: number): Ring => Array.from({ length: count }, (_, i): LonLat => (i < count / 2 ? [i / count, 0] : [(count - i) / count, 1]));

describe('coasts and shared borders', () => {
  it('joins the edges of a region alone into one closed path, from where its ring starts', () => {
    expect(bordersOf(alone(WEST))).toEqual({ ...NONE, coast: [closed(WEST)] });
  });

  it('gives an edge two regions share once, as the first runs along it', () => {
    expect(bordersOf(alone(WEST, MIDDLE))).toEqual({
      ...NONE,
      coast: [[[0, 0], [10, 0], [20, 0], [20, 10], [10, 10], [0, 10], [0, 0]]],
      shared: [[[10, 0], [10, 10]]],
    });
  });

  it('matches an edge that both regions run along the same way', () => {
    expect(bordersOf(alone(WEST, [...MIDDLE].reverse())).shared).toEqual([[[10, 0], [10, 10]]]);
  });

  it('gives an edge that three regions use once, as shared', () => {
    expect(bordersOf(alone(WEST, WEST, WEST))).toEqual({ ...NONE, shared: [closed(WEST)] });
  });

  it('gives an edge that one region has twice and another once as shared', () => {
    expect(bordersOf([region([WEST], [WEST]), region([WEST])])).toEqual({ ...NONE, shared: [closed(WEST)] });
  });

  it('matches places exactly', () => {
    expect(bordersOf(alone(WEST, [[10.000001, 0], [20, 0], [20, 10], [10.000001, 10]])).shared).toEqual([]);
  });

  it('takes 0 and -0 as one place', () => {
    expect(bordersOf(alone(WEST, [[-0, -0], [-0, 10], [-10, 10], [-10, 0]])).shared).toEqual([[[0, 10], [0, 0]]]);
  });

  it('gives the border around a region that fills a hole in another once', () => {
    expect(bordersOf([region([OUTER, HOLE]), region([INSIDE])])).toEqual({ ...NONE, coast: [closed(OUTER)], shared: [closed(HOLE)] });
  });

  it('gives an empty hole as coast', () => {
    expect(bordersOf([region([OUTER, HOLE])])).toEqual({ ...NONE, coast: [closed(OUTER), closed(HOLE)] });
  });

  it('gives nothing for no regions', () => {
    expect(bordersOf([])).toEqual(NONE);
  });
});

describe('joining edges into paths', () => {
  it('splits a border where three meet, and runs the coast on past its ends', () => {
    expect(bordersOf(alone(WEST, MIDDLE, ABOVE))).toEqual({
      ...NONE,
      coast: [[[0, 0], [10, 0], [20, 0], [20, 10], [20, 20], [0, 20], [0, 10], [0, 0]]],
      shared: [[[10, 0], [10, 10]], [[10, 10], [0, 10]], [[20, 10], [10, 10]]],
    });
  });

  it('splits a coast where two regions touch at a corner', () => {
    expect(bordersOf(alone(LEFT_WING, RIGHT_WING)).coast).toEqual([
      [[10, 5], [0, 0], [0, 10], [10, 5]].reverse(),
      [[10, 5], [20, 0], [20, 10], [10, 5]],
    ]);
  });

  it('joins both ways from an edge in the middle of a border', () => {
    const north: Ring = [[5, 5], [10, 5], [15, 0], [15, 20], [0, 20], [0, 0]];
    const south: Ring = [[0, 0], [5, 5], [10, 5], [15, 0]];
    expect(bordersOf(alone(north, south)).shared).toEqual([[[0, 0], [5, 5], [10, 5], [15, 0]]]);
  });

  it('gives the paths in the order the regions come in', () => {
    expect(bordersOf(alone(WEST, MIDDLE, EAST)).shared).toEqual([[[10, 0], [10, 10]], [[20, 0], [20, 10]]]);
    expect(bordersOf(alone(EAST, MIDDLE, WEST)).shared).toEqual([[[20, 10], [20, 0]], [[10, 10], [10, 0]]]);
  });

  it('joins 100,000 edges into one path', () => {
    const { coast } = bordersOf(alone(roundRing(100_000)));
    expect(coast).toHaveLength(1);
    expect(coast[0]).toHaveLength(100_001);
  });
});

describe('edges that are no border', () => {
  it('hides the edge between two pieces of one region', () => {
    expect(bordersOf([region([WEST], [MIDDLE])])).toEqual({
      ...NONE,
      coast: [[[0, 0], [10, 0], [20, 0], [20, 10], [10, 10], [0, 10], [0, 0]]],
      hidden: [[[10, 0], [10, 10]]],
    });
  });

  it('joins hidden edges into paths, as it does the others', () => {
    const cut: Ring = [[0, 0], [10, 0], [12, 5], [10, 10], [0, 10]];
    const rest: Ring = [[10, 0], [20, 0], [20, 10], [10, 10], [12, 5]];
    expect(bordersOf([region([cut], [rest])]).hidden).toEqual([[[10, 0], [12, 5], [10, 10]]]);
  });

  it('hides a line that a ring runs along and back', () => {
    expect(bordersOf(alone(SPIKED))).toEqual({
      ...NONE,
      coast: [[[0, 0], [5, 0], [5, 5], [0, 5], [0, 0]]],
      hidden: [[[5, 5], [10, 10]]],
    });
  });

  it('gives the edge two regions meet along at the antimeridian once, and hides its other side', () => {
    expect(bordersOf(alone(AT_EAST_END, AT_WEST_END))).toMatchObject({ shared: [[[180, 0], [180, 10]]], hidden: [[[-180, 0], [-180, 10]]] });
    expect(bordersOf(alone(AT_WEST_END, AT_EAST_END))).toMatchObject({ shared: [[[-180, 0], [-180, 10]]], hidden: [[[180, 0], [180, 10]]] });
  });

  // A file may write that line as 180 or as -180 on either side of it.
  it('gives the edge two regions meet along at the antimeridian when both write it alike', () => {
    expect(bordersOf(alone(AT_EAST_END, EAST_OF_IT))).toMatchObject({ shared: [[[180, 0], [180, 10]]], hidden: [] });
    expect(bordersOf(alone(EAST_OF_IT, AT_EAST_END))).toMatchObject({ shared: [[[180, 10], [180, 0]]], hidden: [] });
  });

  it('hides both sides of the cut through one region', () => {
    expect(bordersOf([region([AT_EAST_END], [AT_WEST_END])])).toMatchObject({ shared: [], hidden: [[[180, 0], [180, 10]], [[-180, 0], [-180, 10]]] });
    expect(bordersOf([region([AT_EAST_END], [EAST_OF_IT])])).toMatchObject({ shared: [], hidden: [[[180, 0], [180, 10]]] });
  });

  it.each([
    ['180° E', AT_EAST_END],
    ['180° W', AT_WEST_END],
  ])('hides a cut along %s, for one region or two on that side', (_, ring) => {
    const [a, b, c, d] = ring as [LonLat, LonLat, LonLat, LonLat];
    expect(bordersOf(alone(ring))).toEqual({ ...NONE, coast: [[b, c, d, a]], hidden: [[a, b]] });
    expect(bordersOf(alone(ring, ring))).toEqual({ ...NONE, shared: [[b, c, d, a]], hidden: [[a, b]] });
  });

  it.each([
    ['north', AT_NORTH_POLE],
    ['south', AT_SOUTH_POLE],
  ])('leaves out an edge along the %s pole, for one region, two, or two pieces of one', (_, ring) => {
    const [a, b, c, d] = ring as [LonLat, LonLat, LonLat, LonLat];
    expect(bordersOf(alone(ring))).toEqual({ ...NONE, coast: [[b, c, d, a]] });
    expect(bordersOf(alone(ring, ring))).toEqual({ ...NONE, shared: [[b, c, d, a]] });
    expect(bordersOf([region([ring], [ring])])).toEqual({ ...NONE, hidden: [[b, c, d, a]] });
  });

  it.each<[string, Ring]>([
    ['touches 180° E at one end', [[180, 0], [170, 5], [160, 0]]],
    ['touches 180° W at one end', [[-180, 0], [-170, 5], [-160, 0]]],
    ['touches the north pole at one end', [[0, 90], [10, 80], [0, 70]]],
    ['touches the south pole at one end', [[0, -90], [10, -80], [0, -70]]],
    ['runs from 180° E to 180° W', [[180, 0], [-180, 0], [0, 40]]],
    ['runs from pole to pole', [[0, 90], [0, -90], [40, 0]]],
    ['runs along another meridian', [[90, 0], [90, 10], [80, 0]]],
    ['runs along another parallel', [[0, 80], [10, 80], [0, 70]]],
  ])('keeps an edge that %s', (_, ring) => {
    expect(bordersOf(alone(ring))).toEqual({ ...NONE, coast: [closed(ring)] });
  });
});
