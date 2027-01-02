import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { Added, MAX_ADDED } from '../src/added.js';
import { RADIANS } from '../src/math.js';
import { placePlan } from '../src/plan.js';
import { measured, projectInto, type Fit, type Projected, type Stretch, type View } from '../src/projection.js';
import { lengthOf } from '../src/band.js';
import { extentOf } from '../src/rings.js';
import type { Frame, LonLat, Region } from '../src/shapes.js';
import type { Place } from '../src/sphere.js';
import { angleBetween, legOnGlobe, legOnPlan, noWayOn } from '../src/ways.js';

// Distances, places and points here are those of d3-geo 3.1.2: geoDistance, geoInterpolate, and its projection of the same
// kind fitted with fitExtent.

const BUDAPEST: LonLat = [19.04, 47.5];
const NEW_YORK: LonLat = [-74.01, 40.71];
const TOKYO: LonLat = [139.69, 35.69];
const SAN_FRANCISCO: LonLat = [-122.42, 37.77];
const SYDNEY: LonLat = [151.21, -33.87];
const LIMA: LonLat = [-77.03, -12.04];

const FRAME: Frame = { left: 0, top: 0, right: 960, bottom: 500 };
const globe = (type: View['type'], rotate: View['rotate'] = [0, 0, 0], added = new Added(), fit: Fit = { kind: 'sphere' }): Projected => {
  const view: View = { type, rotate, parallels: [30, 60] };
  return projectInto(view, measured(view, fit, new Added())!, FRAME, FRAME, added);
};
const WORLD = globe('equalEarth');
// From 60° E, 25° N, where New York is behind the horizon.
const FROM_THE_EAST = globe('orthographic', [-60, -25, 0]);
// The same globe from nearer, where a way from Budapest to New York leaves the drawing before it goes behind the horizon.
const FROM_NEAR = globe('orthographic', [-60, -25, 0], new Added(), { kind: 'box', west: 10, south: 20, east: 100, north: 60 });

const radians = ([longitude, latitude]: LonLat): Place => [longitude * RADIANS, latitude * RADIANS];
const degrees = (places: readonly Place[]): LonLat[] => places.map(([lambda, phi]) => [lambda / RADIANS, phi / RADIANS]);
const close = (points: readonly (readonly number[])[], digits = 6): unknown[] => points.map((point) => point.map((value) => expect.closeTo(value, digits) as unknown));
/** The places that a leg over the globe adds on a drawing of so many units to a radian. */
const leg = (from: LonLat, to: LonLat, bend: number, scale: number, width = 1): LonLat[] => degrees(legOnGlobe(radians(from), radians(to), bend, width, scale, () => {}));
/** How many of them it counts before it makes them. */
function countedFor(bend: number, scale: number, width = 1): number[] {
  const counted: number[] = [];
  legOnGlobe(radians(BUDAPEST), radians(NEW_YORK), bend, width, scale, (places) => counted.push(places));
  return counted;
}
/** The same for a leg of 100 units on a plan. */
function countedOnPlan(bend: number): number[] {
  const counted: number[] = [];
  legOnPlan([0, 0], [100, 0], bend, 1, (points) => counted.push(points));
  return counted;
}
/** A leg on a plan whose points are counted as those of a map are. */
const limited = (to: Point, bend: number) => () => legOnPlan([0, 0], to, bend, 1, (points) => new Added().take(points));
/** The places nearest to the middle of a leg that has an even number of them, or the one in it. */
const aboutTheMiddle = <T>(list: readonly T[]): T[] => list.slice(Math.ceil(list.length / 2) - 1, Math.floor(list.length / 2) + 1);
const middleOf = <T>(list: readonly T[]): T => list[(list.length - 1) / 2]!;
const onPlan = (from: Point, to: Point, bend: number, width = 1): Point[] => legOnPlan(from, to, bend, width, () => {});

/** How far a point is from a drawn line. */
const offLine = (lines: readonly (readonly Point[])[], [x, y]: Point): number => Math.min(...lines.flatMap((line) => line.slice(1).map((end, i) => {
  const [[x0, y0], [x1, y1]] = [line[i]!, end];
  const [dx, dy] = [x1 - x0, y1 - y0];
  const along = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return Math.sqrt((x - x0 - along * dx) ** 2 + (y - y0 - along * dy) ** 2);
})));
const pointsOf = (stretches: readonly Stretch[]): (readonly Point[])[] => stretches.map(({ points }) => points);
/** Of each stretch, whether the way starts with it and ends with it. */
const heldBy = (stretches: readonly Stretch[]): [boolean, boolean][] => stretches.map(({ starts, ends }) => [starts, ends]);
const endsOf = (line: readonly Point[]): Point[] => [line[0]!, line.at(-1)!];
const closeEnds = (lines: readonly (readonly Point[])[]) => lines.map(endsOf).map((ends) => close(ends));
const longestStep = (line: readonly Point[]): number => Math.max(...line.slice(1).map(([x, y], i) => Math.sqrt((x - line[i]![0]) ** 2 + (y - line[i]![1]) ** 2)));

const HALL: Region[] = [{ id: 'hall', name: 'Hall', path: 'map.regions[0]', areas: [[[[0, 0], [100, 0], [100, 50], [0, 50]]]] }];
const ON_GLOBE = noWayOn([], true);
const ON_PLAN = noWayOn(HALL, false);
const planned = (added = new Added()): Projected => placePlan(HALL, { left: 0, top: 0, right: 400, bottom: 200 }, { left: 100, top: 50, right: 300, bottom: 150 }, added);
const PLAN = planned();
/** A count with room for 20 more places. */
function nearlyFull(): Added {
  const added = new Added();
  added.take(MAX_ADDED - 20);
  return added;
}

describe('the distance between two places', () => {
  it.each<[from: LonLat, to: LonLat, angle: number]>([
    [BUDAPEST, NEW_YORK, 1.0999655609820813],
    [TOKYO, SAN_FRANCISCO, 1.2982360780897033],
    [SYDNEY, LIMA, 2.009289792753652],
    [[0, 0], [180, 0], Math.PI],
    [[0, 0], [0.00001, 0], 1.7453292519943295e-7],
  ])('from %j to %j', (from, to, angle) => {
    expect(angleBetween(radians(from), radians(to))).toBeCloseTo(angle, 14);
  });
});

describe('where there is no way', () => {
  // A millionth of a radian is 0.0000573°.
  it.each<[what: string, from: LonLat, to: LonLat, problem: 'same' | 'opposite' | undefined]>([
    ['one place', BUDAPEST, BUDAPEST, 'same'],
    ['one place, on either side of 180°', [180, 10], [-180, 10], 'same'],
    ['a pole by two of its longitudes', [20, 90], [-130, 90], 'same'],
    ['places just apart', [20, 0], [20.00006, 0], undefined],
    ['places not quite apart', [20, 0], [20.00005, 0], 'same'],
    ['opposite places', [19, 47], [-161, -47], 'opposite'],
    ['the two poles', [0, 90], [0, -90], 'opposite'],
    ['places not quite opposite each other', [0, 0], [179.9899, 0], undefined],
    ['places nearly opposite each other', [0, 0], [179.9901, 0], 'opposite'],
  ])('on the globe, between %s', (_, from, to, problem) => {
    expect(ON_GLOBE(from, to)).toBe(problem);
  });

  // The hall is 100 wide, so that a millionth of it is 0.0001.
  it.each<[what: string, to: LonLat, problem: 'same' | undefined]>([
    ['one place', [10, 10], 'same'],
    ['places not quite apart', [10.00009, 10.00009], 'same'],
    ['places just apart across', [10.00011, 10], undefined],
    ['places just apart down', [10, 10.00011], undefined],
    ['places that would be opposite each other on a globe', [190, -10], undefined],
  ])('on a plan, between %s', (_, to, problem) => {
    expect(ON_PLAN([10, 10], to)).toBe(problem);
  });
});

describe('a leg over the globe', () => {
  it('runs along the great circle, in even steps', () => {
    expect(leg(BUDAPEST, NEW_YORK, 0, 40)).toEqual(close([
      [-3.914672659814614, 53.745823984203206], [-30.955373945179474, 54.58031135533542], [-55.495313302464936, 49.66013403696034],
    ]));
  });

  it('is pushed to its right by a share of its length, and to its left by one below 0', () => {
    expect(middleOf(leg(BUDAPEST, NEW_YORK, 0.15, 60))).toEqual(close([[-33.96069978845579, 63.910744151089204]])[0]);
    expect(middleOf(leg(NEW_YORK, BUDAPEST, -0.15, 60))).toEqual(close([[-33.96069978845579, 63.910744151089204]])[0]);
  });

  it('parts from the way back', () => {
    expect(middleOf(leg(NEW_YORK, BUDAPEST, 0.15, 60))[1]).toBeLessThan(46);
  });

  // 1.1 radians are 110 units here: ten chords of at most 12, which meet at nine places. On the ground each is a degree or
  // more, however large the drawing.
  it.each<[what: string, bend: number, scale: number, places: number]>([
    ['as many places as its length on the drawing asks for', 0, 100, 9],
    ['as many places as its bend asks for', 0.5, 100, 23],
    ['no more than one place a degree on a magnified map', 0, 1e6, 63],
  ])('has %s, counted first', (_, bend, scale, places) => {
    expect(countedFor(bend, scale)).toEqual([places]);
    expect(leg(BUDAPEST, NEW_YORK, bend, scale)).toHaveLength(places);
  });

  // 110 units long here. A line a quarter as wide, 27.5 units, can be pushed by half of its length, and a wider one by less.
  it.each<[what: string, width: number, bend: number]>([
    ['as far as it is asked to, where that leaves it room', 26, 0.5],
    ['less far where it is wider', 34, 109.99655609820813 / (8 * 34)],
    ['by an eighth of its length where it is as wide as it is long', 110, 0.125],
  ])('is pushed %s', (_, width, bend) => {
    expect(leg(BUDAPEST, NEW_YORK, 0.5, 100, width)).toEqual(close(leg(BUDAPEST, NEW_YORK, bend, 100), 1));
  });
});

describe('a leg on a plan', () => {
  it('is a straight line', () => {
    expect(onPlan([0, 0], [300, 400], 0)).toEqual([]);
  });

  // To the right of the way from left to right is down.
  it.each<[what: string, from: Point, to: Point, bend: number, middle: Point]>([
    ['to its right', [0, 0], [100, 0], 0.1, [50, 10]],
    ['to its right on the way back', [100, 0], [0, 0], 0.1, [50, -10]],
    ['to its left', [0, 0], [100, 0], -0.1, [50, -10]],
    ['across, on a slant', [0, 0], [30, 40], 0.5, [-5, 35]],
  ])('is pushed %s', (_, from, to, bend, middle) => {
    expect(middleOf(onPlan(from, to, bend))).toEqual(close([middle])[0]);
  });

  // A curve that deep lies within a tenth of a unit of 23 chords.
  it('counts its points before it makes them', () => {
    expect(countedOnPlan(0.5)).toEqual([22]);
    expect(onPlan([0, 0], [100, 0], 0.5)).toHaveLength(22);
    expect(countedOnPlan(0)).toEqual([0]);
  });

  // On a plan far smaller than its places lie apart, a length or a place is past the largest number.
  it.each<[what: string, to: Point, bend: number]>([
    ['a straight one without a length', [1e200, 0], 0],
    ['a bent one without a length', [1e200, 0], 0.5],
    ['a straight one without an end', [NaN, 0], 0],
    ['a bent one without an end', [NaN, 0], 0.5],
  ])('is past the limit of a map where it cannot be measured: %s', (_, to, bend) => {
    expect(limited(to, bend)).toThrow('Drawing too complex (more than 1000000 places along its edges)');
  });

  it.each<[what: string, width: number, bend: number, aside: number]>([
    ['as far as it is asked to, where that leaves it room', 24, 0.5, 50],
    ['less far where it is wider', 30, 0.5, 41.67],
    ['less far to its left, too', 30, -0.5, -41.67],
    ['by an eighth of its length where it is as wide as it is long', 100, 0.5, 12.5],
  ])('is pushed %s', (_, width, bend, aside) => {
    expect(aboutTheMiddle(onPlan([0, 0], [100, 0], bend, width))[0]![1]).toBeCloseTo(aside, 0);
  });
});

describe('a way on a map', () => {
  it('runs along the great circle', () => {
    const [line, ...others] = pointsOf(WORLD.way([BUDAPEST, NEW_YORK], 0, 1, 0));

    expect(others).toEqual([]);
    expect(endsOf(line!)).toEqual(close([[522.7160511193871, 90.13207774945766], [305.8619021495632, 110.42885897070445]]));
    expect(offLine([line!], [471.6585976169366, 72.79694856174802])).toBeLessThan(0.2);
    expect(offLine([line!], [414.5297048130494, 70.59213136579376])).toBeLessThan(0.2);
    expect(offLine([line!], [357.5924069413841, 83.97860207869363])).toBeLessThan(0.2);
  });

  it('is drawn in steps that are short enough to look smooth', () => {
    expect(longestStep(WORLD.way([BUDAPEST, NEW_YORK], 0, 1, 0)[0]!.points)).toBeLessThan(15);
  });

  it.each<[what: string, from: LonLat, to: LonLat, out: Point[], back: Point[]]>([
    ['to the east', TOKYO, SAN_FRANCISCO, [[818.6235071580355, 126.24100467456128], [881.6712445954577, 88.13804452514131]], [[78.32875540454233, 88.13804452514131], [186.72630989458042, 119.61457434877289]]],
    ['to the east in the south', SYDNEY, LIMA, [[850.1316752450193, 367.880452670915], [890.1545348343891, 403.78070294440465]], [[69.8454651656109, 403.78070294440465], [276.7487194505875, 293.08827472068157]]],
    ['to the west', SAN_FRANCISCO, TOKYO, [[186.72630989458042, 119.61457434877289], [78.32875540454233, 88.13804452514131]], [[881.6712445954577, 88.13804452514131], [818.6235071580355, 126.24100467456128]]],
  ])('leaves the map at 180° and comes back in on the other side, %s', (_, from, to, out, back) => {
    expect(pointsOf(WORLD.way([from, to], 0, 1, 0)).map(endsOf)).toEqual([close(out, 3), close(back, 3)]);
  });

  it('goes behind the horizon of a globe', () => {
    expect(pointsOf(FROM_THE_EAST.way([BUDAPEST, NEW_YORK], 0, 1, 0)).map(endsOf)).toEqual([close([[369.2822529656142, 136.85319013211262], [335.39694642862275, 46.06384112219476]], 2)]);
  });

  it('runs through its stops, each leg pushed by itself', () => {
    const [line] = pointsOf(WORLD.way([BUDAPEST, [0, 0], NEW_YORK], 0.2, 1, 0));

    expect(offLine([line!], WORLD.at([0, 0])!)).toBeLessThan(1e-6);
    expect(line).toEqual(close([...WORLD.way([BUDAPEST, [0, 0]], 0.2, 1, 0)[0]!.points, ...WORLD.way([[0, 0], NEW_YORK], 0.2, 1, 0)[0]!.points.slice(1)], 9));
  });

  // The plan fills the room from 100 to 300 across and from 50 to 150 down, twice as large as it is.
  it('runs over a plan, and is cut where that leaves the drawing', () => {
    expect(pointsOf(PLAN.way([[10, 10], [60, 10]], 0, 1, 0))).toEqual([[[120, 70], [220, 70]]]);
    expect(pointsOf(PLAN.way([[10, 10], [200, 10]], 0, 1, 0))).toEqual([[[120, 70], [400, 70]]]);
    expect(pointsOf(PLAN.way([[-100, -60], [200, -60]], 0, 1, 0))).toEqual([]);
  });

  it.each<[what: string, bend: number, width: number, lowest: number]>([['by its bend', 0.1, 1, 80], ['by less where it is wide', 0.5, 100, 82.5]])('is pushed aside on a plan %s', (_, bend, width, lowest) => {
    expect(extentOf(pointsOf(PLAN.way([[10, 10], [60, 10]], bend, width, 0))).bottom).toBeCloseTo(lowest, 0);
  });

  // None of either is in view, so that only the places of the way itself can count.
  it.each<[what: string, map: (added: Added) => Projected, places: LonLat[]]>([
    ['behind a globe', (added) => globe('orthographic', [0, 0, 0], added), [[120, 0], [-110, 1]]],
    ['beside a plan', planned, [[-100, 400], [200, 400]]],
  ])('counts the places it adds, %s too', (_, map, places) => {
    expect(() => map(nearlyFull()).way(places, 0.5, 1, 0)).toThrow('Drawing too complex (more than 1000000 places along its edges)');
  });

  // The last one ends on the edge of the drawing and comes there from outside: what holds its end has no length.
  it.each<[what: string, map: Projected, places: LonLat[], held: [starts: boolean, ends: boolean][]]>([
    ['in view from end to end', WORLD, [BUDAPEST, NEW_YORK], [[true, true]]],
    ['cut at 180°', WORLD, [TOKYO, SAN_FRANCISCO], [[true, false], [false, true]]],
    ['cut by a horizon', FROM_THE_EAST, [BUDAPEST, NEW_YORK], [[true, false]]],
    ['with neither end in view', PLAN, [[-100, 10], [200, 10]], [[false, false]]],
    ['whose end is on the edge, past the cut', PLAN, [[10, 10], [200, 10], [150, 40]], [[true, false]]],
    ['whose start is on the edge, before the cut', PLAN, [[150, 40], [200, 10], [10, 10]], [[false, true]]],
  ])('says which stretch holds its ends: %s', (_, map, places, held) => {
    expect(heldBy(map.way(places, 0, 1, 0))).toEqual(held);
  });

  // The plan fills 200 by 100 units of the drawing, and the globe all of its width.
  it.each<[what: string, map: Projected, places: LonLat[]]>([
    ['a plan', PLAN, [[-60, 10], [60, 10]]],
    ['a globe', FROM_NEAR, [BUDAPEST, NEW_YORK]],
  ])('reaches as far beyond the view as it is asked for, and is in view without that: on %s', (_, map, places) => {
    const wide = map.way(places, 0, 1, 20);

    expect(lengthOf(pointsOf(wide)[0]!)).toBeGreaterThan(lengthOf(pointsOf(map.way(places, 0, 1, 0))[0]!) + 19);
    expect(pointsOf(map.within(wide, 0)).map(endsOf)).toEqual(closeEnds(pointsOf(map.way(places, 0, 1, 0))));
  });

  // From the middle of the globe, at 480 across and 250 down, to where the way goes behind it.
  it('says which way is straight out where a horizon cuts it', () => {
    const [seen] = FROM_THE_EAST.way([BUDAPEST, NEW_YORK], 0, 1, 0);
    const [near] = FROM_NEAR.way([BUDAPEST, NEW_YORK], 0, 1, 0);

    expect([seen!.outAtEnd!]).toEqual(close([[-0.5784, -0.8157]], 3));
    expect([seen!.outAtStart, near!.outAtEnd]).toEqual([undefined, undefined]);
    expect(near!.ends).toBe(false);
  });

  // On a map of degrees: as steep as its last step, over the right edge, and in over the left one.
  it('goes on as it comes where it is cut at 180°', () => {
    const [out, back] = globe('equirectangular').way([[170, 0], [-170, 0]], 0, 1, 0);

    expect([out!.outAtEnd!, back!.outAtStart!]).toEqual(close([[1, 0], [-1, 0]]));
    expect([out!.outAtStart, back!.outAtEnd]).toEqual([undefined, undefined]);
  });

  it('says which way is straight out where it comes from behind a horizon, too', () => {
    const [seen] = FROM_THE_EAST.way([NEW_YORK, BUDAPEST], 0, 1, 0);
    const [near] = FROM_NEAR.way([NEW_YORK, BUDAPEST], 0, 1, 0);

    expect([seen!.outAtStart!]).toEqual(close([[-0.5784, -0.8157]], 3));
    expect([seen!.outAtEnd, near!.outAtStart]).toEqual([undefined, undefined]);
    expect(near!.starts).toBe(false);
  });
});
