import { polygonArea } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { describe, expect, it } from 'vitest';
import { clipPolygon } from '../src/clip.js';
import { clipRectangle } from '../src/clip-rectangle.js';
import { extentOf, isWithin, type Rings } from '../src/rings.js';
import { resized } from '../src/sizes.js';
import { near } from './support/layout.js';

const box = (left: number, top: number, right: number, bottom: number): Point[] => [[left, top], [right, top], [right, bottom], [left, bottom]];
type Given = [size: number, ...areas: Rings[]];
const listed = (regions: readonly Given[]) => new Map(regions.map(([size, ...areas], i) => [i, { areas, size }]));
/** Regions by their place in a list, each with its areas and its size, all of them in view. */
const sized = (...regions: Given[]) => resized(listed(regions), (rings) => rings);
/** The same, of which the first `right` units across and `bottom` units down are in view. */
const seenTo = (right: number, bottom: number, ...regions: Given[]) => resized(listed(regions), (rings) => clipPolygon(clipRectangle({ left: 0, top: 0, right, bottom }), rings));
const DENSEST: Given = [1e9, [box(900, 900, 901, 901)]];
/** The outlines of the first region of a map, whose other region is as dense as can be. */
const first = (size: number, ...areas: Rings[]) => sized([size, ...areas], DENSEST).get(0)!;
const areaOf = (rings: Rings) => Math.abs(rings.reduce((sum, ring) => sum + polygonArea(ring), 0));
const middleOf = (rings: Rings) => { const { left, top, right, bottom } = extentOf(rings); return [(left + right) / 2, (top + bottom) / 2]; };
/** What an area keeps on itself: of the places of its shrunk outline, those inside it. */
const kept = (before: Rings, after: Rings) => after[0]!.filter((place) => isWithin(before, place)).length;

/** A long region at a tenth of its width and its height, of which so much is in view from the left. */
const longTo = (right: number) => seenTo(right, 200, [1e12, [box(0, 0, 1000, 100)]], DENSEST).get(0)![0]!;
/** The same ring with each edge cut into so many. */
const inDetail = (ring: readonly Point[], parts: number): Point[] => ring.flatMap(([x, y], i) => {
  const [u, v] = ring[(i + 1) % ring.length]!;
  return Array.from({ length: parts }, (_, k): Point => [x + ((u - x) * k) / parts, y + ((v - y) * k) / parts]);
});

const SQUARE = [box(0, 0, 10, 10)];
/** A ring that starts at another of its corners. */
const from = (corner: number, ring: readonly Point[]): Point[] => [...ring.slice(corner), ...ring.slice(0, corner)];
// A bay open to the left, whose centre of mass lies in it.
const BAY: Point[] = [[0, 0], [30, 0], [30, 30], [0, 30], [0, 26], [26, 26], [26, 4], [0, 4]];
// An outline open to the top, and one that comes round it from the left and hangs down into it.
const OPEN_BAY: Point[] = [[0, 0], [5, 0], [5, 80], [25, 80], [25, 0], [30, 0], [30, 90], [0, 90]];
const HOOK: Point[] = [[-20, -20], [20, -20], [20, 60], [10, 60], [10, -10], [-10, -10], [-10, 90], [-20, 90]];
// 20 regions of some 5,000 places each: as many as a map may have, of a shape that has 8 without the detail.
const DETAILED = Array.from({ length: 20 }, (): Given => [3e8, [inDetail(BAY, 620)]]);
// 500 regions of 200 places each, of the same shape, and as many far to the right of it.
const MANY = Array.from({ length: 500 }, (): Given => [3e8, [inDetail(BAY, 25)]]);
const MANY_ASIDE = Array.from({ length: 500 }, (): Given => [3e8, [inDetail(BAY.map(([x, y]): Point => [x + 200, y]), 25)]]);
/** `count` outlines, each inside the one before. */
const nested = (count: number): Rings => Array.from({ length: count }, (_, i) => box(i / count, i / count, 1000 - i / count, 1000 - i / count));
/** `count` outlines beside one another, in rows of so many. */
const besides = (count: number, row: number): Rings => Array.from({ length: count }, (_, i) => box(3 * (i % row), 3 * Math.floor(i / row), 3 * (i % row) + 2, 3 * Math.floor(i / row) + 2));
/** How often the places of a large outline are read, of which so many slivers are in view beside it. */
const readsBeside = (slivers: number): number => {
  let reads = 0;
  const outline = inDetail(box(-1100, 0, -100, 1000), 100);
  const counted = new Proxy(outline, { get: (ring, key) => { reads += /^\d+$/.test(String(key)) ? 1 : 0; return Reflect.get(ring, key); } });
  resized(listed([[1, [outline]], DENSEST]), (rings) => (rings[0] === outline ? [counted, ...besides(slivers, 100)] : rings));
  return reads;
};

describe('regions drawn by size', () => {
  it('have areas in proportion to their sizes, the densest its own', () => {
    const shrunk = sized([100, [box(0, 0, 10, 10)]], [50, [box(20, 0, 30, 10)]], [100, [box(40, 0, 60, 20)]]);

    expect(shrunk.get(0)).toEqual([[box(0, 0, 10, 10)]]);
    expect(areaOf(shrunk.get(1)![0]!)).toBeCloseTo(50, 9);
    expect(areaOf(shrunk.get(2)![0]!)).toBeCloseTo(100, 9);
  });

  it('stay where they are, about their centre', () => {
    expect(middleOf(first(1, SQUARE)[0]!)).toEqual([expect.closeTo(5, 9), expect.closeTo(5, 9)]);
  });

  it('shrink about a point inside them where their centre is not', () => {
    const [bay] = first(3e8, [BAY]);

    // In the bar at its right, and of the points there the one nearest to the centre, halfway down.
    expect(middleOf(bay!)).toEqual([expect.closeTo(27, 0), expect.closeTo(15, 0)]);
    expect(kept([BAY], bay!)).toBe(8);
    // At a larger size none keeps all of it, and of the best the upper one comes first.
    expect(middleOf(first(3e10, [BAY])[0]!)[1]).toBeLessThan(15);
  });

  it('shrink about much the same point on a map of more detail', () => {
    expect(middleOf(sized(...DETAILED, DENSEST).get(0)![0]!)).toEqual(near(middleOf(first(3e8, [BAY])[0]!), 0));
  });

  // The edge of the drawing can cut one outline into thousands. Measuring the largest again for each took 11 s on a map of 4 MB.
  it('measure an outline once, however many are in view', () => {
    expect(readsBeside(4)).toBeGreaterThan(400);
    expect(readsBeside(400)).toBe(readsBeside(4));
  });

  // 100,000 places are the most a map may have, and each place tried is held against them.
  it('are searched less finely where a map has many places', () => {
    const [across, down] = middleOf(sized(...MANY, DENSEST).get(0)![0]!);

    expect(across).toBeLessThan(5);
    expect(down).toBeLessThan(5);
  });

  it('are searched as finely as alone where the many places are out of view', () => {
    expect(seenTo(100, 100, [3e8, [BAY]], ...MANY_ASIDE, DENSEST).get(0)).toEqual(seenTo(100, 100, [3e8, [BAY]], DENSEST).get(0));
  });

  it('count the holes in them as none of their area, and shrink them along', () => {
    const [ring] = first(1e9, [box(0, 0, 10, 10), box(2, 2, 8, 8)]);
    const [outer, hole] = ring!;

    // 64 of 100 square units at a density of a billion: at the full size of the other region, 1 square unit.
    expect(Math.abs(polygonArea(outer!)) - Math.abs(polygonArea(hole!))).toBeCloseTo(1, 9);
    expect(Math.abs(polygonArea(hole!)) / Math.abs(polygonArea(outer!))).toBeCloseTo(0.36, 9);
    expect(middleOf([hole!])).toEqual(near(middleOf([outer!]), 9));
  });

  it.each([
    ['a hole that touches the outline at a corner', [box(0, 0, 10, 10), [[10, 10], [4, 8], [8, 4]] as Point[]], 100 - 16, 2],
    ['a hole before its outline', [box(2, 2, 8, 8), box(0, 0, 10, 10)], 64, 2],
    ['a hole along the left side of its outline', [box(0, 2, 5, 8), box(0, 0, 10, 10)], 70, 2],
    ['a hole to the right of where another outline starts', [box(0, 0, 10, 10), box(1, 20, 50, 30), box(2, 2, 8, 8)], 64 + 490, 3],
    ['a hole that turns the same way as its outline or the other', [box(0, 0, 10, 10), box(2, 2, 8, 8).reverse()], 64, 2],
    ['an island in a hole', [box(0, 0, 10, 10), box(2, 2, 8, 8), box(4, 4, 6, 6)], 68, 3],
    ['an outline that hooks down into the bay of another', [HOOK, OPEN_BAY], 2100 + 1100, 2],
    ['a line that encloses nothing', [box(0, 0, 10, 10), [[2, 2], [3, 3]] as Point[]], 100, 1],
  ])('measure %s', (_, area, expected, outlines) => {
    const both = sized([expected, area], [1, [box(90, 0, 100, 10)]]);

    expect(both.get(0)!.flat()).toHaveLength(outlines);
    expect(areaOf(both.get(1)![0]!)).toBeCloseTo(1, 9);
  });

  // Whichever corner an outline starts at: on the wall it shares with the other, or away from it.
  describe.each([0, 1, 2, 3])('starting at corner %d', (corner) => {
    it.each([
      ['right of', box(10, 0, 20, 10)],
      ['below', box(0, 10, 10, 20)],
      ['below, and longer than', box(0, 10, 40, 20)],
      ['in the middle of', box(10, 4, 20, 6)],
    ])('are apart where one lies %s the other and shares its wall', (_, ring) => {
      const area = 100 + areaOf([ring]);

      expect(first(1, [box(0, 0, 10, 10), from(corner, ring)])).toHaveLength(2);
      expect(first(1, [from(corner, ring), box(0, 0, 10, 10)])).toHaveLength(2);
      expect(areaOf(sized([area, [box(0, 0, 10, 10), from(corner, ring)]], [1, SQUARE]).get(1)![0]!)).toBeCloseTo(1, 9);
    });

    it.each([
      ['left', box(0, 2, 5, 8)],
      ['right', box(5, 2, 10, 8)],
      ['upper', box(2, 0, 8, 5)],
      ['lower', box(2, 5, 8, 10)],
      ['left, upper and right', box(0, 0, 10, 3)],
    ])('have a hole along the %s wall', (_, hole) => {
      const area = 100 - areaOf([hole]);

      expect(first(1, [box(0, 0, 10, 10), from(corner, hole)])).toHaveLength(1);
      expect(first(1, [from(corner, hole), box(0, 0, 10, 10)])).toHaveLength(1);
      expect(areaOf(sized([area, [from(corner, hole), box(0, 0, 10, 10)]], [1, SQUARE]).get(1)![0]!)).toBeCloseTo(1, 9);
    });
  });

  it.each([
    // The wall of the second is a third of that of the first, rounded: it lies within the first by a hair.
    ['one leans on a part of the other, but for rounding', [[0, 0], [10, 0], [16, 9], [0, 9]], [[11.99, 3], [30, 3], [30, 6], [13.99, 6]]],
    ['a line runs out of one across the other and back', box(0, -20, 12, -1), [[8, -9], [5, 0], [2, 0], [2, 4], [14, 4], [14, 0], [5, 0]]],
  ] as [string, Point[], Point[]][])('are apart where %s', (_, one, other) => {
    expect(first(1, [one, other])).toHaveLength(2);
  });

  // The second is far larger than the first, and has its middle in it.
  it('shrink too where their outlines cross', () => {
    const crossed = first(1e6, [box(0, 0, 10, 10), box(5, -95, 9, 105)]);

    expect(crossed.flat(3).every(Number.isFinite)).toBe(true);
    expect(extentOf(crossed.flat()).top).toBeGreaterThan(-95);
  });

  it('shrink each part of them where it lies, those in one area too', () => {
    const apart = first(2e8, [box(0, 0, 10, 10), box(100, 0, 110, 10)]);

    expect(apart.map(middleOf)).toEqual([[expect.closeTo(5, 9), expect.closeTo(5, 9)], [expect.closeTo(105, 9), expect.closeTo(5, 9)]]);
    expect(areaOf(apart.flat())).toBeCloseTo(0.2, 9);
    expect(first(2e8, [box(0, 0, 10, 10)], [box(100, 0, 110, 10)])).toEqual(apart);
  });

  describe('partly in view', () => {
    // The left end, at 0, moves nine tenths of the way to the point the region shrinks about.
    it.each([300, 600])('shrink about the middle of the part in view, by all of their area: %d of 1,000 units', (right) => {
      expect(extentOf(longTo(right)).left).toBeCloseTo((0.9 * right) / 2, 6);
      expect(areaOf(longTo(right))).toBeCloseTo(1000, 6);
    });

    it('show as much as can be of what is wider than the part in view', () => {
      const { left, right } = extentOf(longTo(60));

      expect(left).toBeLessThan(60);
      expect(right).toBeGreaterThan(60);
      expect(left).toBeGreaterThanOrEqual(0);
    });

    // In view is a band one unit wide along two sides, between the points of any grid, and round a middle that is not in it.
    it('stay on themselves where no more than a sliver of them is in view', () => {
      const corner: Rings = [[[99, 0], [300, 0], [300, 300], [0, 300], [0, 99], [99, 99]]];

      expect(kept(corner, seenTo(100, 100, [1e10, corner], DENSEST).get(0)![0]!)).toBeGreaterThan(0);
    });

    // Two arms reach up into view from a part below it.
    it.each([
      ['right', [[0, 0], [10, 0], [10, 150], [60, 150], [60, 0], [100, 0], [100, 200], [0, 200]], 80],
      ['left', [[0, 0], [40, 0], [40, 150], [90, 150], [90, 0], [100, 0], [100, 200], [0, 200]], 20],
    ] as [string, Point[], number][])('shrink in the larger of two parts in view: the %s', (_, arms, across) => {
      expect(middleOf(seenTo(100, 100, [1e10, [arms]], DENSEST).get(0)![0]!)[0]).toBeCloseTo(across, -1);
    });

    // Its box reaches into view, and the shape does not: it bends round a corner out of view.
    it.each([1e6, 1e11, 5e11, 1e12, 3e12])('stay as they are where nothing of them is in it, at a size of %d', (size) => {
      const bent: Rings = [[[0, 150], [150, 150], [150, 0], [160, 0], [160, 160], [0, 160]]];

      expect(seenTo(100, 100, [size, bent], DENSEST).get(0)).toEqual([bent]);
    });
  });

  // It could only leave the others too small to see too.
  it.each([0.01, 0.4])('are not measured against one too small to be seen: %d units across', (side) => {
    const shrunk = sized([100, SQUARE], [100, [box(50, 50, 50 + side, 50 + side)]]);

    expect(shrunk.get(0)).toEqual([SQUARE]);
    expect(shrunk.get(1)).toEqual([[box(50, 50, 50 + side, 50 + side)]]);
  });

  it('are measured against one of half a unit across', () => {
    expect(areaOf(sized([100, SQUARE], [100, [box(50, 50, 50.5, 50.5)]]).get(0)![0]!)).toBeCloseTo(0.25, 9);
  });

  it('are left as they are where all are too small, or there are none', () => {
    expect(sized([1, [box(0, 0, 0.1, 0.1)]], [2, [box(1, 0, 1.1, 0.1)]]).get(0)).toEqual([[box(0, 0, 0.1, 0.1)]]);
    expect(sized().size).toBe(0);
  });

  it('may have 20,000 outlines in rows of 100, and not 8,000 one above the other', { timeout: 10_000 }, () => {
    expect(first(1, besides(20_000, 100))).toHaveLength(20_000);
    expect(() => first(1, besides(8_000, 1))).toThrow('Drawing too complex (more than 30000000 edges tried to tell which outlines lie inside others)');
  });

  it('may have some thousand outlines inside one another, and no more', { timeout: 10_000 }, () => {
    expect(first(1, nested(2_000))).toHaveLength(1);
    expect(() => first(1, nested(8_000))).toThrow('Drawing too complex (more than 30000000 edges tried to tell which outlines lie inside others)');
  });
});
