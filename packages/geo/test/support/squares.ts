import type { GeoJson } from '@borrowdale/geo';

type Corners = readonly [west: number, south: number, east: number, north: number];

/** The ring round a box of longitudes and latitudes, closed. */
export const box = (...[west, south, east, north]: Corners) => [[west, south], [east, south], [east, north], [west, north], [west, south]];

/** A region of one box, with holes that are boxes too. */
export const square = (id: string | number | undefined, name: string | undefined, outer: Corners, ...holes: Corners[]) => ({
  type: 'Feature',
  ...(id === undefined ? {} : { id }),
  properties: name === undefined ? null : { name },
  geometry: { type: 'Polygon', coordinates: [box(...outer), ...holes.map((hole) => box(...hole))] },
});

export const mapOf = (...features: object[]) => ({ type: 'FeatureCollection', features }) as unknown as GeoJson;

/** Three squares in a row, each 10° wide, whose ids are `a`, `2` and `c`; the last has no name. */
export const ROW = mapOf(square('a', 'Ay', [0, 0, 10, 10]), square(2, 'Bee', [10, 0, 20, 10]), square('c', undefined, [20, 0, 30, 10]));
