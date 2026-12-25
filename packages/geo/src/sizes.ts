// Regions as large as a value says: each is shrunk where it lies, until its area stands in proportion to its size. The
// densest one to be seen, with the most to show for its area, keeps its own, so that none grows over its neighbours.
import { polygonArea, polygonContains } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { centreOf, extentOf, gridOver, insideOf, isWithin, nearestFirst, type Rings } from './rings.js';
import type { Frame } from './shapes.js';
import { Tried } from './tried.js';

// The least area that sets how large the others are, in square units: one of half a unit across cannot be seen, and
// would leave next to nothing of the rest.
const LEAST_AREA = 0.25;
// How many places of an outline tell how much of it a point keeps inside, and the most places of a ring they are tried
// against.
const PROBES = 64;
const MOST_PLACES = 200;
// The points tried lie on a grid across the outline, as fine as the work allowed for a map lets it be: work is counted in
// edges a place is tried against, so that a map of the same shapes in more detail has much the same grid.
const WORK = 4e7;
const FINEST = 12;
const COARSEST = 3;
// The most edges tried to find the holes of outlines, about half a second of work.
const MOST_TRIED = 30_000_000;

/** A region laid flat, with all of it that lies outside the drawing, and the value its area is to stand for. */
export interface Sized {
  areas: readonly Rings[];
  size: number;
}

/** Gives what is to be seen of the rings of an area. */
type Cut = (rings: Rings) => Rings;

/** An outline with all that lies inside it, its holes and what stands in them, and the area that leaves. */
interface Piece {
  rings: (readonly Point[])[];
  area: number;
}

/**
 * The outlines of each region, by its key, shrunk to its size. The regions are those to be seen, each with a size above 0.
 * Every outline shrinks on its own, about a point inside it: the parts of a country stay where they are, those that the
 * edge of the map cuts off among them. `cut` gives what is to be seen of an outline. The point of one partly in view lies
 * in that part, so that it does not stand empty. One out of view stays as it is, and so out of view.
 */
export function resized<K>(regions: ReadonlyMap<K, Sized>, cut: Cut): Map<K, Rings[]> {
  const tried = new Tried(MOST_TRIED, 'to tell which outlines lie inside others');
  const flat = [...regions].map(([key, { areas, size }]) => {
    const pieces = areas.flatMap((area) => piecesOf(area, tried));
    // Outlines that cross can seem to have more hole than area.
    const area = pieces.reduce((sum, piece) => sum + Math.abs(piece.area), 0);
    return { key, pieces: pieces.map(({ rings }) => ({ rings, seen: cut(rings) })), density: size / area, counts: area >= LEAST_AREA };
  });
  const densest = flat.reduce((most, { density, counts }) => (counts ? Math.max(most, density) : most), 0);
  // Of what is in view, as that is what places are tried against: the edge of the drawing can cut one ring into thousands.
  const edges = flat.flatMap(({ pieces }) => pieces.flatMap(({ seen }) => seen)).reduce((sum, ring) => sum + Math.min(ring.length, MOST_PLACES), 0);
  const steps = Math.max(COARSEST, Math.min(FINEST, Math.floor(Math.sqrt(WORK / (PROBES * edges))) + 1));
  return new Map(flat.map(({ key, pieces, density }) => {
    // One too small to set the scale can be denser than the densest, and a map of such regions alone has no densest: they
    // stay as they are.
    const scale = density < densest ? Math.sqrt(density / densest) : 1;
    return [key, pieces.map(({ rings, seen }) => (scale === 1 || seen.length === 0 ? rings : shrunk(rings, seen, scale, steps)))];
  }));
}

/** A ring, the box round it, and its area, holes and all. */
interface Outline {
  ring: readonly Point[];
  box: Frame;
  area: number;
}

/** The outlines of an area apart, each with what lies inside it. `tried` counts the edges that takes. */
function piecesOf(area: Rings, tried: Tried): Piece[] {
  // From left to right, so that a ring is held against those alone that reach as far. One round it comes before it: it
  // starts as far left or farther, and is larger.
  const outlines = area.filter((ring) => ring.length > 2).map((ring): Outline => ({ ring, box: extentOf([ring]), area: Math.abs(polygonArea(ring)) }))
    .sort((a, b) => a.box.left - b.box.left || b.area - a.area);
  const pieces = new Map<Outline, Piece>();
  let open: Outline[] = [];
  for (const outline of outlines) {
    const { ring, box } = outline;
    open = open.filter((other) => other.box.right >= box.left);
    // None on its edge will do, which it can share with an outline round it or beside it.
    const place = insideOf(ring, box);
    const near = open.filter((other) => other.box.top <= place[1] && place[1] <= other.box.bottom);
    tried.add(open.length + near.reduce((sum, other) => sum + other.ring.length, 0));
    const round = near.filter((other) => polygonContains(other.ring, place));
    const size = round.length % 2 === 0 ? outline.area : -outline.area;
    const outermost = round[0] && pieces.get(round[0]);
    if (outermost) {
      outermost.rings.push(ring);
      outermost.area += size;
    } else {
      pieces.set(outline, { rings: [ring], area: size });
    }
    open.push(outline);
  }
  return [...pieces.values()];
}

/** `rings` scaled about the point that keeps the most of the outline on itself and in what is `seen` of it. */
function shrunk(rings: Rings, seen: Rings, scale: number, steps: number): Rings {
  const [x, y] = pointFor(rings[0]!, seen, scale, steps);
  return rings.map((ring) => ring.map(([across, down]): Point => [x + scale * (across - x), y + scale * (down - y)]));
}

/**
 * The centre of what is `seen` of an outline. Where that does not keep all of the outline on itself and in view, the
 * point of a grid inside it that keeps the most, the nearest to the centre first.
 */
function pointFor(outline: readonly Point[], seen: Rings, scale: number, steps: number): Point {
  // Each measured once: the edge of the drawing can cut one outline into thousands.
  const [largest] = seen.map((ring) => [ring, Math.abs(polygonArea(ring))] as const).reduce((a, b) => (b[1] > a[1] ? b : a));
  const centre = centreOf(largest, extentOf([largest]));
  const around = seen.map((ring) => some(ring, MOST_PLACES));
  const probes = some(outline, PROBES);
  /** How many places of the outline shrink to outside of what is in view of it, about a point, counted up to `most`. */
  const lost = ([x, y]: Point, most: number): number => {
    let count = 0;
    for (const [across, down] of probes) {
      if (!isWithin(around, [x + scale * (across - x), y + scale * (down - y)]) && ++count === most) break;
    }
    return count;
  };
  let [best, least] = [centre, lost(centre, Infinity)];
  const tryAll = (places: readonly Point[]): void => {
    for (const place of nearestFirst(places, centre)) {
      if (least === 0) return;
      const count = lost(place, least);
      if (count < least) [best, least] = [place, count];
    }
  };
  if (least > 0) tryAll(gridOver(extentOf(seen), steps).filter((place) => isWithin(around, place)));
  // A sliver can lie between the points of the grid. About one of its own places, some of the outline stays in it.
  if (least === probes.length) tryAll(some(largest, steps));
  return best;
}

/** At most `most` places of a ring, evenly spread. */
const some = (ring: readonly Point[], most: number): readonly Point[] =>
  (ring.length <= most ? ring : Array.from({ length: most }, (_, i) => ring[Math.floor((i * ring.length) / most)]!));
