// Reading a series of free polygons on two continuous axes, each with any holes it has.
import { MAX_NAME, readerOn, type CheckedLinearAxis } from './check-axis.js';
import { coordinates, fail, fields, list, MAX_POINTS, readEach, text, type Check, type Fields } from './read.js';
import type { ChartValue, SeriesBase } from './types.js';

/** The corners of an outline, in order. */
type Ring = readonly (readonly [x: ChartValue, y: ChartValue])[];

/** One polygon of a `polygon` series. */
export interface ChartPolygon {
  /** Names it in its tooltip. At most 100 characters. */
  name?: string | undefined;
  /** Its corners in order, either way round: at least 3, not counting a last one that repeats the first. */
  points: Ring;
  /**
   * Outlines left open inside it, each as `points`. What lies inside an odd number of outlines is filled, so a part
   * of a hole outside the polygon is filled too.
   */
  holes?: readonly Ring[] | undefined;
}

/** Free polygons, hatched in the series' colour. Needs both axes continuous: linear, log, square-root or time. */
export interface PolygonSeries extends SeriesBase {
  type: 'polygon';
  data: readonly ChartPolygon[];
}

/** A polygon's outline, then its holes. */
interface CheckedPolygon {
  name: string | undefined;
  rings: (readonly [x: number, y: number])[][];
}

const MIN_CORNERS = 3;

export function readPolygons(r: Fields, _path: string, reserve: (count: number) => void): { data: CheckedPolygon[] } {
  const ring = list(MIN_CORNERS, MAX_POINTS, coordinates(['x', 'y']), reserve);
  const polygon: Check<CheckedPolygon> = (path, raw) => {
    const entry = fields(path, raw);
    entry.allow(['name', 'points', 'holes']);
    const name = entry.optional('name', text(MAX_NAME));
    const points = entry.required('points', ring);
    return { name, rings: [points, ...entry.optional('holes', list(0, MAX_POINTS, ring)) ?? []] };
  };
  return { data: r.required('data', list(0, MAX_POINTS, polygon)) };
}

/**
 * Reads the corners by the axes they are on, and drops a last one that repeats the first, as some formats close a
 * ring.
 */
export function resolvePolygons(data: readonly CheckedPolygon[], path: string, axes: { x: CheckedLinearAxis; y: CheckedLinearAxis }): void {
  const readers = [readerOn(axes.x), readerOn(axes.y)];
  data.forEach(({ rings }, i) => rings.forEach((ring, k) => {
    const at = `${path}[${i}].${k === 0 ? 'points' : `holes[${k - 1}]`}`;
    readEach(ring, at, readers);
    const [first, last] = [ring[0]!, ring.at(-1)!];
    if (first[0] === last[0] && first[1] === last[1]) ring.pop();
    if (ring.length < MIN_CORNERS) {
      fail(at, `has ${ring.length} corners once its last, which repeats the first, is left out: an outline needs at least ${MIN_CORNERS}`);
    }
  }));
}
