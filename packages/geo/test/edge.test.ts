import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import { edgeAlong } from '../src/edge.js';
import { TAU } from '../src/math.js';

const FRAME = { left: 0, top: 0, right: 100, bottom: 100 };
const DIAMOND: Point[] = [[50, 0], [100, 50], [50, 100], [0, 50]];
const TURNED = [...DIAMOND].reverse();
// Its bottom side bends in to the middle.
const BENT: Point[] = [[0, 0], [100, 0], [100, 100], [50, 50], [0, 100]];
// The left and the right end of the frame, with a gap between them.
const IN_TWO: Point[][] = [[[0, 0], [30, 0], [30, 100], [0, 100]], [[70, 0], [100, 0], [100, 100], [70, 100]]];
const box = (left: number, top: number, right: number, bottom: number): Point[] => [[left, top], [right, top], [right, bottom], [left, bottom]];
/** The corners of a ring in the order of their numbers, whichever comes first. */
const corners = (ring: readonly Point[]) => [...ring].sort(([a, b], [c, d]) => a - c || b - d);

/** Points on a circle about the middle of the frame. */
const around = (points: number, radius: number): Point[] => Array.from({ length: points }, (_, i) => [50 + radius * cos((i * TAU) / points), 50 + radius * sin((i * TAU) / points)]);

/** How often each of 100 corners of a line is held against one of the 360 sides of an edge. */
function readsOfEach(): number {
  let reads = 0;
  const counted = around(100, 30).map((point) => new Proxy(point, { get: (whole, key) => { reads += key === '0' ? 1 : 0; return Reflect.get(whole, key) as unknown; } }));
  edgeAlong([around(360, 45)], FRAME).line({ points: counted, closed: false });
  return reads / 100;
}

describe('cutting at an edge', () => {
  it.each<[what: string, edge: Point[][], ring: Point[], kept: Point[]]>([
    ['leaves what lies inside', [DIAMOND], box(40, 40, 60, 60), box(40, 40, 60, 60)],
    ['leaves nothing of what lies outside', [DIAMOND], box(0, 0, 10, 10), []],
    ['cuts what crosses it', [DIAMOND], box(0, 40, 50, 60), [[0, 50], [10, 40], [50, 40], [50, 60], [10, 60]]],
    ['cuts at an edge that runs the other way', [TURNED], box(0, 40, 50, 60), [[0, 50], [10, 40], [50, 40], [50, 60], [10, 60]]],
    ['cuts at the frame where there is no edge', [], box(-10, 10, 20, 20), box(0, 10, 20, 20)],
    ['cuts at the frame where the edge bends inwards', [BENT], box(40, 60, 60, 120), box(40, 60, 60, 100)],
    ['cuts at the frame where the edge is in two pieces', IN_TWO, box(80, 90, 90, 120), box(80, 90, 90, 100)],
  ])('%s', (_, edge, ring, kept) => {
    expect(corners(edgeAlong(edge, FRAME).ring(ring))).toEqual(corners(kept));
  });
});

describe('cutting a line at an edge', () => {
  const ROUND = box(20, -10, 40, 20);

  it.each<[what: string, edge: Point[][], line: Point[], closed: boolean, kept: { points: Point[]; closed: boolean }[]]>([
    ['leaves one that lies inside open', [DIAMOND], [[40, 40], [60, 60]], false, [{ points: [[40, 40], [60, 60]], closed: false }]],
    ['leaves one that lies inside closed', [DIAMOND], box(40, 40, 60, 60), true, [{ points: box(40, 40, 60, 60), closed: true }]],
    ['leaves nothing of one that lies outside', [DIAMOND], [[0, 0], [10, 0]], false, []],
    ['leaves nothing of one that runs away from it', [], [[110, 50], [120, 50]], false, []],
    ['leaves nothing of one that only touches it', [], [[-10, 0], [0, 0], [-10, 10]], false, []],
    ['leaves two stretches of one that runs out and back', [], [[90, 10], [110, 10], [110, 30], [90, 30]], false, [{ points: [[90, 10], [100, 10]], closed: false }, { points: [[100, 30], [90, 30]], closed: false }]],
    ['opens one that crosses it, with nothing along the edge', [], ROUND, true, [{ points: [[40, 0], [40, 20], [20, 20], [20, 0]], closed: false }]],
    ['opens it alike wherever its list begins', [], [...ROUND.slice(2), ...ROUND.slice(0, 2)], true, [{ points: [[40, 0], [40, 20], [20, 20], [20, 0]], closed: false }]],
    ['cuts at every side in turn', [], [[-10, 50], [110, 50]], false, [{ points: [[0, 50], [100, 50]], closed: false }]],
    ['cuts one that goes out at a corner of its own', [], [[50, 50], [100, 50], [120, 60]], false, [{ points: [[50, 50], [100, 50]], closed: false }]],
    ['cuts one that comes in at a corner of its own', [DIAMOND], [[0, 25], [25, 25], [50, 50]], false, [{ points: [[25, 25], [50, 50]], closed: false }]],
    ['leaves nothing of one that starts on it and goes out', [], [[100, 50], [120, 50], [120, 60]], false, []],
    ['opens a closed one that goes out at a corner of its own', [], [[50, 100], [50, 120], [70, 120], [70, 50]], true, [{ points: [[70, 100], [70, 50], [50, 100]], closed: false }]],
    ['leaves nothing of one that passes a corner of it', [], [[90, -10], [110, 10]], false, []],
  ])('%s', (_, edge, line, closed, kept) => {
    expect(edgeAlong(edge, FRAME).line({ points: line, closed })).toEqual(kept);
  });

  // Each is the end of one step and the start of the next.
  it('holds each corner against every side once', () => {
    expect(readsOfEach()).toBeGreaterThan(350);
    expect(readsOfEach()).toBeLessThan(400);
  });
});

describe('an edge', () => {
  it.each<[what: string, outline: Point[][], ofGlobe: boolean]>([
    ['of the globe where that bends outwards', [DIAMOND], true],
    ['of the globe where that runs the other way', [TURNED], true],
    ['of the drawing where there is no globe', [], false],
    ['of the drawing where that of the globe bends inwards', [BENT], false],
  ])('is that %s', (_, outline, ofGlobe) => {
    expect(edgeAlong(outline, FRAME).ofGlobe).toBe(ofGlobe);
  });
});
