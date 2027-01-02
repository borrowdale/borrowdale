// The shapes of lines on the drawing: what of their points they need, how far along them a point lies, and the bands round
// them with their heads.
import type { Point } from '@borrowdale/core';
import { distanceBetween, squaredDistance, towards } from './rings.js';

// Points nearer than this to the one before are left out, but for those where a line turns by more than some 10°, whose
// cosine is `TURN`.
const SMOOTH = 6;
const TURN = 0.985;
// How long the head of a band is: this much of the band's width, and `HEAD` at least.
const HEAD = 7;
const HEAD_SHARE = 1.1;
// How far a head stands out on either side of its band. A band narrower than `LEAST_NECK` has the head of one that wide.
const BARB = 3;
const LEAST_NECK = 4.5;
// Two points nearer to each other than this are one: what rounding leaves of the direction between them is all there is of it.
const ONE_POINT = 1e-6;
// A band runs round a turn of up to 120°, whose cosine this is: its corner is twice as far out there as its side. At a sharper
// one it would be further.
const FOLD = -0.5;

export const lengthOf = (points: readonly Point[]): number => points.slice(1).reduce((sum, point, i) => sum + distanceBetween(points[i]!, point), 0);

/** The points of a line that it needs to look as it does: its corners, and others some way apart. */
export function smoothed(points: readonly Point[]): Point[] {
  const kept: Point[] = [];
  points.forEach((point, i) => {
    const [before, after] = [points[i - 1], points[i + 1]];
    if (before === undefined || after === undefined || turns(before, point, after) || squaredDistance(kept.at(-1)!, point) >= SMOOTH * SMOOTH) kept.push(point);
  });
  return kept;
}

/** The stretches between the folds of a line, where it turns by more than 120°: no band runs round so sharp a corner. */
export function betweenFolds(points: readonly Point[]): Point[][] {
  const parts: Point[][] = [[]];
  points.forEach((point, i) => {
    parts.at(-1)!.push(point);
    const [before, after] = [points[i - 1], points[i + 1]];
    if (before && after && cosineAt(before, point, after) < FOLD) parts.push([point]);
  });
  return parts;
}

/**
 * A line without the corners that a band so wide has no room to go round. It begins and ends where the line does, and of two
 * corners too near to each other the sharper stays. One that ends less than half a head from its start, as there and back to a
 * place near by, goes on leading away from both: where nothing that is left does, the point furthest from them stays.
 */
export function withRoom(points: readonly Point[], width: number): Point[] {
  const kept: Point[] = [];
  // How far along the line each of them lies.
  const along: number[] = [];
  const corners: { at: number; room: number }[] = [];
  const waiting = [...points].reverse();
  // Takes back the points from `at` on, and gives some of them anew: the corner before them may turn otherwise now.
  const again = (at: number, ...those: Point[]): void => {
    kept.length = along.length = at;
    while (corners.length > 0 && corners.at(-1)!.at >= at - 1) corners.pop();
    waiting.push(...those.reverse());
  };
  for (let point = waiting.pop(); point; point = waiting.pop()) {
    along.push(kept.length === 0 ? 0 : along.at(-1)! + distanceBetween(kept.at(-1)!, point));
    kept.push(point);
    const at = kept.length - 2;
    const room = at > 0 ? roomAt(kept[at - 1]!, kept[at]!, point, width) : 0;
    const last = corners.at(-1);
    if (room > 0 && along[at]! - (last ? along[last.at]! : 0) < Math.max(room, last?.room ?? 0)) {
      if (last && last.room < room) again(last.at, kept[at]!, point);
      else again(last ? last.at + 1 : 1, point);
      continue;
    }
    if (room > 0) corners.push({ at, room });
    const corner = corners.at(-1);
    if (corner && waiting.length === 0 && along.at(-1)! - along[corner.at]! < corner.room) again(corner.at, point);
  }
  const [first, last] = [points[0]!, points.at(-1)!];
  // A point leads away where it is further from both ends than they are from each other.
  const apart = distanceBetween(first, last);
  const nearer = (point: Point): number => Math.min(distanceBetween(first, point), distanceBetween(point, last));
  if (apart >= headLength(width) / 2 || kept.some((point) => nearer(point) > apart)) return kept;
  const furthest = points.reduce((found, point) => (nearer(point) > nearer(found) ? point : found), last);
  return nearer(furthest) > apart ? [first, furthest, last] : kept;
}

/**
 * How much of its line a band needs on either side of a corner, and 0 where there is none. The inner side of the band takes
 * twice that from the line: with less than half of it, much of the band's width is missing there. What begins or ends at a fold
 * needs half the length of a head, or it is a bar across the band.
 */
function roomAt(before: Point, point: Point, after: Point, width: number): number {
  const cosine = cosineAt(before, point, after);
  if (cosine >= TURN) return 0;
  return cosine < FOLD ? headLength(width) / 2 : (width / 4) * Math.sqrt((1 - cosine) / (1 + cosine));
}

/** Whether a line turns at `point` by more than some 10°. */
const turns = (before: Point, point: Point, after: Point): boolean => cosineAt(before, point, after) < TURN;

/** The cosine of the angle by which a line turns at `point`: 1 where it runs straight on, and -1 where it turns back. */
function cosineAt(before: Point, point: Point, after: Point): number {
  const [[ux, uy], [vx, vy]] = [towards(before, point), towards(point, after)];
  return ux * vx + uy * vy;
}

/**
 * The point so far back along a line from its end, or its first where it is not that long, and how many points come before
 * it: one that it lies on does not.
 */
export function backFrom(points: readonly Point[], length: number): { point: Point; before: number } {
  let left = length;
  for (let i = points.length - 1; i > 0; i--) {
    const [b, a] = [points[i]!, points[i - 1]!];
    const step = distanceBetween(a, b);
    if (step >= left) return { point: [b[0] + ((a[0] - b[0]) * left) / step, b[1] + ((a[1] - b[1]) * left) / step], before: step - left < ONE_POINT ? i - 1 : i };
    left -= step;
  }
  return { point: points[0]!, before: 0 };
}

/** How long the head of a band so wide is, where its line is long enough. */
export const headLength = (width: number): number => Math.max(HEAD, width * HEAD_SHARE);

/** The rings round a band along a line, one for each part between its folds, and round the head of the last where it has one. */
export const bandsAlong = (points: readonly Point[], width: number, headed: boolean): Point[][] => betweenFolds(points).map((part, i, all) => {
  if (!headed || i < all.length - 1) return ringOf(sidesOf(part, width / 2));
  const { tip, barbs, neck, before } = headOf(points, width);
  const [right, left] = before === 0 ? [[], []] : sidesOf([...part.slice(0, before), neck], width / 2);
  return [...right, barbs[0], tip, barbs[1], ...left.reverse()];
});

/**
 * The head at the end of a line so wide, `long` units long but at most half as long as the line, or as all that comes after its
 * last fold: its tip, its corners to the right and to the left, and where it begins, with how many points come before that,
 * from the last fold on.
 */
export function headOf(points: readonly Point[], width: number, long = headLength(width)): { tip: Point; barbs: [right: Point, left: Point]; neck: Point; before: number } {
  const parts = betweenFolds(points);
  const last = parts.at(-1)!;
  const tip = last.at(-1)!;
  const { point: neck, before } = backFrom(last, Math.min(lengthOf(last) / (parts.length === 1 ? 2 : 1), long));
  const [[ux, uy], barb] = [towards(neck, tip), Math.max(width, LEAST_NECK) / 2 + BARB];
  return { tip, barbs: [[neck[0] - uy * barb, neck[1] + ux * barb], [neck[0] + uy * barb, neck[1] - ux * barb]], neck, before };
}

const ringOf = ([right, left]: [Point[], Point[]]): Point[] => [...right, ...left.reverse()];

/** The two lines so far to the right and to the left of a line without folds. */
function sidesOf(points: readonly Point[], half: number): [Point[], Point[]] {
  const right: Point[] = [];
  const left: Point[] = [];
  points.forEach((point, i) => {
    const into = i === 0 ? towards(point, points[1]!) : towards(points[i - 1]!, point);
    const out = i === points.length - 1 ? into : towards(point, points[i + 1]!);
    // Half way between the two directions, a side is further out than along either.
    const [mx, my] = [into[0] + out[0], into[1] + out[1]];
    const size = Math.sqrt(mx * mx + my * my);
    const [ux, uy] = [mx / size, my / size];
    const reach = (half * 2) / size;
    right.push([point[0] - uy * reach, point[1] + ux * reach]);
    left.push([point[0] + uy * reach, point[1] - ux * reach]);
  });
  return [right, left];
}
