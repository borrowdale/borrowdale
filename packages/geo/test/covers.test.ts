import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { coversOf } from '../src/covers.js';
import type { Rings } from '../src/rings.js';

const ring = (left: number, top: number, right: number, bottom: number): Point[] => [[left, top], [right, top], [right, bottom], [left, bottom]];
const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const ALL = box(0, 0, 100, 100);
const LAWN: Rings[] = [[ring(0, 0, 100, 100)]];
/** Whether a box on the lawn is covered by what is drawn after it. */
const onLawn = (...later: Rings[][]) => coversOf([LAWN, ...later])(0)(ALL);
/** A ring with each edge cut into so many. */
const inDetail = (points: Point[], parts: number): Point[] => points.flatMap(([x, y], i) => {
  const [u, v] = points[(i + 1) % points.length]!;
  return Array.from({ length: parts }, (_, k): Point => [x + ((u - x) * k) / parts, y + ((v - y) * k) / parts]);
});
// A frame round the lawn, of 100,004 places: as many edges are tried for a box within it.
const FRAME: Rings[] = [[ring(0, 0, 100, 100), inDetail(ring(5, 5, 95, 95), 25_000)]];
/** Tries a box within the frame `times` times for the lawn, and as often for a region drawn between the two. */
const trying = (times: number) => () => {
  const covers = coversOf([LAWN, [[ring(200, 0, 300, 100)]], FRAME]);
  return [0, 1].map((nth) => Array.from({ length: times }, () => covers(nth)(ALL)(box(40, 45, 60, 55))).some(Boolean));
};

describe('what covers a region', () => {
  const pond = onLawn([[ring(20, 40, 80, 60)]]);

  it.each([
    ['one across its edge', box(10, 45, 30, 55), true],
    ['one within it', box(40, 45, 60, 55), true],
    ['one round it', box(10, 30, 90, 70), true],
    ['one a corner of which lies on it', box(75, 55, 95, 75), true],
    ['one beside it', box(5, 45, 15, 55), false],
    ['one that touches its left side', box(5, 45, 20, 55), false],
    ['one that touches its right side', box(80, 45, 95, 55), false],
    ['one that touches it from above', box(40, 30, 60, 40), false],
    ['one that touches it from below', box(40, 60, 60, 70), false],
  ])('is an area on a box: %s', (_, label, expected) => {
    expect(pond(label)).toBe(expected);
  });

  // On a box from 40 to 60 both ways. The box round each of these areas shares ground with it.
  it.each<[string, Point[], boolean]>([
    ['that cuts a corner off it', [[30, 55], [55, 30], [30, 30]], true],
    ['that runs across it, with no corner inside', [[30, 48], [70, 52], [70, 54], [30, 50]], true],
    ['that lies inside it, off its middle', [[54, 54], [57, 54], [55, 57]], true],
    ['that passes a corner by', [[30, 49], [49, 30], [30, 30]], false],
    ['whose edge runs through a corner, and no farther', [[30, 50], [50, 30], [30, 30]], false],
  ])('is an area at a slant %s', (_, area, expected) => {
    expect(onLawn([[area]])(box(40, 40, 60, 60))).toBe(expected);
  });

  it('is each area of a region of several, and each part of an area', () => {
    const areas = onLawn([[ring(0, 0, 5, 5)], [ring(20, 40, 80, 60)]]);
    const parts = onLawn([[ring(0, 0, 5, 5), ring(20, 40, 80, 60)]]);

    expect([areas(box(1, 1, 4, 4)), areas(box(40, 45, 60, 55)), areas(box(40, 70, 60, 80))]).toEqual([true, true, false]);
    expect([parts(box(1, 1, 4, 4)), parts(box(40, 45, 60, 55)), parts(box(40, 70, 60, 80))]).toEqual([true, true, false]);
  });

  it('is no hole of one', () => {
    const moat = onLawn([[ring(10, 10, 90, 90), ring(30, 30, 70, 70)]]);

    expect([moat(box(40, 45, 60, 55)), moat(box(12, 45, 28, 55)), moat(box(20, 45, 40, 55))]).toEqual([false, true, true]);
  });

  it('is drawn later', () => {
    const covers = coversOf([LAWN, [[ring(20, 40, 80, 60)]], [[ring(40, 45, 60, 55)]]]);

    expect(covers(0)(ALL)(box(25, 45, 35, 55))).toBe(true);
    expect(covers(1)(ALL)(box(25, 45, 35, 55))).toBe(false);
    expect(covers(1)(ALL)(box(45, 48, 55, 52))).toBe(true);
    expect(covers(2)(ALL)(box(45, 48, 55, 52))).toBe(false);
  });

  // 140 times is within the limit for one region, and past it for both.
  it('is looked for among so many edges in all, and no more', { timeout: 20_000 }, () => {
    expect(trying(80)()).toEqual([false, false]);
    expect(trying(140)).toThrow('Drawing too complex (more than 20000000 edges tried to find room for labels)');
  });

  it('is nothing where nothing is drawn later', () => {
    expect(onLawn()(box(40, 45, 60, 55))).toBe(false);
    expect(onLawn([])(box(40, 45, 60, 55))).toBe(false);
  });
});
