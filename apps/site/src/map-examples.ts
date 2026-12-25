import type { GeoJson, MapSpec, Plan, Topology } from '@borrowdale/geo';
import mapCases from '../../../packages/geo/test/golden/corpus.json';
import maps from '../../../packages/geo/test/golden/maps.json';
import { seed } from './drawing';

/** A map in the collection: the name of the map it draws, and the rest of its spec. */
export type MapExample = { name: string; map: string; spec: Omit<MapSpec, 'map'> };

export const mapExamples = mapCases as unknown as MapExample[];

const INVENTED = maps as unknown as Record<string, GeoJson | Topology | Plan>;
// The country map is as large as the dashboards and only a few examples draw it, so it loads when the maps
// are shown: call loadCountries before rendering them.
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

// A region a line: indented like a spec, its coordinates would fill hundreds of lines.
function written(map: GeoJson | Topology | Plan): string {
  const [list, regions] = map.type === 'FeatureCollection' ? ['features', map.features] : map.type === 'Plan' ? ['regions', map.regions] : [];
  return regions === undefined
    ? JSON.stringify(map)
    : `{\n  type: '${map.type}',\n  ${list}: [\n${regions.map((region) => `    ${JSON.stringify(region)},\n`).join('')}  ],\n}`;
}
// Two or three values on one line, such as a region's id and its value: indented like the rest, each would take a line.
export const rows = (json: string): string =>
  json.replace(/\[\n\s+(?:"[^"]*"|-?[\d.]+)(?:,\s+(?:-?[\d.]+|null)){1,2}\s+\]/g, (row) => row.replace(/\n\s*/g, ' ').replace(/^\[ /, '[').replace(/ \]$/, ']'));
/**
 * The code of a map in the playground: the country map is imported, as it holds thousands of positions, and an
 * invented one is written out.
 */
export function mapCode({ map, spec }: MapExample): string {
  const imported = map === 'countries';
  const value = imported ? 'countries' : 'map';
  return `import { layoutMap, toSvgChart } from '@borrowdale/geo';\n${imported ? "import { countries } from '@borrowdale/geo/countries-110m';\n" : ''}import { excalifontFiles } from '@borrowdale/text/excalifont-files';\n\n${imported ? '' : `const map = ${written(INVENTED[map]!)};\n\n`}const spec = ${rows(JSON.stringify({ ...spec, seed }, null, 2))};\n\nconst svg = toSvgChart(layoutMap({ ...spec, map: ${value} }), { fontFiles: excalifontFiles });\nrender(svg);`;
}
