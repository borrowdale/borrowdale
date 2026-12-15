// Works out how many people reach midnight on 1 January 2027 in each hour after Kiritimati does,
// by World Bank region, and writes those totals into specs/08-new-year.json. The figure itself only
// reads that spec; run this to check the numbers or to update them from newer downloads.
//
// Usage, with Node.js 24 whose time zone data is 2026e or later (`node -p process.versions.tz`), in this folder:
//   node population.mjs POPULATION_JSON ECONOMIES_JSON CITIES_TXT
// where the three files are, as downloaded:
//   https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?date=2025&format=json&per_page=20000
//   https://api.worldbank.org/v2/country?format=json&per_page=500
//   cities500.txt, from https://download.geonames.org/export/dump/cities500.zip
import { readFileSync, writeFileSync } from 'node:fs';

const [populationFile, economiesFile, citiesFile, ...extra] = process.argv.slice(2);
if (!citiesFile || extra.length) throw new Error('Usage: node population.mjs POPULATION_JSON ECONOMIES_JSON CITIES_TXT');
// Every offset but Cuba's comes from the time zone data built into Node.js, and older data gives other
// totals: in 2026 Morocco, Alberta, British Columbia, Manitoba and the Northwest Territories changed
// their winter offsets.
const TIME_ZONE_DATA = '2026e';
if (!(process.versions.tz >= TIME_ZONE_DATA)) {
  throw new Error(`Needs time zone data ${TIME_ZONE_DATA} or later; this Node.js has ${process.versions.tz}.`);
}

const YEAR = '2025';
const HOURS = 26;
// Regions, drawn bottom to top in this order.
const REGIONS = [
  'East Asia & Pacific',
  'South Asia',
  'Europe & Central Asia',
  'Middle East, North Africa, Afghanistan & Pakistan',
  'Sub-Saharan Africa',
  'Latin America & Caribbean',
  'North America',
];
// The palette's seventh colour, a yellow, is too pale on the figure's paper, so North America takes the
// palette's darker shade of it. That shade comes close to Sub-Saharan Africa's vermilion for readers
// who cannot see red, so North America also takes its own hatching angle, 49 degrees, at right angles
// to the -41 degrees the other regions are hatched at.
const REGION_LOOKS = new Map([['North America', { color: '#7f7923', style: { hachureAngle: 49 } }]]);
// Release 2026f of the time zone database, newer than 2026e, keeps Cuba on -04 through the winter.
const CORRECTIONS = new Map([['America/Havana', -240]]);
// GeoNames place codes skipped: sections of a place, which repeat its people, and historical, abandoned
// or destroyed places. Other overlaps remain: a city and its districts can both be listed, as New York
// City and its five boroughs are, so a country's split between its zones is an estimate.
const SKIPPED_PLACES = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW']);
// Economies that GeoNames lists as several countries: the World Bank's Channel Islands are Jersey and
// Guernsey, and its France includes the five overseas departments.
const GEONAMES_CODES = new Map([['JG', ['JE', 'GG']], ['FR', ['FR', 'GP', 'MQ', 'GF', 'RE', 'YT']]]);

const [, populationRows] = JSON.parse(readFileSync(populationFile, 'utf8'));
const [, economyRows] = JSON.parse(readFileSync(economiesFile, 'utf8'));
const population = new Map(
  populationRows.filter((row) => row.date === YEAR && row.value !== null).map((row) => [row.countryiso3code, row.value]),
);

// A zone's offset from UTC in minutes during that night; no zone changes its offset then.
const offsets = new Map();
function offsetMinutes(zone) {
  if (CORRECTIONS.has(zone)) return CORRECTIONS.get(zone);
  if (!offsets.has(zone)) {
    const name = new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' })
      .formatToParts(Date.UTC(2026, 11, 31, 12))
      .find((part) => part.type === 'timeZoneName').value;
    const match = /^GMT(?:([+-])(\d{2}):(\d{2}))?$/.exec(name);
    if (!match) throw new Error(`Cannot read the offset of ${zone}: ${name}`);
    const minutes = match[1] ? Number(match[2]) * 60 + Number(match[3]) : 0;
    offsets.set(zone, match[1] === '-' ? -minutes : minutes);
  }
  return offsets.get(zone);
}
const kiritimati = offsetMinutes('Pacific/Kiritimati');
// The hour, counted from midnight on Kiritimati, in which a zone's midnight falls.
function hourOf(zone) {
  const hour = Math.floor((kiritimati - offsetMinutes(zone)) / 60);
  if (!(hour >= 0 && hour < HOURS)) throw new Error(`${zone} reaches midnight outside the ${HOURS} hours drawn.`);
  return hour;
}

// People in GeoNames places, by country and by the hour their midnight falls in.
const places = new Map();
for (const line of readFileSync(citiesFile, 'utf8').split('\n')) {
  if (!line) continue;
  const fields = line.split('\t');
  const [code, country, people, zone] = [fields[7], fields[8], Number(fields[14]), fields[17]];
  if (!Number.isFinite(people)) throw new Error(`The place ${fields[0]} has no readable population: ${fields[14]}`);
  if (SKIPPED_PLACES.has(code) || !(people > 0) || !zone) continue;
  const hours = places.get(country) ?? new Array(HOURS).fill(0);
  hours[hourOf(zone)] += people;
  places.set(country, hours);
}

// Each economy's population, split between hours as its places' populations are.
const totals = new Map(REGIONS.map((region) => [region, new Array(HOURS).fill(0)]));
let world = 0;
let economies = 0;
for (const economy of economyRows) {
  const region = economy.region.value.trim();
  if (region === 'Aggregates') continue;
  const people = population.get(economy.id);
  const shares = new Array(HOURS).fill(0);
  for (const code of GEONAMES_CODES.get(economy.iso2Code) ?? [economy.iso2Code]) {
    (places.get(code) ?? []).forEach((value, hour) => { shares[hour] += value; });
  }
  const placed = shares.reduce((sum, value) => sum + value, 0);
  if (!(Number.isFinite(people) && people > 0) || placed === 0 || !totals.has(region)) {
    throw new Error(`No positive ${YEAR} population, places or known region for ${economy.name}`);
  }
  shares.forEach((value, hour) => { totals.get(region)[hour] += (people * value) / placed; });
  world += people;
  economies += 1;
}

const specFile = new URL('./specs/08-new-year.json', import.meta.url);
const spec = JSON.parse(readFileSync(specFile, 'utf8'));
// Millions of people, to the nearest 10,000.
spec.series = REGIONS.map((region) => ({
  type: 'area',
  name: region,
  ...REGION_LOOKS.get(region),
  stack: 'people',
  curve: 'monotone',
  data: totals.get(region).map((value) => Math.round(value / 1e4) / 100),
}));
writeFileSync(specFile, `${JSON.stringify(spec, null, 2)}\n`);
console.log(`${economies} economies, ${(world / 1e9).toFixed(3)} billion people in ${YEAR}; time zone data ${process.versions.tz}`);
