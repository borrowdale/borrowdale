import daylightYear from '../../../examples/data-stories/christmas-daylight/specs/07-christmas.json';
import daylightChristmas from '../../../examples/data-stories/christmas-daylight/specs/07-christmas-clock.json';
import daylightPackage from '../../../examples/data-stories/christmas-daylight/package.json';
import { story as figure } from '../../../examples/data-stories/christmas-daylight/story.mjs';
import type { ChartSpec } from '@borrowdale/charts';
import { spec, values, spans, pinned, twoPlaces, months, month, at, clock, duration, type Story, type StoryChart } from './shared';

const year = spec(daylightYear);
const christmas = spec(daylightChristmas);
const cities = ['Reykjavík', 'Budapest', 'Cape Town'] as const;
const daylightOf = (city: string) => values(year, 'polarLine', city);
/** Daylight on the 25th of each month as a polar heatmap: one ring per city, months clockwise. */
export function daylightRings(yearSpec: ChartSpec): ChartSpec {
  const rings: ChartSpec = {
    width: 560,
    height: 560,
    fontSize: 16,
    colorAxis: { type: 'linear', title: 'Hours of daylight', min: 0, max: 24, format: { suffix: ' h' } },
    axes: {
      angle: { type: 'band', categories: [...months], startAngle: 30, endAngle: 360 },
      radius: { type: 'band', categories: [...cities], innerRadius: 0.25 },
    },
    series: [
      {
        type: 'polarHeatmap',
        name: 'Daylight',
        data: cities.flatMap((city) =>
          values(yearSpec, 'polarLine', city).map(
            (hours, i): [string, string, number] => [month(i), city, Math.round(hours * 100) / 100],
          ),
        ),
      },
    ],
  };
  return rings;
}
const daylightAroundTheYear: StoryChart = { name: 'daylight-around-the-year', title: 'Daylight on the 25th of each month', note: 'Hours; the outer ring is 24 hours.', spec: year };
const christmasSunriseToSunset: StoryChart = { name: 'christmas-sunrise-to-sunset', title: 'Sunrise to sunset on Christmas Day', note: 'Local civil time in each city.', spec: christmas };
const daylightRingsChart: StoryChart = { name: 'daylight-rings', title: 'Daylight on the 25th of each month, as rings of colour', note: 'Hours of daylight, one ring per city.', spec: daylightRings(year) };
export const christmasDaylight: Story = {
  slug: 'christmas-daylight',
  edition: '07',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Follow 2026 daylight around a hand-drawn twelve-month circle for Reykjavík, Budapest and Cape Town, and see sunrise to sunset on Christmas Day in each.',
  finding:
    'On 25 December 2026, Cape Town gets about 14 hours 25 minutes of daylight and Reykjavík 4 hours 8 minutes. Follow the year round to June and the order reverses.',
  date: '2026',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1393,
    alt: 'Circular diagram shows predicted daylight on the 25th of every month in 2026 for Reykjavík, Budapest and Cape Town. Reykjavík’s curve is longest in June, Cape Town’s in December. Christmas sunrise to sunset in local time is approximately 11:25–15:33, 07:32–15:58 and 05:35–20:00 respectively.',
  },
  how: [
    'The circle is a `polarLine` chart. Months run clockwise, and the distance from the centre is the hours of daylight on the 25th, so each city’s year is one closed loop.',
    'The lower chart is an `xRange` chart of Christmas Day itself: one bar per city, from sunrise to sunset in local time.',
  ],
  charts: [
    daylightAroundTheYear,
    christmasSunriseToSunset,
  ],
  view: {
    label: 'Draw the year as',
    options: [
      { value: 'rings', label: 'Rings of colour', note: 'The same daylight hours as rings of colour, one per city, from a polar heatmap.', chart: daylightRingsChart },
      { value: 'lines', label: 'Lines around the year', note: 'The drawing in the figure: each city’s year as one loop, from a `polarLine` chart.', chart: daylightAroundTheYear },
    ],
  },
  tables: [
    {
      caption: 'Hours of daylight on the 25th of each month, 2026',
      columns: ['Month', ...cities.map((c) => `${c} (h)`)],
      rows: months.map((m, i) => [m, ...cities.map((c) => twoPlaces(at(daylightOf(c), i)))]),
    },
    {
      caption: 'Christmas Day, local time',
      columns: ['City', 'Sunrise', 'Sunset', 'Daylight'],
      rows: cities.map((city) => {
        const [day] = spans(christmas, city);
        if (!day) throw new Error(`No Christmas Day for ${city}.`);
        return [city, clock(day.from), clock(day.to), duration(day.to - day.from)];
      }),
    },
  ],
  method:
    'Sunrise and sunset are calculated with SunCalc 1.9.0 at 12:00 UTC on the 25th of each month of 2026, for an observer at sea level in Reykjavík (64.15, −21.94), Budapest (47.50, 19.04) and Cape Town (−33.92, 18.42). Daylight is sunset minus sunrise. Local times use the December offsets from UTC of +0, +1 and +2 hours. Times and durations are rounded to the minute separately, and every estimate assumes a level horizon.',
  sources: [{ label: 'SunCalc 1.9.0 and its licence', url: 'https://github.com/mourner/suncalc/tree/v1.9.0' }],
  credit: 'Solar estimates calculated with SunCalc 1.9.0.',
  licenceCredit: 'SunCalc',
  packages: pinned(daylightPackage),
};
