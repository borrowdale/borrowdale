// Reading the map of a spec, whichever format it is in, and the limits on its size.
import { fail, show, uniqueBy } from '@borrowdale/charts/internal';
import { GEOJSON_TYPES, readGeoJson } from './geojson.js';
import { typeOf, type Limits, type NameKeys } from './map-file.js';
import type { Region } from './shapes.js';
import { readTopoJson } from './topojson.js';

/** The most positions the rings of a map may have in all, as the file gives them, less the one that closes each ring. */
export const MAX_POSITIONS = 100_000;
/** The most regions a map may have. */
export const MAX_REGIONS = 5_000;

/**
 * Reads the map at `path`, GeoJSON or TopoJSON by its `type`, as at least one region. `object` names the
 * one of a topology's objects to read.
 */
export function readMap(path: string, raw: unknown, { object, names }: { object: string | undefined; names: NameKeys }): Region[] {
  const topology = typeOf(path, raw, [...GEOJSON_TYPES, 'Topology']) === 'Topology';
  if (!topology && object !== undefined) {
    fail('object', `must be left out: ${path} is GeoJSON, which has no objects to choose from`);
  }
  let positions = 0;
  // Before they are read, so that a file far too large fails at once.
  const limits: Limits = {
    regions(count) {
      if (count > MAX_REGIONS) fail(path, `has ${count} regions, more than ${MAX_REGIONS}`);
    },
    positions(count) {
      positions += count;
      if (positions > MAX_POSITIONS) fail(path, `has more than ${MAX_POSITIONS} positions: simplify its outlines`);
    },
  };
  const regions = topology ? readTopoJson(path, raw, object, names, limits) : readGeoJson(path, raw, names, limits);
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
