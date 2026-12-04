import apollo from '../../../examples/data-stories/apollo-11-timeline/specs/05-apollo.json';
import apolloPackage from '../../../examples/data-stories/apollo-11-timeline/package.json';
import { story as figure } from '../../../examples/data-stories/apollo-11-timeline/story.mjs';
import { spec, spans, pinned, twoPlaces, duration, type Story, type StoryChart } from './shared';

const mission = spec(apollo);
const apollo11Intervals: StoryChart = { name: 'apollo-11-intervals', title: 'Two intervals on one mission clock', note: 'Hours since launch.', spec: mission };
export const apollo11Timeline: Story = {
  slug: 'apollo-11-timeline',
  edition: '05',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See Apollo 11’s stay on the Moon and the hatch-open time of the moonwalk as two hand-drawn bars on one mission clock, from NASA’s timeline.',
  finding:
    'Apollo 11’s lunar module, Eagle, was on the Moon for 21 hours 36 minutes on 20 and 21 July 1969. Its hatch was open for 2 hours 32 minutes of that stay, less than an eighth of it.',
  date: '20–21 July 1969',
  figure: {
    file: figure.file,
    width: 1200,
    height: 880,
    alt: 'Two horizontal bars on an axis in hours since Apollo 11 launch. Eagle’s surface stay spans about hours 102.76–124.37. The shorter hatch-open interval sits inside it, at about hours 109.13–111.65. NASA chronology, 20–21 July 1969.',
  },
  how: [
    'An `xRange` chart draws each interval as a bar from its start to its end. Both bars share one axis, hours since launch, so the shorter one sits inside the longer one exactly where it happened.',
    'Measuring in hours since launch, rather than clock times, keeps the axis continuous across midnight and across time zones.',
  ],
  charts: [apollo11Intervals],
  tables: [
    {
      caption: 'Intervals, in hours since launch',
      columns: ['Interval', 'From (h)', 'To (h)', 'Duration'],
      rows: spans(mission, 'Mission intervals').map(({ row, from, to }) => [row, twoPlaces(from), twoPlaces(to), duration(to - from)]),
    },
  ],
  method:
    'Four event times from NASA’s timeline, in hours, minutes and seconds since launch: landing at 102:45:39.9, hatch open at 109:07:33, hatch closed at 111:39:13 and lift-off at 124:22:00.79. They are converted to decimal hours, and each duration is the difference between two of them, rounded to the minute. Hatch opening and closing mark the moonwalk here.',
  sources: [{ label: 'NASA, Apollo by the Numbers: Apollo 11 Timeline', url: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm' }],
  credit: 'Data: NASA, Apollo by the Numbers: Apollo 11 Timeline.',
  licenceCredit: 'Apollo by the Numbers',
  packages: pinned(apolloPackage),
};
