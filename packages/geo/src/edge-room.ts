// The room beside a map for marks that reach over its edge.
import type { PlaceMark } from './place-marks.js';
import type { Frame } from './shapes.js';

/** How a map is drawn smaller: all of it times `scale`, then moved by `x` and `y`. */
export interface Smaller {
  scale: number;
  x: number;
  y: number;
}
export const AS_LARGE: Smaller = { scale: 1, x: 0, y: 0 };

// How far a mark may reach over, as its wobble does.
const SLACK = 1;
// As small as a map gets for its marks.
const LEAST = 1 / 3;
// How often what lies between that and all of it is halved: to less than a thousandth of a unit on the largest drawing.
const HALVINGS = 30;

/** Whether one of `marks` reaches over the edge of `rest`. */
export const reachOver = (marks: readonly PlaceMark[], rest: Frame): boolean => marks.some(({ box }) =>
  box.left < rest.left - SLACK || box.top < rest.top - SLACK || box.right > rest.right + SLACK || box.bottom > rest.bottom + SLACK);

/**
 * How much smaller a map is to be drawn, or where to, for its `marks`, which keep their size, to lie inside `rest`. Its
 * `ground` stays inside `frame`. It gets smaller as a whole, so that it shows what it did: with less room on one side it
 * would show other places. A mark that would reach over on the smallest map too is not reckoned with.
 */
export function roomFor(marks: readonly PlaceMark[], ground: Frame, frame: Frame, rest: Frame): Smaller {
  const directionsOf = (some: readonly PlaceMark[]): [across: Direction, down: Direction] => [
    { ground: [ground.left, ground.right], frame: [frame.left, frame.right], rest: [rest.left, rest.right], marks: some.map(({ at: [x], box }) => ({ at: x, before: x - box.left, after: box.right - x })) },
    { ground: [ground.top, ground.bottom], frame: [frame.top, frame.bottom], rest: [rest.top, rest.bottom], marks: some.map(({ at: [, y], box }) => ({ at: y, before: y - box.top, after: box.bottom - y })) },
  ];
  const fits = (scale: number, directions: readonly Direction[]): boolean => directions.every((direction) => isAny(movesAt(scale, direction)));
  const directions = directionsOf(marks.filter((mark) => fits(LEAST, directionsOf([mark]))));
  let [scale, tooLarge] = fits(1, directions) ? [1, 1] : [LEAST, 1];
  for (let i = 0; scale < 1 && i < HALVINGS; i++) {
    const middle = (scale + tooLarge) / 2;
    if (fits(middle, directions)) scale = middle;
    else tooLarge = middle;
  }
  const [x, y] = directions.map((direction) => moveAt(scale, direction)) as [number, number];
  return { scale, x, y };
}

type Span = readonly [from: number, to: number];

/** A map in one direction: its ground and what that stays inside, and how far its marks reach before and after their places and what they stay inside. */
interface Direction {
  ground: Span;
  frame: Span;
  marks: readonly { at: number; before: number; after: number }[];
  rest: Span;
}

/** From where to where a map so much smaller can be moved: the first is past the second where it cannot lie anywhere. */
function movesAt(scale: number, { ground, frame, marks, rest }: Direction): Span {
  let [from, to] = [frame[0] - scale * ground[0], frame[1] - scale * ground[1]];
  for (const { at, before, after } of marks) {
    from = Math.max(from, rest[0] - SLACK + before - scale * at);
    to = Math.min(to, rest[1] + SLACK - after - scale * at);
  }
  return [from, to];
}

const isAny = ([from, to]: Span): boolean => from <= to;
const middleOf = ([from, to]: Span): number => (from + to) / 2;
const nearestIn = ([from, to]: Span, wanted: number): number => Math.min(Math.max(wanted, from), to);

/**
 * How far a map so much smaller is moved: about the middle of its ground, or as near to that as its marks allow. Where
 * these have no room together even so, both sides share what is lacking. As each of them would have room alone, the ground
 * stays inside the frame.
 */
function moveAt(scale: number, direction: Direction): number {
  const moves = movesAt(scale, direction);
  return isAny(moves) ? nearestIn(moves, (1 - scale) * middleOf(direction.ground)) : middleOf(moves);
}

/** A part of the drawing as a map drawn smaller has it. */
export const drawnSmaller = ({ left, top, right, bottom }: Frame, { scale, x, y }: Smaller): Frame =>
  ({ left: scale * left + x, top: scale * top + y, right: scale * right + x, bottom: scale * bottom + y });

/** What two frames share. */
export const common = (a: Frame, b: Frame): Frame =>
  ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

export const sameFrame = (a: Frame, b: Frame): boolean => (['left', 'top', 'right', 'bottom'] as const).every((side) => a[side] === b[side]);
