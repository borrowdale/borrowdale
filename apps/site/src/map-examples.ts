import type { GeoJson, MapSpec, Plan, Topology } from '@borrowdale/geo';
import mapCases from '../../../packages/geo/test/golden/corpus.json';
import maps from '../../../packages/geo/test/golden/maps.json';

/** A map in the collection: the name of the map it draws, and the rest of its spec. */
export type MapExample = { name: string; map: string; spec: Omit<MapSpec, 'map'> };

export const mapExamples = mapCases as unknown as MapExample[];

/** The invented maps of the collection, by name. */
export const INVENTED = maps as unknown as Record<string, GeoJson | Topology | Plan>;
// The country map is as large as the dashboards and only a few examples draw it, so it loads when a group that
// has some of them is shown: call loadCountries before rendering it.
let countries: Topology | undefined;
export async function loadCountries() {
  countries ??= (await import('@borrowdale/geo/countries-110m')).countries;
}
/** The country map, once loadCountries has loaded it. */
export function countryMap(): Topology {
  // Shown in place of the map when loadCountries failed, so it is written for the reader.
  if (!countries) throw new Error('The country map did not load. Reload the page to try again.');
  return countries;
}
/** How a map lies flat: by its projection, or as a plan. */
export const layingOf = ({ map, spec }: MapExample): string => (INVENTED[map]?.type === 'Plan' ? 'plan' : spec.projection?.type ?? 'equalEarth');
// One spec for each map, the same every time: its layout is kept by it.
const specs = new Map<string, MapSpec>();
export function mapSpec({ name, map, spec }: MapExample): MapSpec {
  const known = specs.get(name);
  if (known) return known;
  const whole = { ...spec, map: map === 'countries' ? countryMap() : INVENTED[map]! };
  specs.set(name, whole);
  return whole;
}
