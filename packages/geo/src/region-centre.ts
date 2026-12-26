// The place that stands for a region: where a mark of it is drawn. It is the same however the globe is turned.
import { clipHalfPlane } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { sin } from '@borrowdale/core/math';
import { asin, RADIANS } from './math.js';
import { centreOf, extentOf, insideOf, isWithin, largestOf } from './rings.js';
import type { Area, LonLat, Region, Ring } from './shapes.js';

/**
 * The centre of mass of a region's largest area, or a place well inside it where the centre lies outside, as that of a
 * country bent round another can, or in a hole; and the pole for an area round one. In degrees, or for a region of a plan
 * in the units of the plan. `undefined` for a region whose rings enclose nothing, of which nothing is drawn.
 */
export function regionCentre({ areas }: Region, globe: boolean): LonLat | undefined {
  if (areas.length === 0) return undefined;
  const flat = areas.flatMap((area) => {
    const { rings, pole } = globe ? levelled(area) : { rings: area.map((ring) => ring.map(([x, y]): Point => [x, y])), pole: undefined };
    // One list for all: a region can have thousands of holes.
    return rings.map((ring) => ({ ring, pole, area: rings }));
  });
  const { ring, pole, area } = largestOf(flat, (one) => one.ring);
  if (pole !== undefined) return [0, pole];
  const extent = extentOf([ring]);
  const centre = centreOf(ring, extent);
  const [x, y] = isWithin(area, centre) ? centre : insideOf(area, extent);
  return globe ? [x - 360 * Math.round(x / 360), asin(y * RADIANS) / RADIANS] : [x, y];
}

/** An area laid flat, its outer ring first, and the latitude of the pole that it holds, if it holds one. */
interface Flat {
  rings: Point[][];
  pole: number | undefined;
}

/**
 * An area on a flat map that keeps areas in proportion: longitude across, and the sine of latitude up. An outer ring that
 * runs round the globe holds the pole on its smaller side, and is led out to it and back; or with a hole that does so too,
 * it holds the band between them, and is led on along that one.
 */
function levelled([outer, ...holes]: Area): Flat {
  const edge = unrolled(outer!);
  const [[start], [end]] = [edge[0]!, edge.at(-1)!];
  const inner = holes.map(unrolled);
  const round = start === end ? undefined : inner.find((ring) => ring[0]![0] !== ring.at(-1)![0]);
  if (start !== end && round === undefined) {
    const side = edge.reduce((sum, [, y]) => sum + y, 0) < 0 ? -1 : 1;
    return { rings: [[...edge, [end, side / RADIANS], [start, side / RADIANS]]], pole: 90 * side };
  }
  const flat = round === undefined ? edge.slice(0, -1) : [...edge, ...wayBack(round, start, end)];
  const { left, right } = round === undefined ? extentOf([flat]) : { left: Math.min(start, end), right: Math.max(start, end) };
  // A hole can begin turns away from there: it is laid where its west end is in the turn that begins at the left. One in a
  // band can lie across the longitude where that is cut open, and has its other part a turn before.
  const others = inner.filter((ring) => ring !== round).flatMap((ring) => {
    const there = -360 * Math.floor((extentOf([ring]).left - left) / 360);
    return [there, there - 360].flatMap((turn) => {
      const cut = clipHalfPlane(ring.slice(0, -1).map(([x, y]): Point => [x + turn, y]), [1, 0], right);
      const held = cut && clipHalfPlane(cut, [-1, 0], -left);
      return held ? [[...held]] : [];
    });
  });
  return { rings: [flat, ...others], pole: undefined };
}

/**
 * A ring round the globe, led from the longitude `end` back to `start`, a turn away. It begins where the ring meets that
 * longitude: a step from there to any other would lead over ground beside the band.
 */
function wayBack(ring: readonly Point[], start: number, end: number): Point[] {
  const met = begunAt(ring, start);
  const back = met.at(-1)![0] > met[0]![0] === end > start ? met.reverse() : met;
  const shift = end - back[0]![0];
  return back.map(([x, y]): Point => [x + shift, y]);
}

/** A ring round the globe, begun where it meets the longitude `x`. */
function begunAt(ring: readonly Point[], x: number): Point[] {
  const turn = ring.at(-1)![0] - ring[0]![0];
  /** That longitude in the turn in which a step of the ring ends: no step is longer than half of one. */
  const across = (i: number): number => x + 360 * Math.round((ring[i]![0] - x) / 360);
  const after = ring.findIndex((point, i) => i > 0 && point[0] !== ring[i - 1]![0] && (across(i) - ring[i - 1]![0]) * (across(i) - point[0]) <= 0);
  const [[x0, y0], [x1, y1]] = [ring[after - 1]!, ring[after]!];
  const met: Point = [across(after), y0 + ((across(after) - x0) / (x1 - x0)) * (y1 - y0)];
  return [met, ...[...ring.slice(after), ...ring.slice(1, after).map(([longitude, up]): Point => [longitude + turn, up])], [met[0] + turn, met[1]]];
}

/** A ring back to where it began, which runs on past 180° where the ring does. */
function unrolled(ring: Ring): Point[] {
  let turn = 0;
  let before = ring[0]![0];
  return [...ring, ring[0]!].map(([longitude, latitude]): Point => {
    if (longitude + turn - before > 180) turn -= 360;
    else if (longitude + turn - before < -180) turn += 360;
    before = longitude + turn;
    return [before, sin(latitude * RADIANS) / RADIANS];
  });
}
