// What reading GeoJSON and TopoJSON share: files somebody else wrote, so members they do not know are allowed,
// and every problem is named with its place. A plan reads its ids, names and lists with the same helpers.
import { fail, fields, show, text, type Check } from '@borrowdale/charts/internal';
import type { Area, LonLat, Region, Ring } from './shapes.js';
import { unfolded } from './unfolded.js';

const SIMPLE_AREAS = ['Polygon', 'MultiPolygon'] as const;
/** The geometries that cover ground. */
export const AREAS = [...SIMPLE_AREAS, 'GeometryCollection'] as const;
// The geometries that cover none, which a map has nothing to fill for.
const NOT_AREAS: readonly unknown[] = ['Point', 'MultiPoint', 'LineString', 'MultiLineString'];
export const NEEDS_AREAS = 'a map needs areas, each a Polygon or a MultiPolygon';

const AXES = [{ name: 'longitude', most: 180 }, { name: 'latitude', most: 90 }] as const;
// How far from ±180° or ±90° a position still counts as on it: a tenth of a millimetre on the ground, far
// more than the rounding of a sum of steps and far less than any step of a real grid.
const ROUNDING = 1e-9;

/** The properties that hold a region's id and its name. */
export type NameKeys = {
  /** Left out, the id is the feature's own. */
  id: string | undefined;
  /** Left out, the name is the property `name`, or `NAME` where a feature has no `name`. */
  name: string | undefined;
};

/** The limits on a map: each is told how many there are, in a file before they are read, and throws for too many. */
export interface Limits {
  regions(count: number): void;
  /** Of a ring, without the one that closes it. */
  positions(count: number): void;
}

/** The `type` of the object at `path`, one of `types`. A geometry that covers no ground is refused as one. */
export function typeOf<const T extends string>(path: string, raw: unknown, types: readonly T[]): T {
  return fields(path, raw).required('type', (at, type) => {
    // TopoJSON writes a feature without a geometry as one whose type is null.
    if (type === null) fail(at, `is null: ${NEEDS_AREAS}`);
    if (NOT_AREAS.includes(type)) fail(path, `is a ${type}: ${NEEDS_AREAS}`);
    if (!types.includes(type as T)) fail(at, `must be ${types.length > 1 ? 'one of ' : ''}${types.join(', ')}, got ${show(type)}`);
    return type as T;
  });
}

/**
 * The areas of the geometry at `path`, whose rings `ring` reads from its `member`. A collection holds
 * polygons only, not another collection, as RFC 7946 advises: so no file can nest without end. A ring that
 * encloses nothing is left out, and with an outer ring its polygon: simplifying a map shrinks its smallest
 * islands and lakes to a point or a line, which there is nothing to draw of.
 */
export function areasOf(path: string, raw: unknown, member: 'coordinates' | 'arcs', ring: Check<Ring | undefined>): Area[] {
  const rings = eachOf(1, 'ring', ring);
  const areas: Check<Area[]> = (at, value) => {
    const [outer, ...holes] = rings(at, value);
    return outer === undefined ? [] : [[outer, ...holes.filter((hole) => hole !== undefined)]];
  };
  const simple: Check<Area[]> = (at, value) => {
    const type = typeOf(at, value, SIMPLE_AREAS);
    return fields(at, value).required(member, type === 'Polygon' ? areas : (place, polygons) => eachOf(1, 'polygon', areas)(place, polygons).flat());
  };
  return typeOf(path, raw, AREAS) === 'GeometryCollection'
    ? fields(path, raw).required('geometries', eachOf(1, 'geometry', simple)).flat()
    : simple(path, raw);
}

/** The id and the name of the feature at `path`, or of the TopoJSON geometry, which has them in the same places. */
export function labelsOf(path: string, raw: unknown, names: NameKeys): Pick<Region, 'id' | 'name'> {
  const feature = fields(path, raw);
  // GeoJSON writes a feature without properties as one whose properties are null.
  const properties = feature.optional('properties', (at, value) => (value === null ? undefined : fields(at, value)));
  const property = (key: string): string | undefined =>
    properties?.optional(key, (_, value) => label(memberPath(`${path}.properties`, key), value));
  return {
    id: names.id === undefined ? feature.optional('id', label) : property(names.id),
    name: names.name === undefined ? property('name') ?? property('NAME') : property(names.name),
  };
}

const string = text();
/** An id or a name as text. A table saved as GeoJSON has null or an empty string where a value is missing. */
export const label: Check<string | undefined> = (path, value) => {
  if (value === null || value === '') return undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (typeof value !== 'string') fail(path, `must be a string or a number, got ${show(value)}`);
  return string(path, value);
};

/** Where `key` is, a name from the file or the spec: quoted, as in `objects["a b"]`, unless it is a short plain word. */
export function memberPath(path: string, key: string): string {
  return /^[A-Za-z_]\w{0,99}$/.test(key) ? `${path}.${key}` : `${path}[${show(key)}]`;
}

/**
 * A ring from the positions around it, the first repeated last, without that one and any that repeats the
 * one before it. Undefined for one that encloses nothing, as one that is `flat` does.
 */
export function openRing(closed: readonly LonLat[], flat: (ring: Ring) => boolean = flatOnGlobe): Ring | undefined {
  const ring = closed.filter((place, i) => i === 0 || !samePlace(place, closed[i - 1]!));
  ring.pop();
  const left = unfolded(ring, samePlace);
  return left.length < 3 || flat(left) ? undefined : ring;
}

/** Whether a ring lies on one line of longitude and latitude, and so runs along it and back. */
function flatOnGlobe(ring: Ring): boolean {
  // An edge of more than 180° goes the short way, over the antimeridian: such a ring can run round a pole.
  const spans = ring.map(([longitude], i) => Math.abs(longitude - ring.at(i - 1)![0]));
  return !spans.some((span) => span > 180 && span < 360) && onOneLine(ring, ROUNDING);
}

/** Whether no place of `ring` is `within` or more from the line through its first place and the one farthest from that. */
export function onOneLine(ring: Ring, within: number): boolean {
  const [x0, y0] = ring[0]!;
  const lengthTo = ([x, y]: LonLat): number => Math.sqrt((x - x0) * (x - x0) + (y - y0) * (y - y0));
  const far = ring.reduce((a, b) => (lengthTo(b) > lengthTo(a) ? b : a));
  const [dx, dy, length] = [far[0] - x0, far[1] - y0, lengthTo(far)];
  return ring.every(([x, y]) => Math.abs(dx * (y - y0) - dy * (x - x0)) / length < within);
}

/** The first two entries of the position at `path`, not yet checked. */
export function pairOf(path: string, value: unknown): readonly [unknown, unknown] {
  if (!Array.isArray(value) || value.length < 2) fail(path, `must be a [longitude, latitude] array, got ${show(value)}`);
  return [value[0], value[1]];
}

/**
 * Entry `axis` of the position at `path`. One that is at ±180° or ±90° but for rounding is there: just past it
 * is no longitude or latitude, and just short of it hides that a map is cut there. `note` ends the message when
 * `value` is not as the file has it.
 */
export function degrees(path: string, axis: 0 | 1, value: unknown, note = ''): number {
  const { name, most } = AXES[axis];
  if (typeof value === 'number' && Math.abs(Math.abs(value) - most) < ROUNDING) return Math.sign(value) * most;
  if (typeof value !== 'number' || !(value >= -most && value <= most)) {
    fail(`${path}[${axis}]`, `must be a ${name}, a number from -${most} to ${most}, got ${show(value)}${note}`);
  }
  return value;
}

/** An array of a file whose entries are not read yet: its length, read once and checked, and its entries. */
export interface Listed {
  readonly length: number;
  readonly entries: readonly unknown[];
}

/** The array at `path`, of at least `least` entries, which `what` names. */
export function arrayOf(path: string, value: unknown, least: number, what: string): Listed {
  if (!Array.isArray(value)) fail(path, `must be an array, got ${show(value)}`);
  const { length } = value;
  if (!Number.isInteger(length) || length < least) fail(path, `must have at least ${least} ${what}, got ${show(length)}`);
  return { length, entries: value };
}

/**
 * Each entry of the array at `path`, of at least `least`, which `what` names: read by index, so that a hole is
 * undefined and is refused. `reserve` is told how many there are before any is read.
 */
export function eachOf<T>(least: number, what: string, entry: Check<T>, reserve?: (count: number) => void): Check<T[]> {
  return (path, value) => {
    const { length, entries } = arrayOf(path, value, least, what);
    reserve?.(length);
    // One at a time, not to make room for a length that the first entry may show to be false.
    const read: T[] = [];
    for (let i = 0; i < length; i++) read.push(entry(`${path}[${i}]`, entries[i]));
    return read;
  };
}

export function samePlace(a: LonLat, b: LonLat): boolean {
  return a[0] === b[0] && a[1] === b[1];
}

/** A position in a message. */
export function written([longitude, latitude]: LonLat): string {
  return `[${longitude}, ${latitude}]`;
}
