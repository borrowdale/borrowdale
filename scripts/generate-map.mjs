// Generates packages/geo/src/countries-110m.ts, the country map `@borrowdale/geo` ships, from Natural
// Earth's 1:110m countries: `node scripts/generate-map.mjs <ne_110m_admin_0_countries.geojson>`.
//
// The input is not in the repository. Download it from the release named below; the script stops unless
// the file is byte for byte that one, so the map can always be made again and a newer edition is a change
// somebody decides on:
//   https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_110m_admin_0_countries.geojson
//
// Natural Earth is in the public domain and draws countries by who controls them. One thing is changed
// here: the polygon that holds Crimea, which the file gives to Russia, is Ukraine's.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const RELEASE = 'v5.1.2';
const SHA256 = '6866c877d39cba9c357620878839b336d569f8c662d3cfab4cb1dbe2d39c977f';
// A hundredth of a degree is about a kilometre: finer than the 1:110m outlines themselves.
const STEPS_PER_DEGREE = 100;
// A place in the middle of Crimea.
const CRIMEA = [34.4, 45.2];

const [input] = process.argv.slice(2);
if (input === undefined) throw new Error('Usage: node scripts/generate-map.mjs <ne_110m_admin_0_countries.geojson>');
const bytes = readFileSync(input);
const digest = createHash('sha256').update(bytes).digest('hex');
if (digest !== SHA256) throw new Error(`${input} is not the file of Natural Earth ${RELEASE}: its SHA-256 is ${digest}, not ${SHA256}`);

const { features } = JSON.parse(bytes.toString('utf8'));
const stepped = ([longitude, latitude]) => [Math.round(longitude * STEPS_PER_DEGREE), Math.round(latitude * STEPS_PER_DEGREE)];
const same = (a, b) => a[0] === b[0] && a[1] === b[1];

const countries = features.map(({ properties, geometry }) => ({
  // Kosovo, Northern Cyprus and Somaliland have no ISO code, and take Natural Earth's own.
  id: properties.ISO_A3_EH === '-99' ? properties.ADM0_A3 : properties.ISO_A3_EH,
  name: properties.NAME_LONG,
  // Rings as steps, without their repeated last place or places the steps make equal. A speck that the
  // steps leave with fewer than three places is dropped: North Korea has one, under a metre across.
  polygons: (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
    .map((polygon) => polygon.map((ring) => ring.map(stepped).slice(0, -1).filter((place, i, all) => !same(place, all.at(i - 1)))))
    .filter(([outer]) => outer.length >= 3)
    .map(([outer, ...holes]) => [outer, ...holes.filter((hole) => hole.length >= 3)]),
}));

const holds = (ring, [x, y]) => ring.reduce((inside, [x1, y1], i) => {
  const [x0, y0] = ring.at(i - 1);
  return y1 > y !== y0 > y && x < ((x0 - x1) * (y - y1)) / (y0 - y1) + x1 ? !inside : inside;
}, false);
const countryOf = (id) => countries.find((country) => country.id === id);
const [russia, ukraine] = [countryOf('RUS'), countryOf('UKR')];
const crimea = russia.polygons.filter(([outer]) => holds(outer, CRIMEA.map((degrees) => degrees * STEPS_PER_DEGREE)));
if (crimea.length !== 1) throw new Error(`Expected one of Russia's polygons to hold Crimea, found ${crimea.length}`);
russia.polygons = russia.polygons.filter((polygon) => polygon !== crimea[0]);
ukraine.polygons.push(crimea[0]);

const ids = new Set(countries.map(({ id }) => id));
if (ids.size !== countries.length || ids.has('-99')) throw new Error('Every country needs an id of its own');

// Arcs: every ring is cut where more than two borders meet, so that each border is written once.
const rings = countries.flatMap(({ polygons }) => polygons.flat());
const keyOf = (place) => place.join(' ');
const neighbours = new Map();
for (const ring of rings) ring.forEach((place, i) => {
  const around = neighbours.get(keyOf(place)) ?? new Set();
  neighbours.set(keyOf(place), around.add(keyOf(ring.at(i - 1))).add(keyOf(ring[(i + 1) % ring.length])));
});
/** Whether borders meet at a place: more than two others are next to it. */
const isNode = (place) => neighbours.get(keyOf(place)).size > 2;

const arcs = [];
const arcOf = new Map();
/** The index of an arc, or of the one it runs backwards along, as TopoJSON writes it. */
function indexOf(arc) {
  const [forwards, backwards] = [arc, arc.toReversed()].map((places) => places.map(keyOf).join('|'));
  if (arcOf.has(forwards)) return arcOf.get(forwards);
  if (arcOf.has(backwards)) return ~arcOf.get(backwards);
  arcOf.set(forwards, arcs.length);
  return arcs.push(arc) - 1;
}
function arcsOf(ring) {
  const first = ring.findIndex((place) => isNode(place));
  // A ring that meets nothing starts at its lowest place, so that a second use of it, as a hole, matches.
  const start = first >= 0 ? first : ring.reduce((low, place, i) => (keyOf(place) < keyOf(ring[low]) ? i : low), 0);
  const turned = [...ring.slice(start), ...ring.slice(0, start), ring[start]];
  const found = [];
  let from = 0;
  turned.forEach((place, i) => {
    if (i > 0 && (i === turned.length - 1 || isNode(place))) {
      found.push(indexOf(turned.slice(from, i + 1)));
      from = i;
    }
  });
  return found;
}
const geometries = countries.map(({ id, name, polygons }) => ({ type: 'MultiPolygon', id, properties: { name }, arcs: polygons.map((polygon) => polygon.map(arcsOf)) }));
const deltas = arcs.map((arc) => arc.map(([x, y], i) => (i === 0 ? [x, y] : [x - arc[i - 1][0], y - arc[i - 1][1]])));

const list = (items) => `[\n${items.map((item) => `    ${JSON.stringify(item)},\n`).join('')}  ]`;
const text = `// Generated by scripts/generate-map.mjs from Natural Earth ${RELEASE}, ne_110m_admin_0_countries.geojson
// (SHA-256 ${SHA256}). Do not edit.
//
// Made with Natural Earth, which is in the public domain. Its borders follow who controls a place. One
// is changed: Crimea belongs to Ukraine here.
import { frozen } from '@borrowdale/core/internal';
import type { Topology } from './types.js';

/**
 * ${countries.length} countries and territories at 1:110m, to a hundredth of a degree. Their ids are ISO 3166-1 alpha-3
 * codes; Kosovo (KOS), Northern Cyprus (CYN) and Somaliland (SOL) have none, and take Natural Earth's own.
 */
export const countries: Topology = frozen({
  type: 'Topology',
  transform: { scale: [${1 / STEPS_PER_DEGREE}, ${1 / STEPS_PER_DEGREE}], translate: [0, 0] },
  objects: { countries: { type: 'GeometryCollection', geometries: ${list(geometries)} } },
  arcs: ${list(deltas)},
});
`;
writeFileSync(new URL('../packages/geo/src/countries-110m.ts', import.meta.url), text);
console.log(`${countries.length} countries, ${rings.length} rings of ${rings.flat().length} places, written as ${arcs.length} arcs of ${deltas.flat().length}, ${Math.round(text.length / 1000)} KB`);
