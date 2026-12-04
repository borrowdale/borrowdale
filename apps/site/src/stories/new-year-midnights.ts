import midnights from '../../../examples/data-stories/new-year-midnights/specs/08-new-year.json';
import midnightsPackage from '../../../examples/data-stories/new-year-midnights/package.json';
import { story as figure } from '../../../examples/data-stories/new-year-midnights/story.mjs';
import { spec, milestones, pinned, type Story, type StoryChart } from './shared';

const newYear = spec(midnights);
const firstMidnight = Date.UTC(2026, 11, 31, 10);
const newYearMidnightsChart: StoryChart = { name: 'new-year-midnights', title: 'Local midnight on one clock', note: 'Hours since midnight on Kiritimati.', spec: newYear };
export const newYearMidnights: Story = {
  slug: 'new-year-midnights',
  edition: '08',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See five New Year midnights, from Kiritimati to Honolulu, on one hand-drawn UTC timeline: the first and the last are 24 hours apart.',
  finding:
    'The year 2027 begins first on Kiritimati, at 10:00 UTC on 31 December 2026. Tokyo follows 5 hours later, Budapest after 13, New York after 19 and Honolulu after 24, at the same UTC time as Kiritimati one day later.',
  date: '31 December 2026 – 1 January 2027',
  figure: {
    file: figure.file,
    width: 1200,
    height: 956,
    alt: 'Five diamond markers show local midnight on 1 January 2027. Kiritimati is hour zero. Moving right, Tokyo is at hour 5, Budapest 13, New York 19 and Honolulu 24. Kiritimati and Honolulu reach the new year at the same UTC clock time on successive dates.',
  },
  how: [
    'An `xRange` item with a start and no end draws a single mark, a milestone, rather than a bar. Each row is a city, and the axis counts hours since midnight on Kiritimati.',
    'With every midnight on one shared clock, time zones become distances: the gap between two diamonds is the time between two celebrations.',
  ],
  charts: [newYearMidnightsChart],
  tables: [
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
    'Midnight on 1 January 2027 in Pacific/Kiritimati, Asia/Tokyo, Europe/Budapest, America/New_York and Pacific/Honolulu is converted to UTC with the IANA Time Zone Database, then measured from Kiritimati’s midnight, 10:00 UTC on 31 December 2026. These are civil-time rules, which can change; check them again before reusing the offsets for another year.',
  sources: [
    { label: 'IANA Time Zone Database', url: 'https://www.iana.org/time-zones' },
    { label: 'Time zone data and its terms', url: 'https://www.iana.org/time-zones/tz-link' },
  ],
  credit: 'Civil time offsets from the IANA Time Zone Database.',
  licenceCredit: 'IANA Time Zone Database',
  packages: pinned(midnightsPackage),
};
