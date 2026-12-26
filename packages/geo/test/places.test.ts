import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { clearPlaces } from '../src/places.js';
import type { Rings } from '../src/rings.js';

const ring = (left: number, top: number, right: number, bottom: number): Point[] => [[left, top], [right, top], [right, bottom], [left, bottom]];
// A text of 10 by 10 about its place.
const ROOM = { left: 5, right: 5, up: 5, down: 5 };
/** Whether that text has room at (15, 15), where its box runs from 10 to 20 both ways. */
const hasRoom = (...area: Rings) => clearPlaces(area, ROOM, [15], [15]).length === 1;
const AROUND = ring(0, 0, 30, 30);
/** An area down to a height, whose lower edge rises by 4e-15 over 30 units: all but level, and not level. */
const downTo = (y: number): Rings => [[[0, 0], [30, 0], [30, y], [0, y + 4e-15]]];

const TENS = [10, 20, 30, 40, 50, 60, 70, 80, 90];
const SQUARE = ring(0, 0, 100, 100);
/** The places where columns cross rows, row by row. */
const crossings = (xs: readonly number[], ys: readonly number[]): Point[] => ys.flatMap((y) => xs.map((x): Point => [x, y]));
// A line there and back from the lower left of the square to the upper right, so that the box round it holds every place.
const SLIT: Point[] = [[0, 100], [100, 0], [0, 100]];
const OFF_SLIT = crossings(TENS, TENS).filter(([x, y]) => x + y !== 100);

describe('a place', () => {
  it.each<[string, Rings, boolean]>([
    ['is clear within a ring', [AROUND], true],
    ['is clear within a ring that runs the other way', [[...AROUND].reverse()], true],
    ['is clear within a ring just wider than its box', [ring(9.99, 9.99, 20.01, 20.01)], true],
    ['is clear between corners of a ring as high as it', [[[15, -30], [60, 15], [15, 60], [-30, 15]]], true],
    ['is not clear where an edge runs along the left of its box', [ring(10, 0, 30, 30)], false],
    ['is not clear where an edge runs along the top of its box', [ring(0, 10, 30, 30)], false],
    ['is not clear where an edge runs along the right of its box', [ring(0, 0, 20, 30)], false],
    ['is not clear where an edge runs along the bottom of its box', [ring(0, 0, 30, 20)], false],
    ['is not clear beside a ring', [ring(21, 0, 30, 30)], false],
    ['is not clear where an edge runs across one side of its box', [AROUND, [[0, 0], [12, 12], [0, 30]]], false],
    ['is not clear where edges run across two sides, with no corner inside', [AROUND, [[0, 16], [30, 16], [15, 40]]], false],
    ['is not clear where an edge cuts a corner off its box', [AROUND, [[5, 12], [15, 25], [0, 40]]], false],
    ['is not clear where a ring lies inside its box', [AROUND, [[16, 16], [18, 16], [17, 18]]], false],
    ['is clear where a ring passes a corner of its box by', [AROUND, [[0, 25], [5, 40], [12, 40]]], true],
    ['is clear where an edge runs through a corner of its box, and no farther', [AROUND, [[0, 20], [20, 0], [0, 0]]], true],
    ['is not clear in a hole', [AROUND, ring(8, 8, 22, 22)], false],
    ['is clear on what stands in a hole', [AROUND, ring(4, 4, 26, 26), ring(8, 8, 22, 22)], true],
    ['is clear in the second part of an area', [ring(40, 0, 60, 30), AROUND], true],
    ['is not clear in the second part of an area where that leaves no room', [ring(40, 0, 60, 30), ring(12, 0, 30, 30)], false],
  ])('%s', (_, area, expected) => {
    expect(hasRoom(...area)).toBe(expected);
  });

  it('is clear above an edge that is all but level, and neither below it nor on it', () => {
    expect([hasRoom(...downTo(25)), hasRoom(...downTo(0)), hasRoom(...downTo(15))]).toEqual([true, false, false]);
  });
});

describe('the clear places of a grid', () => {
  it('are those inside with room, row by row', () => {
    expect(clearPlaces([ring(0, 0, 36, 26)], ROOM, TENS, TENS)).toEqual([[10, 10], [20, 10], [30, 10], [10, 20], [20, 20], [30, 20]]);
  });

  it('are none where the area leaves no room, or no area is there', () => {
    expect(clearPlaces([ring(0, 0, 100, 9)], ROOM, TENS, TENS)).toEqual([]);
    expect(clearPlaces([], ROOM, TENS, TENS)).toEqual([]);
  });

  it('are all but those on a long edge at a slant', () => {
    expect(clearPlaces([SQUARE, SLIT], ROOM, TENS, TENS)).toEqual(OFF_SLIT);
  });

  // At 18.2 across, the slanted edge lies at 24 to the last digit or so: at the lower right corner of the box.
  it('are none where an edge passes a corner of the box by no more than rounding', () => {
    expect(clearPlaces([[[91, 0], [0, 30], [0, 0]]], ROOM, [13.2], [19])).toEqual([]);
  });

  it('take a box that reaches farther on one side than on the other', () => {
    expect(clearPlaces([SQUARE], { left: 5, right: 25, up: 35, down: 5 }, TENS, TENS)).toEqual(crossings([10, 20, 30, 40, 50, 60, 70], [40, 50, 60, 70, 80, 90]));
  });
});
