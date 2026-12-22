// Reading GeoJSON (RFC 7946) as the regions of a map.
import { fail, fields, type Check } from '@borrowdale/charts/internal';
import {
  AREAS, areasOf, degrees, eachOf, labelsOf, NEEDS_AREAS, openRing, pairOf, samePlace, typeOf, written, type Limits, type NameKeys,
} from './map-file.js';
import type { LonLat, Region, Ring } from './shapes.js';

/** What a GeoJSON map can be. */
export const GEOJSON_TYPES = ['FeatureCollection', 'Feature', ...AREAS] as const;

/**
 * Reads GeoJSON as regions: one for each feature of a FeatureCollection, or a single one for a Feature
 * or a bare geometry. The rings come back without their repeated last position, and turn the way the file has
 * them.
 */
export function readGeoJson(path: string, raw: unknown, names: NameKeys, limits: Limits): Region[] {
  const type = typeOf(path, raw, GEOJSON_TYPES);
  const ring = ringReader(limits);
  const feature: Check<Region> = (at, value) => {
    typeOf(at, value, ['Feature']);
    const areas = fields(at, value).required('geometry', (place, geometry) => {
      if (geometry === null) fail(place, `is null: ${NEEDS_AREAS}`);
      return areasOf(place, geometry, 'coordinates', ring);
    });
    return { ...labelsOf(at, value, names), areas, path: at };
  };
  if (type === 'FeatureCollection') return fields(path, raw).required('features', eachOf(1, 'feature', feature, limits.regions));
  if (type === 'Feature') return [feature(path, raw)];
  return [{ id: undefined, name: undefined, areas: areasOf(path, raw, 'coordinates', ring), path }];
}

function ringReader(limits: Limits): Check<Ring | undefined> {
  // A ring's last position is its first again, so it does not count.
  const positions = eachOf(4, 'positions', position, (count) => limits.positions(count - 1));
  return (path, value) => {
    const closed = positions(path, value);
    const [first, last] = [closed[0]!, closed.at(-1)!];
    if (!samePlace(first, last)) fail(path, `must end where it starts, at ${written(first)}, got ${written(last)}`);
    return openRing(closed);
  };
}

/** A longitude and a latitude. RFC 7946 allows a height after them, and leaves readers free to pass over anything further. */
const position: Check<LonLat> = (path, value) => {
  const [longitude, latitude] = pairOf(path, value);
  return [degrees(path, 0, longitude), degrees(path, 1, latitude)];
};
