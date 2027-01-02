// The axes of a chart in space: x and y along the near sides of the floor, z up from its left corner, with rules on
// the floor and on the two walls behind. Labels and titles stand off the axes square to them on the page, so that
// they clear the box at every angle.
import type { Point, Shape } from '@borrowdale/core';
import { atan2 } from '@borrowdale/core/math';
import type { CheckedLinearAxis } from './check-axis.js';
import { CENTRED, type Drawing, type Extent, type SeedKey } from './drawing.js';
import { GAP, TICK } from './frame.js';
import { RADIANS } from './geometry.js';
import { boxAt, LabelRoom, overlapsTurned, turnedOverlap, type TurnedBox } from './label-room.js';
import { GRID, GRID_WIDTH, INK } from './palette.js';
import { unit } from './polyline.js';
import { scaleOf, type Scale } from './scale.js';
import type { Place, PlacedBox, Projection } from './space.js';

export type SpaceAxisKey = 'x' | 'y' | 'z';

/** Something beside the box whose size does not change with it: a place, and how far it reaches from there. */
export interface Claim extends Extent {
  /** In sides of the floor from its middle, as a projection gives it. */
  at: Point;
}

/** A label or a title, by the place on its axis it belongs to: from there it reaches as far as it claims. */
interface Beside extends Claim {
  text: string;
  /** How far its middle is from that place, in units. */
  off: Point;
  rotate: number;
}

/** A title, with the way it runs and its sides along that and across it: turned, it takes less than the upright box round it. */
type Title = Beside & Omit<TurnedBox, 'middle'>;

/** An axis as drawn: its labels measured once. */
interface SpaceGuide {
  key: SpaceAxisKey;
  axis: CheckedLinearAxis;
  scale: Scale;
  /** Its two ends, as a projection gives them. */
  ends: readonly [Point, Point];
  /** The way its ticks go on the page: on from the rules on the floor, or to the left from z. */
  out: Point;
  /** Those that have room along the axis. One that would lie on a label of another axis is left out. */
  labels: readonly Beside[];
  /** The label of every tick. Room is kept for all of them, because which of them are written depends on the room. */
  every: readonly Beside[];
  title: Title | undefined;
}

export type SpaceGuides = Record<SpaceAxisKey, SpaceGuide>;

/**
 * Which sides of the floor are behind, by where x and y are on them: 0 or 1. Seen straight on, an axis that runs across
 * has neither end behind: it is taken as if the box were turned a hair less, which puts z in front on the left.
 */
function behind({ away: { x, y } }: Projection): { x: 0 | 1; y: 0 | 1 } {
  return { x: x > 0 || (x === 0 && y < 0) ? 1 : 0, y: y > 0 || (y === 0 && x > 0) ? 1 : 0 };
}

/** The most of the room's width that a title standing level takes, so that the box keeps half of it beside two of them. */
const LEVEL_SHARE = 1 / 4;

/** The axes of the box with their labels, for a floor whose sides are `side` units long, in a room `width` wide. */
export function measureAxes(
  drawing: Drawing, projection: Projection, axes: Record<SpaceAxisKey, CheckedLinearAxis>, extents: Record<SpaceAxisKey, [number, number]>, side: number, width: number,
): SpaceGuides {
  const { at } = projection;
  const back = behind(projection);
  const near = { x: 1 - back.x, y: 1 - back.y };
  const corners: readonly Place[] = [[back.x, near.y, 0], [near.x, back.y, 0]];
  const left = at(corners[0]!)[0] < at(corners[1]!)[0] ? corners[0]! : corners[1]!;
  // Standing level, the titles of x and y are half the width of the box apart, so at most that wide they clear each other.
  const most = Math.min((side * Math.abs(at(corners[0]!)[0] - at(corners[1]!)[0])) / 2 - GAP, width * LEVEL_SHARE);
  const measure = (key: SpaceAxisKey, start: Place, end: Place, out: Point): SpaceGuide =>
    measureAxis(drawing, { key, axis: axes[key], ends: [at(start), at(end)], out }, extents[key], side, most);
  return {
    x: measure('x', [0, near.y, 0], [1, near.y, 0], unit(at([0, back.y, 0]), at([0, near.y, 0]))),
    y: measure('y', [near.x, 0, 0], [near.x, 1, 0], unit(at([back.x, 0, 0]), at([near.x, 0, 0]))),
    z: measure('z', left, [left[0], left[1], 1], [-1, 0]),
  };
}

/** An axis with its ticks and labels for its length, and its title no wider than `most` where that stands level. */
function measureAxis(
  drawing: Drawing, guide: Pick<SpaceGuide, 'key' | 'axis' | 'ends' | 'out'>, extent: [number, number], side: number, most: number,
): SpaceGuide {
  const { axis, out, ends: [start, end] } = guide;
  const [dx, dy] = [end[0] - start[0], end[1] - start[1]];
  const length = side * Math.sqrt(dx * dx + dy * dy);
  const scale = scaleOf(axis, extent, Math.max(1, length));
  if (axis.hidden) return { ...guide, scale, labels: [], every: [], title: undefined };
  const along = unit(start, end);
  // Square to the axis, to the side its ticks are on.
  const square: Point = along[0] * out[1] - along[1] * out[0] > 0 ? [-along[1], along[0]] : [along[1], -along[0]];
  const line = drawing.lineHeight();
  const [across, down] = [Math.abs(square[0]), Math.abs(square[1])];
  /** How far a box reaches from its middle, square to the axis. */
  const depthOf = ({ left, right, up, down: below }: Extent): number => (across * (left + right) + down * (up + below)) / 2;
  const beside = (text: string, share: number, off: Point, { left, right, up, down: below }: Extent, rotate = 0): Beside => ({
    text, at: [start[0] + share * dx, start[1] + share * dy], off, rotate, left: left - off[0], right: right + off[0], up: up - off[1], down: below + off[1],
  });

  const sizes = scale.labels.map((label) => drawing.extent(label, CENTRED));
  const widest = Math.max(0, ...sizes.map(({ left, right }) => left + right));
  // Two labels are apart once they are a label's width apart across the page, or a line apart down it.
  const room = Math.min((widest + GAP) / Math.abs(along[0]), (line + GAP / 2) / Math.abs(along[1]));
  const tickDepth = TICK * (out[0] * square[0] + out[1] * square[1]);
  const every = scale.ticks.map((tick, i): Beside => {
    const distance = GAP + depthOf(sizes[i]!);
    return beside(scale.labels[i]!, scale.fraction(tick), [square[0] * distance + out[0] * TICK, square[1] * distance + out[1] * TICK], sizes[i]!);
  });
  const labels = scale.labelled(room, (value) => scale.fraction(value) * length).map((i) => every[i]!);
  const reach = Math.max(tickDepth, ...sizes.map((size) => tickDepth + GAP + 2 * depthOf(size)));
  if (axis.title === undefined) return { ...guide, scale, labels, every, title: undefined };
  // Along its axis where all of it fits there, else level beside the labels, as on an axis that leads away.
  const fitsAlong = drawing.width(axis.title) <= length;
  const text = fitsAlong ? axis.title : drawing.fit(axis.title, most, `${axis.path}.title`);
  const rotate = fitsAlong ? readable(atan2(along[1], along[0]) / RADIANS) : 0;
  const size = drawing.extent(text, { ...CENTRED, rotate });
  const distance = reach + GAP + (fitsAlong ? line / 2 : depthOf(size));
  const title: Title = { ...beside(text, 0.5, [square[0] * distance, square[1] * distance], size, rotate), way: fitsAlong ? along : [1, 0], length: drawing.width(text), height: line };
  return { ...guide, scale, labels, every, title };
}

/** An angle from -180 to 180 turned half round where text at it would stand on its head; straight up, text reads upwards. */
function readable(degrees: number): number {
  if (degrees >= 90 - UPRIGHT_ROUNDING) return degrees - 180;
  return degrees < -90 - UPRIGHT_ROUNDING ? degrees + 180 : degrees;
}
// Far less than a turn that shows, and far more than the rounding of an angle.
const UPRIGHT_ROUNDING = 1e-6;

/** What the axes need room for beside the box. */
export function claimsOf(guides: SpaceGuides): Claim[] {
  return Object.values(guides).flatMap(({ every, title }) => [...every, ...(title ? [title] : [])]);
}

/** Whether the titles of x and y would lie on each other round a floor whose sides are `side` units long. They clear each other round one as large as they were measured for, or larger. */
export function titlesMeet({ x: { title: one }, y: { title: other } }: SpaceGuides, side: number): boolean {
  if (!one?.text || !other?.text) return false;
  const placed = (title: Title): TurnedBox => ({ ...title, middle: [side * title.at[0] + title.off[0], side * title.at[1] + title.off[1]] });
  return turnedOverlap(placed(one), placed(other));
}

const lineFrom = ([x1, y1]: Point, [x2, y2]: Point): Shape => ({ kind: 'line', x1, y1, x2, y2 });

/** The rules at each tick: on the floor and up a wall for x and y, and along both walls for z. */
export function drawRules(drawing: Drawing, { projection, page, guides }: PlacedBox): void {
  const back = behind(projection);
  const rulesAt: Record<SpaceAxisKey, (share: number) => readonly (readonly [part: string, from: Place, to: Place])[]> = {
    x: (share) => [['floor', [share, 0, 0], [share, 1, 0]], ['wall', [share, back.y, 0], [share, back.y, 1]]],
    y: (share) => [['floor', [0, share, 0], [1, share, 0]], ['wall', [back.x, share, 0], [back.x, share, 1]]],
    z: (share) => [['wall x', [0, back.y, share], [1, back.y, share]], ['wall y', [back.x, 0, share], [back.x, 1, share]]],
  };
  for (const { key, axis, scale } of Object.values(guides)) {
    if (axis.hidden || !axis.grid) continue;
    for (const tick of scale.ticks) {
      for (const [part, from, to] of rulesAt[key](scale.fraction(tick))) {
        drawing.push(drawing.outline(lineFrom(page(from), page(to)), { stroke: GRID, strokeWidth: GRID_WIDTH }, ['grid', key, tick, part]));
      }
    }
  }
}

/** Draws the axes, their ticks, labels and titles, over what stands in the box. */
export function drawAxes(drawing: Drawing, { onPage, guides }: PlacedBox): void {
  const shown = [guides.z, guides.x, guides.y].filter(({ axis }) => !axis.hidden);
  for (const { key, scale, every, ends: [start, end], out } of shown) {
    const ink = (from: Point, to: Point, seed: SeedKey): void => drawing.push(drawing.outline(lineFrom(from, to), { stroke: INK, strokeWidth: 1 }, seed));
    ink(onPage(start), onPage(end), ['axis', key]);
    every.forEach(({ at }, i) => {
      const [x, y] = onPage(at);
      ink([x, y], [x + out[0] * TICK, y + out[1] * TICK], ['tick', key, scale.ticks[i]!]);
    });
  }
  const middleOf = ({ at, off }: Beside): Point => {
    const [x, y] = onPage(at);
    return [x + off[0], y + off[1]];
  };
  const write = (beside: Beside): void => {
    const [x, y] = middleOf(beside);
    drawing.push(drawing.text(beside.text, { ...CENTRED, x, y, rotate: beside.rotate }));
  };
  // A title stands clear of the labels of its own axis, and has its room before those of the others: where they are long one of
  // them can lie on it, most often in large type.
  const titles = shown.flatMap(({ title }) => (title?.text ? [{ ...title, middle: middleOf(title) }] : []));
  // Where two axes meet, the labels of one can lie on the other's: the first one written stays.
  const room = new LabelRoom(drawing.lineHeight());
  const written = new Set<Beside>();
  const writeIfClear = (label: Beside): boolean => {
    const box = boxAt(label, ...onPage(label.at));
    if (written.has(label) || !room.clear(box) || titles.some((title) => overlapsTurned(box, title))) return false;
    room.add(box);
    written.add(label);
    write(label);
    return true;
  };
  // One label of each axis first, the one in the middle where that is clear, as an axis could be left without any else. The
  // axis with the fewest has the least choice, and goes first.
  const fromMiddle = (labels: readonly Beside[]): Beside[] => [...labels.slice(Math.floor(labels.length / 2)), ...labels.slice(0, Math.floor(labels.length / 2))];
  for (const { labels } of [...shown].sort((one, other) => one.labels.length - other.labels.length)) fromMiddle(labels).some(writeIfClear);
  for (const { labels } of shown) labels.forEach(writeIfClear);
  // Last, so that it takes no label from another: an axis that has none to read gets that of another of its ticks, where one
  // is clear. On a small chart none may be.
  for (const { every } of shown) {
    const readable = every.filter(({ text }) => text !== '');
    if (!readable.some((label) => written.has(label))) fromMiddle(readable).some(writeIfClear);
  }
  titles.forEach(write);
}
