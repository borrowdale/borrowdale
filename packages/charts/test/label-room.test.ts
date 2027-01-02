import { describe, expect, it } from 'vitest';
import type { Rect } from '../src/frame.js';
import { LabelRoom, overlapsTurned, takeRoom, turnedOverlap, type TurnedBox } from '../src/label-room.js';

// A label placed from (100, 100) to (140, 112), in a room with lines 12 tall.
const PLACED: Rect = { left: 100, top: 100, right: 140, bottom: 112 };
// In the cell to the left of that of PLACED, and in the same cells as PLACED.
const BESIDE: Rect = { ...PLACED, left: 20, right: 50 };
const BELOW: Rect = { ...PLACED, top: 120, bottom: 126 };

/** A room holding PLACED. */
function roomWithPlaced(): LabelRoom {
  const room = new LabelRoom(12);
  room.add(PLACED);
  return room;
}

/** The work of finding whether a new one is clear in a room that holds `placed`, as the room tells its caller: 5 a cell, and 1 a box in it. */
function checksFor(placed: readonly Rect[], box: Rect): number[] {
  const counts: number[] = [];
  const room = new LabelRoom(12, (work) => { counts.push(work); });
  for (const one of placed) room.add(one);
  room.clear(box);
  return counts;
}

describe('the room labels take', () => {
  it.each([
    ['a box over the placed one', { left: 130, top: 105, right: 170, bottom: 117 }, false],
    ['a box inside the placed one', { left: 110, top: 102, right: 120, bottom: 110 }, false],
    ['a box touching its right edge', { left: 140, top: 100, right: 180, bottom: 112 }, true],
    ['a box touching its bottom edge', { left: 100, top: 112, right: 140, bottom: 124 }, true],
    ['a box with no area inside it', { left: 120, top: 104, right: 120, bottom: 108 }, true],
    ['a box far from it, in another cell', { left: 900, top: 900, right: 940, bottom: 912 }, true],
    ['a box across a cell boundary from it', { left: 60, top: 100, right: 101, bottom: 112 }, false],
  ])('find %s clear or not', (_, box, clear) => {
    expect(roomWithPlaced().clear(box)).toBe(clear);
  });

  it('keep no room for a box with no area', () => {
    const room = new LabelRoom(12);
    room.add({ left: 10, top: 10, right: 10, bottom: 20 });

    expect(room.clear({ left: 0, top: 0, right: 20, bottom: 30 })).toBe(true);
  });
});

it.each<[what: string, placed: Rect[], box: Rect, work: number[]]>([
  ['one in the cell of the first', [PLACED, BESIDE], { left: 66, top: 100, right: 99, bottom: 112 }, [6]],
  ['one in the cell of the second', [PLACED, BESIDE], { left: 21, top: 100, right: 40, bottom: 112 }, [6]],
  ['one in a cell of both that crosses neither', [PLACED, BELOW], { left: 66, top: 100, right: 99, bottom: 112 }, [7]],
  ['one that crosses the first of both', [PLACED, BELOW], { left: 110, top: 100, right: 120, bottom: 112 }, [6]],
  ['one in the cell above that of the first', [{ ...PLACED, top: 140, bottom: 152 }], PLACED, [5, 5]],
  ['one in a cell aslant of that of the first', [{ left: 130, top: 10, right: 140, bottom: 20 }], { left: 70, top: 70, right: 80, bottom: 80 }, [5]],
  ['one over two cells with nothing in them', [PLACED], { left: 260, top: 100, right: 380, bottom: 112 }, [5, 5]],
])('tells a caller that asks what it takes to look at %s', (_, placed, box, work) => {
  expect(checksFor(placed, box)).toEqual(work);
});

const PLOT = { left: 0, top: 0, right: 100, bottom: 50 };
describe('taking room inside a plot', () => {
  it.each([
    ['its left', { left: -1, top: 10, right: 20, bottom: 20 }],
    ['its right', { left: 90, top: 10, right: 101, bottom: 20 }],
    ['its top', { left: 10, top: -1, right: 20, bottom: 9 }],
    ['its bottom', { left: 10, top: 45, right: 20, bottom: 51 }],
  ])('takes none past %s', (_, box) => {
    expect(takeRoom(box, PLOT, new LabelRoom(12))).toBe(false);
  });

  it('takes a place once', () => {
    const room = new LabelRoom(12);
    expect([takeRoom(PLOT, PLOT, room), takeRoom(PLOT, PLOT, room)]).toEqual([true, false]);
  });
});

/** A box 100 long and 10 high, round (100, 100): level, upright, and on a slope that falls by 3 over 4 to the right. */
const LEVEL: TurnedBox = { middle: [100, 100], way: [1, 0], length: 100, height: 10 };
const UPRIGHT: TurnedBox = { ...LEVEL, way: [0, 1] };
const FALLING: TurnedBox = { ...LEVEL, way: [0.8, 0.6] };
/** The same slope the other way: up to the right, given from its right end. */
const RISING: TurnedBox = { ...LEVEL, way: [-0.8, 0.6] };
/** An upright box of 20 by 12 round a place. */
const around = (x: number, y: number): Rect => ({ left: x - 10, top: y - 6, right: x + 10, bottom: y + 6 });

it.each<[what: string, box: Rect, turned: TurnedBox, overlap: boolean]>([
  ['over the end of a level one', around(155, 100), LEVEL, true],
  ['touching the end of a level one', around(160, 100), LEVEL, false],
  ['touching the side of a level one', around(100, 111), LEVEL, false],
  ['over the side of a level one', around(100, 110), LEVEL, true],
  ['over the end of an upright one', around(100, 155), UPRIGHT, true],
  ['beside an upright one', around(116, 100), UPRIGHT, false],
  ['on the slope of a falling one', around(130, 122), FALLING, true],
  // In the upright box round it, 86 wide and 68 high, and yet beside it.
  ['in the corner that a falling one leaves free', around(128, 80), FALLING, false],
  ['in the same corner, as far as its own corner reaches', around(118, 97), FALLING, true],
  // Its own sides are beyond those of the box here, and the falling one's are not.
  ['past the end of a falling one', around(152, 134), FALLING, false],
  ['past the lower corner of a falling one', around(140, 141), FALLING, false],
  ['to the right of the last corner of a falling one', around(154, 126), FALLING, false],
  ['on the slope of a rising one', around(70, 122), RISING, true],
  ['in the corner that a rising one leaves free', around(72, 80), RISING, false],
  ['to the left of the last corner of a rising one', around(46, 126), RISING, false],
  ['all of a small one inside', { left: 99, top: 99, right: 101, bottom: 101 }, FALLING, true],
])('finds whether an upright box %s lies on it', (_, box, turned, overlap) => {
  expect(overlapsTurned(box, turned)).toBe(overlap);
});

it.each<[what: string, one: TurnedBox, other: TurnedBox, overlap: boolean]>([
  ['two that cross', FALLING, RISING, true],
  // As two titles in front of the near corner of a box: level, one starts 20 after the other ends.
  ['two that run up to each other and do not meet', FALLING, { ...RISING, middle: [200, 100] }, false],
  ['two that meet with their lower ends', FALLING, { ...RISING, middle: [180, 100] }, true],
  ['two side by side on one slope', FALLING, { ...FALLING, middle: [93, 109.4] }, false],
  ['two side by side that are too near', FALLING, { ...FALLING, middle: [95, 106.6] }, true],
  ['a level one over the end of a falling one', { ...LEVEL, middle: [185, 130] }, FALLING, true],
  ['a level one past the end of a falling one', { ...LEVEL, middle: [195, 130] }, FALLING, false],
])('finds whether %s lie on each other, whichever comes first', (_, one, other, overlap) => {
  expect([turnedOverlap(one, other), turnedOverlap(other, one)]).toEqual([overlap, overlap]);
});
