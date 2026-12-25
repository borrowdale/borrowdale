// Reading the map of a spec, whichever format it is in, and the limits on its size.
import { fail, show, uniqueBy } from '@borrowdale/charts/internal';
import { GEOJSON_TYPES, readGeoJson } from './geojson.js';
import { typeOf, type Limits, type NameKeys } from './map-file.js';
import { readPlan } from './plan-source.js';
import type { Region } from './shapes.js';
import { readTopoJson } from './topojson.js';

/**
 * The most positions the rings of a map may have in all, as the file gives them, less the one that closes each ring; or
 * the places of a plan, once its curves are lines.
 */
export const MAX_POSITIONS = 100_000;
/** The most regions a map may have. */
export const MAX_REGIONS = 5_000;

/** What a map is, by its `type`. */
export type MapFormat = 'GeoJSON' | 'TopoJSON' | 'plan';

/** The format of the map at `path`. */
export function formatOf(path: string, raw: unknown): MapFormat {
  const type = typeOf(path, raw, [...GEOJSON_TYPES, 'Topology', 'Plan']);
  return type === 'Topology' ? 'TopoJSON' : type === 'Plan' ? 'plan' : 'GeoJSON';
}

/** What a spec says of how to read its map. */
export interface ReadOptions {
  /** The one of a topology's objects to read. */
  object: string | undefined;
  /** Where the regions of a file have their ids and names. Those of a plan say theirs themselves. */
  names: NameKeys;
  /** The size of the drawing. */
  width: number;
  height: number;
}

/** Reads the map at `path`, in the `format` it is in, as at least one region. */
export function readMap(path: string, raw: unknown, format: MapFormat, { object, names, width, height }: ReadOptions): Region[] {
  if (format === 'GeoJSON' && object !== undefined) {
    fail('object', `must be left out: ${path} is GeoJSON, which has no objects to choose from`);
  }
  let positions = 0;
  // Before they are read, so that a file far too large fails at once. A plan's places are known once its curves are lines.
  const limits: Limits = {
    regions(count) {
      if (count > MAX_REGIONS) fail(path, `has ${count} regions, more than ${MAX_REGIONS}`);
    },
    positions(count) {
      positions += count;
      if (positions > MAX_POSITIONS) fail(path, `has more than ${MAX_POSITIONS} positions: simplify its outlines`);
    },
  };
  const regions = {
    GeoJSON: () => readGeoJson(path, raw, names, limits),
    TopoJSON: () => readTopoJson(path, raw, object, names, limits),
    plan: () => readPlan(path, raw, { width, height }, limits),
  }[format]();
  checkNamed(path, regions, 'id', names.id, 'an id');
  checkNamed(path, regions, 'name', names.name, 'a name');
  const identified = regions.filter(({ id }) => id !== undefined);
  uniqueBy(identified, ({ id }) => id!, (i, first) =>
    fail(identified[i]!.path, `has the id ${show(identified[i]!.id)}, as ${identified[first]!.path} does: each region needs an id of its own`));
  return regions;
}

/** A property that was asked for by name and that no region has is a slip in the name. */
function checkNamed(path: string, regions: readonly Region[], label: 'id' | 'name', key: string | undefined, what: string): void {
  if (key !== undefined && regions.every((region) => region[label] === undefined)) {
    fail(path, `has no region whose property ${show(key)} gives ${what}`);
  }
}
