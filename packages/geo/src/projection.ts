// Drawing the globe into a frame: turned, clipped, laid flat, scaled, and cut to the frame. Ported from
// d3-geo 3.1.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md), whose fitExtent this
// follows. Edges are straight in longitude and latitude here, and in d3 great circles.
import type { Point } from '@borrowdale/core';
import type { Added } from './added.js';
import { backFrom } from './band.js';
import { clipPolygon, type Clip, type Vertex } from './clip.js';
import { clipRectangle } from './clip-rectangle.js';
import { EPSILON, RADIANS } from './math.js';
import { PROJECTIONS, type ProjectionType } from './projections.js';
import { resample } from './resample.js';
import { extentOf, towards, type Rings } from './rings.js';
import type { Area, Frame, LonLat, Path } from './shapes.js';
import { rotation, samePlace, sided, type Place } from './sphere.js';
import { straightened } from './straight.js';
import { unfolded } from './unfolded.js';
import { legOnGlobe, wayThrough } from './ways.js';

/** How the globe is turned and laid flat. All angles are in degrees. */
export interface View {
  type: ProjectionType;
  /** The turn, as in d3: `[-19, -47, 0]` brings 19° E, 47° N to the middle. */
  rotate: readonly [longitude: number, latitude: number, roll: number];
  /** The parallels of `conicEqualArea`'s cone. The other projections ignore them. */
  parallels: readonly [number, number];
}

/**
 * What fills the room: the whole globe, a box, or areas as `wound` gives them. A box whose `west` is east of
 * its `east` crosses the antimeridian.
 */
export type Fit =
  | { kind: 'sphere' }
  | { kind: 'box'; west: number; south: number; east: number; north: number }
  | { kind: 'areas'; areas: readonly Area[] };

type Lines = Rings;

/** A globe or a plan drawn into a frame. All that lies outside the frame is cut away. */
export interface Projected {
  /**
   * The area's rings on the drawing, clipped, none repeating its first point. Empty when out of view. On the
   * globe the area must be as `wound` gives it: one whose rings run the other way is drawn as the rest of the globe.
   */
  area(area: Area): Lines;
  /** The area's rings on the drawing with what of them lies outside the frame. `area` is these, cut. */
  whole(area: Area): Lines;
  /** Rings as `whole` gives them, which may have been moved or scaled since, clipped to the frame. */
  cut(rings: Lines): Lines;
  /** The visible stretches of a path. */
  path(path: Path): Lines;
  /**
   * What is in view of a way from place to place, over the globe the shortest: each leg of it pushed to its right by
   * `bend` of its length, or less where a line so wide would fold over itself. No two places that follow one another are
   * the same, or opposite each other. It is given so far `beyond` the drawing as well, for what reaches into it from there.
   */
  way(places: Path, bend: number, width: number, beyond: number): Stretch[];
  /** What of a way is in view, or so far `beyond` it. */
  within(way: readonly Stretch[], beyond: number): Stretch[];
  /** The edge of the globe as projected: a ring, clipped to the frame. A plan has none. */
  outline(): Lines;
  /** How far the globe or the plan reaches inside the frame. */
  ground(): Frame;
  /** Where a place is drawn, or undefined when it is out of view. */
  at(place: LonLat): Point | undefined;
}

/** A stretch of a way. */
export interface Stretch {
  points: readonly Point[];
  /** Whether the way starts with it and ends with it: elsewhere it is cut. */
  starts: boolean;
  ends: boolean;
  /** Where the edge of the globe cuts it, which way it goes on there, a unit long: as it comes, or at a horizon, which a way turns along before, straight out. */
  outAtStart?: Point | undefined;
  outAtEnd?: Point | undefined;
}

/** Where the origin of a map laid flat is on the drawing, and how many units there one of its own takes. */
interface Placement {
  scale: number;
  x: number;
  y: number;
}

// The scale the map is measured at before it is fitted: d3's, as the curves are drawn to a set precision.
const TRIAL: Placement = { scale: 150, x: 0, y: 0 };
const UNBOUNDED: Frame = { left: -Infinity, top: -Infinity, right: Infinity, bottom: Infinity };
// The least width and height to fit, on that trial map: about 6 metres on the ground, as near as two
// places can be and still be told apart when they are clipped.
const MIN_EXTENT = TRIAL.scale * EPSILON;
// Points nearer than this to the one before are left out: where a clipped piece meets the clip edge, the
// same place comes twice.
const SAME_POINT = 1e-3;

/**
 * How far what `fit` names reaches on the trial map, whatever room it is to fill: all of it is projected for that.
 * Undefined when it has no width or no height in this projection. `added` counts the places added along its edges.
 */
export function measured(view: View, fit: Fit, added: Added): Frame | undefined {
  const extent = extentOf(fitted(drawn(view, TRIAL, UNBOUNDED, added), fit));
  return extent.right - extent.left > MIN_EXTENT && extent.bottom - extent.top > MIN_EXTENT ? extent : undefined;
}

/**
 * Draws the globe so that what is `measured` as `extent` fills `room`, in proportion and centred, and cuts it to `frame`.
 * A room inside the frame keeps what is fitted off the frame's edge, while what lies around it still runs up to it.
 * `added` counts the places added along edges, for all that is drawn.
 */
export function projectInto(view: View, extent: Frame, frame: Frame, room: Frame, added: Added): Projected {
  const { scale, x, y } = placementOf(extent, room);
  const { whole, cut, path, way, within, outline, at } = drawn(view, { scale: TRIAL.scale * scale, x, y }, frame, added);
  const rings = (found: Lines): Point[][] => found.map((ring) => distinct(ring, true)).filter((ring) => ring.length > 2);
  // Asked for more than once, and each time adds places.
  let edge: Point[][] | undefined;
  const edgeOf = (): Point[][] => (edge ??= rings(outline()));
  return {
    area: (given) => rings(cut(whole(given))),
    whole,
    cut: (given) => rings(cut(given)),
    path: (given) => linesOf(path(given)),
    way: (places, bend, width, beyond) => withLength(way(places, bend, width, beyond)),
    within: (way, beyond) => withLength(within(way, beyond)),
    outline: edgeOf,
    // What was fitted lies on the globe and in the frame: of a ring round all of the globe some is always left.
    ground: () => extentOf(edgeOf()),
    at,
  };
}

/** Lines without the points that come twice, and without those that have no length. */
const linesOf = (found: Lines): Point[][] => found.map((line) => distinct(line, false)).filter((line) => line.length > 1);
/** The same of the stretches of a way. What holds an end that lies on the edge can be a single point, and then none does. */
export const withLength = (found: readonly Stretch[]): Stretch[] =>
  found.map((stretch) => ({ ...stretch, points: distinct(stretch.points, false) })).filter(({ points }) => points.length > 1);

/** What `clip` leaves of a stretch, and which parts of it still hold its ends. */
export function cutTo(clip: Clip, { points, starts, ends, outAtStart, outAtEnd }: Stretch): Stretch[] {
  const [first, last] = [clip.visible(points[0]!), clip.visible(points.at(-1)!)];
  return clip.cut(points).pieces.map((piece, i, all) => {
    const [holdsStart, holdsEnd] = [first && i === 0, last && i === all.length - 1];
    return { points: piece, starts: starts && holdsStart, ends: ends && holdsEnd, outAtStart: holdsStart ? outAtStart : undefined, outAtEnd: holdsEnd ? outAtEnd : undefined };
  });
}

/** A frame so much larger on every side. */
export const widened = ({ left, top, right, bottom }: Frame, by: number): Frame => ({ left: left - by, top: top - by, right: right + by, bottom: bottom + by });

/** How what reaches `extent` fills `room`, in proportion and centred: scaled about 0, then moved. */
export function placementOf(extent: Frame, room: Frame): Placement {
  const scale = Math.min((room.right - room.left) / (extent.right - extent.left), (room.bottom - room.top) / (extent.bottom - extent.top));
  return {
    scale,
    x: (room.left + room.right - scale * (extent.left + extent.right)) / 2,
    y: (room.top + room.bottom - scale * (extent.top + extent.bottom)) / 2,
  };
}

/**
 * The globe drawn at a placement, and cut to a frame, with every point the clipping gives: some come twice, and
 * some rings and lines have no size.
 */
function drawn({ type, rotate, parallels }: View, { scale, x, y }: Placement, frame: Frame, added: Added): Omit<Projected, 'ground'> {
  const { forward, clip, reach, horizon } = PROJECTIONS[type];
  const turn = rotation(rotate[0] * RADIANS, rotate[1] * RADIANS, rotate[2] * RADIANS);
  const tilt = rotate[1] !== 0 || rotate[2] !== 0;
  const flat = forward(parallels[0] * RADIANS, parallels[1] * RADIANS);
  const bounds: Frame = {
    left: Math.max(frame.left, x - scale * reach),
    top: Math.max(frame.top, y - scale * reach),
    right: Math.min(frame.right, x + scale * reach),
    bottom: Math.min(frame.bottom, y + scale * reach),
  };
  const rectangle = clipRectangle(bounds);
  // What was fitted reaches the edges of the frame but for rounding, and would be cut there to slivers.
  const project = (place: Place): Point => {
    const [rawX, rawY] = flat(place);
    return [settled(x + scale * rawX, bounds.left, bounds.right), settled(y - scale * rawY, bounds.top, bounds.bottom)];
  };
  // Over a step of d radians along a parallel a great circle leaves the straight edge by d² / 16 at most: a quarter of a
  // unit here, however far the map is magnified. On a slant it can be four times that, and more where the
  // projection stretches it.
  const step = 2 / Math.sqrt(scale) / RADIANS;
  const turned = ([longitude, latitude]: LonLat): Place => turn(longitude * RADIANS, latitude * RADIANS);
  const flattened = (rings: readonly (readonly Place[])[]): Lines => rings.map((ring) => resample(project, ring, true, added));
  const cut = (rings: Lines): Lines => clipPolygon(rectangle, rings);
  const whole = (area: Area): Lines => {
    // A file cut along the antimeridian leads Antarctica's coast down it to the pole and up again: on a tilted
    // globe that line would lie across the map.
    const rings = area.map((ring) => sided(unfolded(straightened(ring, true, added, step).map(turned), samePlace), tilt));
    // Holes in nothing would be drawn as all of the globe but them.
    if (rings[0]!.length < 3) return [];
    return flattened(clipPolygon(clip, rings.filter((ring) => ring.length > 2)));
  };
  const stretches = (places: readonly Place[], within: Clip): Stretch[] => cutTo(clip, { points: sided(places, tilt), starts: true, ends: true }).flatMap(({ points: seen, starts, ends }) => {
    const points = resample(project, seen, false, added);
    // At a horizon out of the middle of the globe, and else as it comes from a unit before: its last two points can be one but for rounding.
    const onward = (line: readonly Point[]): Point => towards(horizon ? [x, y] : backFrom(line, 1).point, line.at(-1)!);
    return cutTo(within, { points, starts, ends, outAtStart: starts ? undefined : onward([...points].reverse()), outAtEnd: ends ? undefined : onward(points) });
  });
  return {
    area: (area) => cut(whole(area)),
    whole,
    cut,
    path: (path) => stretches(straightened(path, false, added, step).map(turned), rectangle).map(({ points }) => points),
    way: (places, bend, width, beyond) =>
      stretches(wayThrough(places.map(turned), (from, to) => legOnGlobe(from, to, bend, width, scale, (count) => added.take(count))), clipRectangle(widened(bounds, beyond))),
    within: (way, beyond) => way.flatMap((stretch) => cutTo(clipRectangle(widened(bounds, beyond)), stretch)),
    outline: () => cut(flattened([clip.outline()])),
    at(place) {
      const vertex = turned(place);
      if (!clip.visible(vertex)) return undefined;
      const point = project(vertex);
      return rectangle.visible(point) ? point : undefined;
    },
  };
}

/** What is to fill the room, on the trial map. */
function fitted(trial: Pick<Projected, 'area' | 'path' | 'outline'>, fit: Fit): Lines {
  if (fit.kind === 'areas') return fit.areas.flatMap((area) => trial.area(area));
  // A box round all of the globe has the same line for its west edge and its east edge, and no other edge.
  if (fit.kind === 'sphere' || (fit.east - fit.west === 360 && fit.north - fit.south === 180)) return trial.outline();
  return trial.area(boxRing(fit));
}

/**
 * A box as an area, clockwise, so that it holds what is inside however much of the globe that is. The places
 * halfway along its edges keep each under 180°, where there would be two ways to go.
 */
function boxRing({ west, south, east, north }: Fit & { kind: 'box' }): Area {
  const right = east < west ? east + 360 : east;
  const [middle, level] = [(west + right) / 2, (south + north) / 2];
  return [[[west, south], [west, level], [west, north], [middle, north], [right, north], [right, level], [right, south], [middle, south]]];
}

/** `value`, or `low` or `high` when it is there but for rounding. */
function settled(value: number, low: number, high: number): number {
  if (Math.abs(value - low) < EPSILON) return low;
  return Math.abs(value - high) < EPSILON ? high : value;
}

const near = (a: Point, b: Point): boolean => Math.abs(a[0] - b[0]) < SAME_POINT && Math.abs(a[1] - b[1]) < SAME_POINT;

/** The points without those that repeat the one before, or in a ring the first. */
export function distinct(points: readonly Point[], closed: boolean): Point[] {
  const kept: Point[] = [];
  for (const point of points) if (kept.length === 0 || !near(kept[kept.length - 1]!, point)) kept.push(point);
  while (closed && kept.length > 1 && near(kept[kept.length - 1]!, kept[0]!)) kept.pop();
  return kept;
}
