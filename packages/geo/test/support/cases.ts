import type { GeoJson, MapSpec, Plan, Topology } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import corpus from '../golden/corpus.json' with { type: 'json' };
import maps from '../golden/maps.json' with { type: 'json' };

/** What a golden holds of a map. */
export type Golden = { svg: string; missing: string[] };

/** The maps the corpus names: the country map the package ships, and small invented ones. */
export const MAPS = { countries, ...maps } as unknown as Record<string, GeoJson | Topology | Plan>;

/** Every corpus case, its map in place of the map's name. */
export const cases = corpus.map(({ name, map, spec }) => ({ name, spec: { ...spec, map: MAPS[map]! } as unknown as MapSpec }));
