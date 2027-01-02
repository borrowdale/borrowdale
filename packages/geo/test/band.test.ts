import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import { backFrom, bandsAlong, betweenFolds, lengthOf, smoothed, withRoom } from '../src/band.js';
import { endsOf } from '../src/line-marks.js';
import { TAU } from '../src/math.js';
import type { Stretch } from '../src/projection.js';

const ACROSS: Point[] = [[0, 0], [50, 0], [100, 0]];
const SHORT: Point[] = [[0, 0], [10, 0]];
// Right, then down: its corner turns to the right.
const CORNER: Point[] = [[0, 0], [100, 0], [100, 100]];
const BACK_AGAIN: Point[] = [[0, 0], [100, 0], [0, 0]];
// A ring of 40 steps, which turns by 9° at each: nowhere sharply enough to be a corner.
const RING = Array.from({ length: 41 }, (_, i): Point => [100 * cos((i % 40) * (TAU / 40)), 100 * sin((i % 40) * (TAU / 40))]);
const close = (points: readonly Point[]) => points.map((point) => point.map((value) => expect.closeTo(value, 9) as unknown));
const furthestAcross = (points: readonly Point[]) => Math.max(...points.map(([x]) => x));
/** The boxes round the ends of a line that is drawn in these stretches. */
const boxes = (type: 'route' | 'flow', extent: number, ...stretches: Stretch[]) => endsOf({ type, extent, drawn: () => stretches });
/** The boxes round the ends of a line of a type that runs across, one end in view. */
const ends = (type: 'route' | 'flow', extent: number, points: Point[], starts: boolean) => boxes(type, extent, { points, starts, ends: !starts });

describe('a point back along a line', () => {
  it.each<[what: string, points: Point[], length: number, found: ReturnType<typeof backFrom>]>([
    ['between two points', ACROSS, 30, { point: [70, 0], before: 2 }],
    ['at a point of the line, which does not come before itself', ACROSS, 50, { point: [50, 0], before: 1 }],
    ['past a point of the line', ACROSS, 80, { point: [20, 0], before: 1 }],
    ['round a corner', CORNER, 130, { point: [70, 0], before: 1 }],
    ['at the start of one that is not that long', SHORT, 30, { point: [0, 0], before: 0 }],
  ])('lies %s', (_, points, length, found) => {
    expect(backFrom(points, length)).toEqual(found);
  });
});

describe('the points that a line needs', () => {
  it.each<[what: string, points: Point[], kept: Point[]]>([
    ['leave out those near the one before', [[0, 0], [3, 0], [6, 0], [8, 0], [20, 0]], [[0, 0], [6, 0], [20, 0]]],
    ['keep a corner, however near', [[0, 0], [3, 0], [3, 20]], [[0, 0], [3, 0], [3, 20]]],
    ['leave out a turn that hardly shows', [[0, 0], [3, 0], [20, 2]], [[0, 0], [20, 2]]],
    ['keep a turn of 12°, however near', [[0, 0], [3, 0], [20, 3.6]], [[0, 0], [3, 0], [20, 3.6]]],
    ['keep both ends of a short one', [[0, 0], [1, 0]], [[0, 0], [1, 0]]],
  ])('%s', (_, points, kept) => {
    expect(smoothed(points)).toEqual(kept);
  });
});

// 59 and 61 degrees between the way there and the way on.
const SHARP: Point[] = [[0, 0], [100, 0], [48.5, 85.7]];
const LESS_SHARP: Point[] = [[0, 0], [100, 0], [51.5, 87.5]];

describe('the folds of a line', () => {
  it.each<[what: string, points: Point[], parts: Point[][]]>([
    ['none at a right angle', CORNER, [CORNER]],
    ['none where it turns by less than 120°', LESS_SHARP, [LESS_SHARP]],
    ['one where it turns by more', SHARP, [[[0, 0], [100, 0]], [[100, 0], [48.5, 85.7]]]],
    ['one where it turns back', BACK_AGAIN, [[[0, 0], [100, 0]], [[100, 0], [0, 0]]]],
  ])('are %s', (_, points, parts) => {
    expect(betweenFolds(points)).toEqual(parts);
  });
});

// For a band 16 wide: 4 units at a right angle, and 8.8 at a fold, half the length of its head.
describe('the corners that a band has room for', () => {
  it.each<[what: string, points: Point[], width: number, kept: Point[]]>([
    ['a right angle 4 units from its start', [[0, 0], [4, 0], [4, 100]], 16, [[0, 0], [4, 0], [4, 100]]],
    ['none nearer to it', [[0, 0], [3.9, 0], [3.9, 100]], 16, [[0, 0], [3.9, 100]]],
    ['none so near to its end', [[0, 0], [100, 0], [100, 3.9]], 16, [[0, 0], [100, 3.9]]],
    ['a fold 9 units from its end', [[0, 0], [100, 0], [91, 0]], 16, [[0, 0], [100, 0], [91, 0]]],
    ['none nearer to it than that', [[0, 0], [100, 0], [92, 0]], 16, [[0, 0], [92, 0]]],
    ['such a fold where it is narrower', [[0, 0], [100, 0], [96, 0]], 2, [[0, 0], [100, 0], [96, 0]]],
    ['one of two that are near to each other', [[0, 0], [100, 0], [95, 0], [200, 0]], 16, [[0, 0], [100, 0], [200, 0]]],
    ['the sharper of two, though it comes after', [[0, 0], [100, 0], [102, 2], [102, -50]], 16, [[0, 0], [102, 2], [102, -50]]],
    ['a fold, and not the gentle turn 5 units after it', [[0, 0], [100, 0], [95, 0], [90, -5], [50, -45]], 16, [[0, 0], [100, 0], [90, -5], [50, -45]]],
    ['none before one at its end either, where that turns only now', [[0, 0], [100, 0], [109, 0], [101, 1]], 16, [[0, 0], [101, 1]]],
    ['none of many at its end', [[0, 0], [50, 0], [100, 0], [100, 2], [98, 2], [98, 1]], 16, [[0, 0], [50, 0], [98, 1]]],
    ['all of a line that ends where it starts, where it has room for them', [[0, 0], [50, 0], [25, 40], [0, 0]], 16, [[0, 0], [50, 0], [25, 40], [0, 0]]],
    ['all of a ring without a corner', RING, 16, RING],
    ['all of one that ends a little short of its start', [...RING.slice(0, -1), [100, -6]], 16, [...RING.slice(0, -1), [100, -6]]],
    ['its corners where it ends more than half a head from its start, and not the furthest point', [[0, 0], [15, 6], [7, 9], [3, 8], [11, -2]], 16, [[0, 0], [15, 6], [3, 8], [11, -2]]],
    ['the furthest of a line that ends where it starts', [[0, 0], [5, 0], [6, 2], [0, 0]], 16, [[0, 0], [6, 2], [0, 0]]],
    ['the furthest of one that ends near to where it starts', [[0, 0], [16.5, 0], [8, 0]], 16, [[0, 0], [16.5, 0], [8, 0]]],
    ['the furthest also where it comes back straight through a place without a corner', [[0, 0], [8, 0], [0.5, 0], [1.2, 0]], 16, [[0, 0], [8, 0], [1.2, 0]]],
    ['none of one that goes hardly further than to its end', [[0, 0], [8.9, 0], [8.7, 0]], 16, [[0, 0], [8.7, 0]]],
    ['none of one that first steps back a little', [[0, 0], [-0.2, 0], [8, 0]], 16, [[0, 0], [8, 0]]],
    ['the same of a line and of its way back', [[8, 0], [-7.9, 0], [0, 0]], 16, [[8, 0], [0, 0]]],
    ['none of one that ends further from its start than half a head', [[0, 0], [14, 0], [9, 0]], 16, [[0, 0], [9, 0]]],
    ['none of a short line that goes no further than its end', [[0, 0], [2, 2], [4, 0]], 16, [[0, 0], [4, 0]]],
    ['all points where it does not turn', [[0, 0], [1, 0], [2, 0], [50, 0]], 16, [[0, 0], [1, 0], [2, 0], [50, 0]]],
    ['a point where it hardly turns, however near to a corner', [[0, 0], [97, 0], [100, 0.2], [100, 100]], 16, [[0, 0], [97, 0], [100, 0.2], [100, 100]]],
    ['a place once', [[0, 0], [50, 0], [50, 0], [100, 0]], 16, [[0, 0], [50, 0], [100, 0]]],
  ])('are %s', (_, points, width, kept) => {
    expect(withRoom(points, width)).toEqual(kept);
  });
});

describe('a band along a line', () => {
  // Down is to the right of the way.
  it.each<[what: string, points: Point[], width: number, headed: boolean, ring: Point[]]>([
    ['is as wide as it says', SHORT, 4, false, [[0, 2], [10, 2], [10, -2], [0, -2]]],
    ['runs round a corner with all its width', CORNER, 20, false, [[0, 10], [90, 10], [90, 100], [110, 100], [110, -10], [0, -10]]],
    ['ends in a head of its width and 3 units on either side', ACROSS, 20, true, [[0, 10], [50, 10], [78, 10], [78, 13], [100, 0], [78, -13], [78, -10], [50, -10], [0, -10]]],
    ['has a head 7 long and 10.5 wide where it is narrow', ACROSS, 2, true, [[0, 1], [50, 1], [93, 1], [93, 5.25], [100, 0], [93, -5.25], [93, -1], [50, -1], [0, -1]]],
    ['keeps its width where its head begins at a point of it', [[0, 0], [10, 0], [20, 0]], 20, true, [[0, 10], [10, 10], [10, 13], [20, 0], [10, -13], [10, -10], [0, -10]]],
    ['has a head of half its length where it is short', SHORT, 20, true, [[0, 10], [5, 10], [5, 13], [10, 0], [5, -13], [5, -10], [0, -10]]],
  ])('%s', (_, points, width, headed, ring) => {
    expect(bandsAlong(points, width, headed)).toEqual([close(ring)]);
  });

  it('is one band there and one back where it turns back', () => {
    expect(bandsAlong(BACK_AGAIN, 4, false)).toEqual([close([[0, 2], [100, 2], [100, -2], [0, -2]]), close([[100, -2], [0, -2], [0, 2], [100, 2]])]);
  });

  // The head of a band 20 wide is 22 long, and the way back 16.
  it('is a head alone after a fold where it has no more room', () => {
    expect(bandsAlong([[0, 0], [12, 0], [-4, 0]], 20, true)).toEqual([close([[0, 10], [12, 10], [12, -10], [0, -10]]), close([[12, -13], [-4, 0], [12, 13]])]);
  });

  // 22 of the 60 units back are its head.
  it('has its head at the end of the way back', () => {
    expect(bandsAlong([[0, 0], [100, 0], [40, 0]], 20, true)).toEqual([
      close([[0, 10], [100, 10], [100, -10], [0, -10]]), close([[100, -10], [62, -10], [62, -13], [40, 0], [62, 13], [62, 10], [100, 10]]),
    ]);
  });

  // 61° between there and back: its corner is a little less than twice as far out as its side.
  it('has no corner far out at a sharp turn', () => {
    expect(furthestAcross(bandsAlong(LESS_SHARP, 4, false).flat())).toBeCloseTo(103.4, 1);
  });
});

describe('the length of a line', () => {
  it('is that of all its steps', () => {
    expect(lengthOf(CORNER)).toBe(200);
  });
});

describe('the boxes round the ends of a line', () => {
  it('are at its start and its end, whatever lies between', () => {
    expect(boxes('route', 1.8, { points: SHORT, starts: true, ends: false }, { points: ACROSS, starts: false, ends: true }))
      .toEqual([...ends('route', 1.8, SHORT, true), ...ends('route', 1.8, ACROSS, false)]);
  });
});

describe('the box round an end of a line', () => {
  it.each<[what: string, type: 'route' | 'flow', extent: number, starts: boolean, box: ReturnType<typeof endsOf>[number]]>([
    ['the head of a flow', 'flow', 20, false, { left: 78, top: -13, right: 100, bottom: 13 }],
    ['the open head of a route', 'route', 1.8, false, { left: 92, top: -5.25, right: 100, bottom: 5.25 }],
    ['as much at the start of a route', 'route', 1.8, true, { left: 0, top: -5.25, right: 8, bottom: 5.25 }],
  ])('holds %s', (_, type, extent, starts, box) => {
    expect(ends(type, extent, ACROSS, starts)).toEqual([box]);
  });

  it('holds the head after a fold', () => {
    expect(ends('flow', 20, [[0, 0], [100, 0], [90, 0]], false)).toEqual([{ left: 90, top: -13, right: 100, bottom: 13 }]);
  });
});
