import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { reachOver, roomFor } from '../src/edge-room.js';
import type { PlaceMark } from '../src/place-marks.js';

const ROOM = { left: 0, top: 0, right: 300, bottom: 180 };
/** A mark at a place that reaches so far on each of its sides. */
const mark = (x: number, y: number, { left = 5, top = 5, right = 5, bottom = 5 }: { left?: number; top?: number; right?: number; bottom?: number }) =>
  ({ at: [x, y], box: { left: x - left, top: y - top, right: x + right, bottom: y + bottom } }) as unknown as PlaceMark;
/** How much smaller a map with such ground gets for some marks: its scale and its move, to a thousandth. */
const smaller = (ground: typeof ROOM, ...marks: PlaceMark[]) => { const { scale, x, y } = roomFor(marks, ground, ROOM, ROOM); return [scale, x, y].map((value) => Number(value.toFixed(3)) + 0); };

describe('marks at the edge of a map', () => {
  it.each<[what: string, sides: Parameters<typeof mark>[2], over: boolean]>([
    ['inside it', { left: 100, bottom: 80 }, false],
    ['that only wobble over it', { left: 150.9, top: 90.9, right: 150.9, bottom: 90.9 }, false],
    ['over it at the left', { left: 152 }, true],
    ['over it at the top', { top: 92 }, true],
    ['over it at the right', { right: 152 }, true],
    ['over it at the bottom', { bottom: 92 }, true],
  ])('reach over or not, %s', (_, sides, over) => {
    expect(reachOver([mark(150, 90, {}), mark(150, 90, sides)], ROOM)).toBe(over);
  });
});

describe('how much smaller a map gets for the marks at its edge', () => {
  // The first two keep their places at the right and at the bottom of the map as far inside as they reach, but for the unit
  // that a mark may wobble. In the other direction the map stays in the middle.
  it.each<[what: string, marks: PlaceMark[], room: number[]]>([
    ['at the right', [mark(300, 90, { right: 31 })], [0.9, 0, 9]],
    ['at the bottom', [mark(150, 180, { bottom: 19 })], [0.9, 15, 0]],
    ['on both sides', [mark(0, 90, { left: 31 }), mark(300, 90, { right: 31 })], [0.8, 30, 18]],
    ['on two sides that take different room', [mark(0, 90, { left: 11 }), mark(300, 90, { right: 51 })], [0.8, 10, 18]],
    ['over and under it, more than on its sides', [mark(150, 0, { top: 37 }), mark(300, 180, { right: 16, bottom: 19 })], [0.7, 45, 36]],
    ['at places inside it, where the map gets smaller about them', [mark(290, 90, { right: 40 })], [0.9, 0, 9]],
    ['two that it has no room for together, which share what is lacking', [mark(150, 0, { top: 100 }), mark(150, 180, { bottom: 100 })], [0.333, 100, 60]],
    ['two that it has no room for together, as far as its ground stays on the drawing', [mark(150, 0, { top: 120 }), mark(150, 180, { bottom: 61 })], [0.333, 100, 89.5]],
  ])('is as much as they reach over, %s', (_, marks, room) => {
    expect(smaller(ROOM, ...marks)).toEqual(room);
  });

  // The ground lies between 40 and 140, with 40 free above it and under it.
  it.each<[what: string, marks: PlaceMark[], room: number[]]>([
    ['moved where it has room on the other side', [mark(150, 40, { top: 60 })], [1, 0, 19]],
    ['moved as far as that goes, and smaller for the rest', [mark(150, 40, { top: 91 })], [0.9, 15, 54]],
  ])('is %s', (_, marks, room) => {
    expect(smaller({ ...ROOM, top: 40, bottom: 140 }, ...marks)).toEqual(room);
  });

  it.each<[what: string, marks: PlaceMark[], room: number[]]>([
    ['is nothing for one that would reach over on the smallest map too', [mark(150, 0, { top: 130 })], [1, 0, 0]],
    ['is what the others need beside such a one', [mark(150, 0, { top: 130 }), mark(300, 90, { right: 31 })], [0.9, 0, 9]],
  ])('%s', (_, marks, room) => {
    expect(smaller(ROOM, ...marks)).toEqual(room);
  });
});
