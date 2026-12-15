// Works out how many people reach midnight on 1 January 2027 in each hour after Kiritimati does,
// by World Bank region, and writes those totals into specs/08-new-year.json. The figure itself only
// reads that spec; run this to check the numbers or to update them from newer downloads.
//
// Usage, with Node.js 24, in this folder:
//   node population.mjs POPULATION_JSON ECONOMIES_JSON CITIES_TXT
// where the three files are, as downloaded:
//   https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?date=2025&format=json&per_page=20000
//   https://api.worldbank.org/v2/country?format=json&per_page=500
//   cities500.txt, from https://download.geonames.org/export/dump/cities500.zip
import { readFileSync, writeFileSync } from 'node:fs';

const [populationFile, economiesFile, citiesFile, ...extra] = process.argv.slice(2);
if (!citiesFile || extra.length) throw new Error('Usage: node population.mjs POPULATION_JSON ECONOMIES_JSON CITIES_TXT');

const YEAR = '2025';
const HOURS = 26;
// Regions bottom to top, in the order New Year reaches them.
const REGIONS = [
  'East Asia & Pacific',
  'South Asia',
  'Europe & Central Asia',
  'Middle East, North Africa, Afghanistan & Pakistan',
  'Sub-Saharan Africa',
  'Latin America & Caribbean',
  'North America',
];
// Offsets that the time zone database's release 2026f gives for that night and that Node.js 24's
// bundled time zone data (2026e) predates: Cuba keeps -04 through the winter, and Inuvik moved to -06.
const CORRECTIONS = new Map([['America/Havana', -240], ['America/Inuvik', -360]]);
// GeoNames place codes that would count people twice or not at all: sections of a place, and
// historical, abandoned, destroyed or religious-centre places.
const SKIPPED_PLACES = new Set(['PPLX', 'PPLH', 'PPLQ', 'PPLW', 'PPLCH']);
// The World Bank's Channel Islands are two countries in GeoNames.
const GEONAMES_CODES = { JG: ['JE', 'GG'] };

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
const hourOf = (zone) => Math.floor((kiritimati - offsetMinutes(zone)) / 60);

// People in GeoNames places, by country and by the hour their midnight falls in.
const places = new Map();
for (const line of readFileSync(citiesFile, 'utf8').split('\n')) {
  if (!line) continue;
  const fields = line.split('\t');
  const [code, country, people, zone] = [fields[7], fields[8], Number(fields[14]), fields[17]];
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
  for (const code of GEONAMES_CODES[economy.iso2Code] ?? [economy.iso2Code]) {
    (places.get(code) ?? []).forEach((value, hour) => { shares[hour] += value; });
  }
  const placed = shares.reduce((sum, value) => sum + value, 0);
  if (people === undefined || placed === 0 || !totals.has(region)) {
    throw new Error(`No ${YEAR} population, places or known region for ${economy.name}`);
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
  stack: 'people',
  curve: 'monotone',
  data: totals.get(region).map((value) => Math.round(value / 1e4) / 100),
}));
writeFileSync(specFile, `${JSON.stringify(spec, null, 2)}\n`);
console.log(`${economies} economies, ${(world / 1e9).toFixed(3)} billion people in ${YEAR}; time zone data ${process.versions.tz}`);
