import apollo from '../../../examples/data-stories/apollo-11-timeline/specs/05-apollo.json';
import surface from '../../../examples/data-stories/apollo-11-timeline/specs/05-apollo-surface.json';
import apolloPackage from '../../../examples/data-stories/apollo-11-timeline/package.json';
import { story as figure } from '../../../examples/data-stories/apollo-11-timeline/story.mjs';
import { hierarchyPath } from '@borrowdale/charts';
import { spec, spans, leaves, pinned, twoPlaces, duration, type Story, type StoryChart } from './shared';

const mission = spec(apollo);
const stay = spec(surface);
const parts = leaves(mission, 'Apollo 11');
// Each part starts where the one before it ends, counted from launch.
const starts = parts.map((_, i) => parts.slice(0, i).reduce((sum, part) => sum + part.value, 0));
const apollo11Mission: StoryChart = { name: 'apollo-11-mission', title: 'The whole mission, clockwise from liftoff', note: 'Angle is time; each ring splits the one inside it.', spec: mission };
const apollo11Intervals: StoryChart = { name: 'apollo-11-intervals', title: 'The stay on the Moon, on the same clock', note: 'Hours since launch.', spec: stay };
export const apollo11Timeline: Story = {
  slug: 'apollo-11-timeline',
  edition: '05',
  kicker: figure.section,
  title: figure.headline,
  description:
    'See all 195 hours of Apollo 11 as a hand-drawn sunburst, from liftoff to splashdown, with Eagle’s stay on the Moon and the moonwalk broken out, from NASA’s timeline.',
  finding:
    'Apollo 11’s lunar module, Eagle, was on the Moon for 21 hours 36 minutes on 20 and 21 July 1969. Its hatch was open for 2 hours 32 minutes of that stay, less than an eighth of it, in a mission of 195 hours 19 minutes from liftoff to splashdown.',
  date: '16–24 July 1969',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1535,
    alt: 'A sunburst of the Apollo 11 mission, clockwise from liftoff at the top. The inner ring splits the 195 hours 19 minutes into Earth orbit, 2 hours 50 minutes; outbound, 73 hours; at the Moon, 59 hours 34 minutes; and homebound, 59 hours 55 minutes. The middle ring splits each of those, and an outer ring splits Eagle’s 21 hours 36 minutes on the Moon into before the moonwalk, the 2 hours 32 minutes with the hatch open, and after. Below, two bars on an axis in hours since launch show the stay on the Moon, about hours 102.76 to 124.37, and the hatch open inside it, about hours 109.13 to 111.65.',
  },
  how: [
    'A `hierarchy` series with `display: \'sunburst\'` draws each part of the mission as a ring segment whose angle is its share of the time. With `sort: false` the segments keep the order of the mission, so the rings read clockwise from liftoff like a clock.',
    'An `xRange` chart below draws the stay on the Moon and the moonwalk as bars on one axis, hours since launch, so the shorter one sits inside the longer one exactly where it happened.',
  ],
  charts: [apollo11Mission, apollo11Intervals],
  tables: [
    {
      caption: 'The parts of the mission, in hours since launch',
      columns: ['Part', 'From (h)', 'To (h)', 'Duration'],
      rows: parts.map(({ path, value }, i) => [hierarchyPath(path), twoPlaces(starts[i] ?? 0), twoPlaces((starts[i] ?? 0) + value), duration(value)]),
    },
    {
      caption: 'Intervals, in hours since launch',
      columns: ['Interval', 'From (h)', 'To (h)', 'Duration'],
      rows: [...spans(stay, 'On the Moon'), ...spans(stay, 'Hatch open')].map(({ row, from, to }) => [row, twoPlaces(from), twoPlaces(to), duration(to - from)]),
    },
  ],
  method:
    'Fourteen event times from NASA’s timeline, in hours, minutes and seconds since launch, mark where each part of the mission ends and the next begins: liftoff at 000:00:00, Earth orbit insertion at 000:11:49.33, translunar injection at 002:50:13.03, the spacecraft’s ejection from the rocket stage at 004:17:03, lunar orbit insertion at 075:49:50.37, undocking at 100:12:00, landing at 102:45:39.9, hatch open at 109:07:33, hatch closed at 111:39:13, liftoff from the Moon at 124:22:00.79, docking at 128:03:00, transearth injection at 135:23:42.28, command and service module separation at 194:49:12.7 and splashdown at 195:18:35. They are converted to decimal hours, and each duration is the difference between two of them, rounded to the minute. Hatch opening and closing mark the moonwalk here.',
  sources: [{ label: 'NASA, Apollo by the Numbers: Apollo 11 Timeline', url: 'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029/Apollo_11i_Timeline.htm' }],
  credit: 'Data: NASA, Apollo by the Numbers: Apollo 11 Timeline.',
  licenceCredit: 'Apollo by the Numbers',
  packages: pinned(apolloPackage),
};
