// Reading TopoJSON as the regions of a map. A topology writes each line once, as an arc, and a region as
// the arcs around it, so a border two regions share is the same numbers in both.
import { fail, fields, MAX_VALUE, number, show, type Check } from '@borrowdale/charts/internal';
import {
  AREAS, areasOf, arrayOf, degrees, eachOf, labelsOf, memberPath, openRing, pairOf, samePlace, typeOf, written, type Limits, type Listed,
  type NameKeys,
} from './map-file.js';
import type { LonLat, Region, Ring } from './shapes.js';

// The most names an error lists.
const MAX_LISTED = 10;

const amount = number(-MAX_VALUE, MAX_VALUE);

/** The size of a quantised topology's steps and where they are counted from, each by longitude then latitude. */
interface Transform {
  scale: readonly [number, number];
  translate: readonly [number, number];
}

/**
 * Reads one of a topology's objects as regions: one for each geometry of a GeometryCollection, or a
 * single one for a Polygon or a MultiPolygon. `object` names it, and may be left out when there is only
 * one. The positions of an arc count each time a ring uses it, as those of the same map in GeoJSON would.
 */
export function readTopoJson(
  path: string, raw: unknown, object: string | undefined, names: NameKeys, limits: Limits,
): Region[] {
  const topology = fields(path, raw);
  const [at, chosen] = topology.required('objects', (place, objects) => choose(place, objects, object));
  const transform = topology.optional('transform', readTransform);
  const ring = topology.required('arcs', (place, arcs) => ringReader(place, arrayOf(place, arcs, 1, 'arc'), transform, limits));
  const region: Check<Region> = (place, geometry) => ({
    ...labelsOf(place, geometry, names),
    areas: areasOf(place, geometry, 'arcs', ring),
    path: place,
  });
  return typeOf(at, chosen, AREAS) === 'GeometryCollection'
    ? fields(at, chosen).required('geometries', eachOf(1, 'geometry', region, limits.regions))
    : [region(at, chosen)];
}

/** The object to draw, and its place. */
function choose(path: string, raw: unknown, object: string | undefined): [path: string, chosen: unknown] {
  fields(path, raw);
  const objects = raw as Readonly<Record<string, unknown>>;
  const names = Object.keys(objects);
  if (names.length === 0) fail(path, 'must have at least 1 object, got 0');
  if (object === undefined && names.length > 1) fail(path, `has ${names.length} objects: object must name one of ${listed(names)}`);
  const name = object ?? names[0]!;
  if (!names.includes(name)) fail(path, `has no ${show(name)}: object must name one of ${listed(names)}`);
  return [memberPath(path, name), objects[name]];
}

function listed(names: readonly string[]): string {
  const more = names.length - MAX_LISTED;
  return `${names.slice(0, MAX_LISTED).map(show).join(', ')}${more > 0 ? ` and ${more} more` : ''}`;
}

const readTransform: Check<Transform> = (path, raw) => {
  const transform = fields(path, raw);
  const pair: Check<readonly [number, number]> = (at, value) => {
    const [longitude, latitude] = pairOf(at, value);
    return [amount(`${at}[0]`, longitude), amount(`${at}[1]`, latitude)];
  };
  return { scale: transform.required('scale', pair), translate: transform.required('translate', pair) };
};

/** Reads a ring as the arcs around it, by their indexes in `arcs`, the topology's at `source`. */
function ringReader(source: string, arcs: Listed, transform: Transform | undefined, limits: Limits): Check<Ring | undefined> {
  // Each arc is decoded when a ring first uses it, and kept: the regions along it get the same numbers.
  const decoded = new Map<number, readonly LonLat[]>();
  // An arc's last position is the first of the arc after it, so it does not count.
  const count = (positions: number): void => limits.positions(positions - 1);
  const positionsOf = (arc: number): readonly LonLat[] => {
    const known = decoded.get(arc);
    if (known !== undefined) count(known.length);
    const positions = known ?? decode(`${source}[${arc}]`, arcs.entries[arc], transform, count);
    decoded.set(arc, positions);
    return positions;
  };
  const runsOf = eachOf(1, 'arc', (path, value) => {
    const index = arcIndex(path, value, arcs.length);
    // `~i`, which is -1 - i, is arc i backwards.
    return index < 0 ? [...positionsOf(-1 - index)].reverse() : positionsOf(index);
  });
  return (path, value) => {
    const runs = runsOf(path, value);
    runs.forEach((run, i) => {
      const [end, start] = [run.at(-1)!, runs[(i + 1) % runs.length]![0]!];
      if (!samePlace(end, start)) {
        fail(`${path}[${i}]`, `ends at ${written(end)}, but the next arc around the ring starts at ${written(start)}: a ring must close`);
      }
    });
    return openRing([...runs.flatMap((run) => run.slice(0, -1)), runs[0]![0]!]);
  };
}

/** The index of one of `count` arcs, or `~i` for arc i backwards. */
function arcIndex(path: string, value: unknown, count: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < -count || value >= count) {
    fail(path, `must be the index of an arc, an integer from ${-count} to ${count - 1}, got ${show(value)}`);
  }
  return value;
}

/**
 * The positions of an arc: in degrees, or with a `transform` in steps, each position from the one before it.
 * `reserve` is told how many there are before any is read.
 */
function decode(path: string, raw: unknown, transform: Transform | undefined, reserve: (count: number) => void): LonLat[] {
  let [x, y] = [0, 0];
  return eachOf(2, 'positions', (at, value): LonLat => {
    const [longitude, latitude] = pairOf(at, value);
    if (transform === undefined) return [degrees(at, 0, longitude), degrees(at, 1, latitude)];
    x += amount(`${at}[0]`, longitude);
    y += amount(`${at}[1]`, latitude);
    const { scale, translate } = transform;
    return [
      degrees(at, 0, x * scale[0] + translate[0], ' once decoded'),
      degrees(at, 1, y * scale[1] + translate[1], ' once decoded'),
    ];
  }, reserve)(path, raw);
}
