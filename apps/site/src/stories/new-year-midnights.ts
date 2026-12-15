import population from '../../../examples/data-stories/new-year-midnights/specs/08-new-year.json';
import midnights from '../../../examples/data-stories/new-year-midnights/specs/08-new-year-cities.json';
import midnightsPackage from '../../../examples/data-stories/new-year-midnights/package.json';
import { story as figure } from '../../../examples/data-stories/new-year-midnights/story.mjs';
import { spec, values, milestones, pinned, axisLabel, type Story, type StoryChart } from './shared';

const stream = spec(population);
const newYear = spec(midnights);
const firstMidnight = Date.UTC(2026, 11, 31, 10);
const regions = stream.series.map((s) => s.name ?? '');
const byRegion = regions.map((region) => values(stream, 'area', region));
const regionTotals = byRegion.map((row) => row.reduce((sum, value) => sum + value, 0));
const oneDecimal = new Intl.NumberFormat('en', { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format;
const newYearPopulationChart: StoryChart = { name: 'new-year-population', title: 'People reaching midnight in each hour, by region', note: 'Millions of people, by hours since midnight on Kiritimati.', spec: stream };
const newYearMidnightsChart: StoryChart = { name: 'new-year-midnights', title: 'Five midnights on the same clock', note: 'Hours since midnight on Kiritimati.', spec: newYear };
export const newYearMidnights: Story = {
  slug: 'new-year-midnights',
  edition: '08',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See the world reach 2027 hour by hour, as a hand-drawn stream graph of population by region, with five city midnights from Kiritimati to Honolulu on the same clock.',
  finding:
    'From China’s midnight, 6 hours after Kiritimati’s, to India’s, 2½ hours later, more than 3.8 billion people reach 2027: 47% of the 8.19 billion people in the 217 economies the World Bank lists. The year begins first on Kiritimati, at 10:00 UTC on 31 December 2026, and Honolulu reaches midnight 24 hours after it.',
  date: '31 December 2026 – 1 January 2027',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1566,
    alt: 'A stream graph of the people reaching midnight on 1 January 2027 in each hour after Kiritimati, layered by World Bank region. It is nearly flat for the first five hours, then rises to two tall peaks: East Asia and the Pacific at hour 6, with 1.6 billion people, and South Asia at hour 8, with 1.7 billion. Smaller swells follow for Europe, the Middle East and Africa from hours 9 to 14, then Latin America and North America from hours 17 to 22. Below, five diamonds mark local midnight in Kiritimati at hour 0, Tokyo at 5, Budapest at 13, New York at 19 and Honolulu at 24.',
  },
  how: [
    'Seven `area` series share a `stack`, and the value axis takes `baseline: \'silhouette\'`, so each hour’s layers are centred on one line: a stream graph. The thicker a layer, the more people of that region reach midnight in that hour.',
    'Below it, an `xRange` item with a start and no end draws a milestone, a single diamond, for each city on the same clock: the gap between two diamonds is the time between two celebrations.',
  ],
  charts: [newYearPopulationChart, newYearMidnightsChart],
  tables: [
    {
      caption: 'People reaching midnight in each hour, millions',
      columns: ['Hours after Kiritimati', ...regions, 'All regions'],
      rows: [
        ...byRegion[0]!.map((_, hour) => {
          const counts = byRegion.map((row) => row[hour] ?? 0);
          return [axisLabel(stream, 'x', hour), ...counts.map(oneDecimal), oneDecimal(counts.reduce((sum, value) => sum + value, 0))];
        }),
        ['All hours', ...regionTotals.map(oneDecimal), oneDecimal(regionTotals.reduce((sum, value) => sum + value, 0))],
      ],
    },
    {
      caption: 'Local midnight on 1 January 2027',
      columns: ['City', 'Midnight in UTC', 'Hours after Kiritimati'],
      rows: milestones(newYear, 'New Year at local midnight').map(({ row, at: hours }) => {
        const utc = new Date(firstMidnight + hours * 3_600_000).toISOString();
        return [row, `${utc.slice(0, 10)} ${utc.slice(11, 16)}`, String(hours)];
      }),
    },
  ],
  method:
    'Each of the 217 economies the World Bank lists takes its 2025 population. Its people are split between the hours in which their midnight falls as the people of its GeoNames places are, places of 500 or more each with its time zone, so the United States, for example, is split between its six zones, and France’s overseas departments count in their own. GeoNames lists some people twice, a city and its districts, as New York City and its boroughs are, and its place populations come from different years, so a country’s split between its zones is an estimate: the hourly figures of countries with several zones, such as the United States, can be off by millions. Each zone’s offset that night comes from the IANA Time Zone Database, release 2026f, which keeps Cuba at UTC−4. Hours are counted from Kiritimati’s midnight, 10:00 UTC on 31 December 2026, and each hour holds the midnights that fall in it: India’s, 8½ hours after Kiritimati’s, counts in hour 8. The populations are added up by World Bank region, in millions; the stream joins the hourly totals with a smooth curve. Places in Taiwan, Western Sahara and a few small territories, which the World Bank does not list as economies, are not counted; the World Bank’s own world total for 2025 is 8.22 billion. The World Bank and GeoNames files were downloaded on 15 December 2026. Both are updated over time, so `population.mjs`, in the source folder, works out these totals again only from those downloads; newer ones give slightly different totals. City midnights convert local midnight in Pacific/Kiritimati, Asia/Tokyo, Europe/Budapest, America/New_York and Pacific/Honolulu to UTC in the same way. Civil time rules can change; check them again before reusing the offsets for another year.',
  sources: [
    { label: 'World Bank: population, total (SP.POP.TOTL)', url: 'https://data.worldbank.org/indicator/SP.POP.TOTL' },
    { label: 'World Bank: economies and their regions', url: 'https://datahelpdesk.worldbank.org/knowledgebase/articles/906519-world-bank-country-and-lending-groups' },
    { label: 'GeoNames: places of 500 or more people (cities500)', url: 'https://download.geonames.org/export/dump/' },
    { label: 'Licence of the World Bank and GeoNames data: CC BY 4.0', url: 'https://creativecommons.org/licenses/by/4.0/' },
    { label: 'IANA Time Zone Database', url: 'https://www.iana.org/time-zones' },
    { label: 'Time zone data and its terms', url: 'https://www.iana.org/time-zones/tz-link' },
  ],
  credit: 'Data: World Bank population, CC BY 4.0; GeoNames, CC BY 4.0; civil time offsets from the IANA Time Zone Database.',
  licenceCredit: 'GeoNames',
  packages: pinned(midnightsPackage),
};
