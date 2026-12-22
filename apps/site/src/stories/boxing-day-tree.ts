import treeSpec from '../../../examples/data-stories/boxing-day-tree/specs/14-boxing-day.json';
import clubsSpec from '../../../examples/data-stories/boxing-day-tree/specs/14-boxing-day-clubs.json';
import results from '../../../examples/data-stories/boxing-day-tree/matches.json';
import treePackage from '../../../examples/data-stories/boxing-day-tree/package.json';
import { story as figure } from '../../../examples/data-stories/boxing-day-tree/story.mjs';
import type { ChartSpec } from '@borrowdale/charts';
import { spec, points, pinned, twoPlaces, type Story, type StoryChart } from './shared';

const tree = spec(treeSpec);
const clubs = spec(clubsSpec);
const { boxingDay, otherDays } = results;
const whole = new Intl.NumberFormat('en').format;
const goalsIn = (m: (typeof boxingDay)[number]) => m.homeGoals + m.awayGoals;
const boxingDayGoals = boxingDay.reduce((sum, m) => sum + goalsIn(m), 0);

// The number of goals of the row each mark hangs on. A bauble hangs a little above or below it.
const rowsHolding = (type: 'scatter' | 'bubble', name: string) => points(tree, type, name).map(([, y]) => Math.round(y));
/** The rows of the home wins, the star among them, of the draws and of the away wins. */
const drawn = [
  [...rowsHolding('scatter', 'Home win'), ...rowsHolding('bubble', 'Star')],
  rowsHolding('scatter', 'Draw'),
  rowsHolding('scatter', 'Away win'),
];
/** The marks on the rows chosen, by result, and all of them. */
function branchRow(label: string, holds: (goals: number) => boolean) {
  const counts = drawn.map((rows) => rows.filter(holds).length);
  return [label, ...counts, counts.reduce((sum, n) => sum + n, 0)].map(String);
}

/** Every match twice, once from each club's side. */
const sides = boxingDay.flatMap((m) => [
  { club: m.home, own: m.homeGoals, other: m.awayGoals },
  { club: m.away, own: m.awayGoals, other: m.homeGoals },
]);
const clubRows = [...new Set(sides.map((side) => side.club))]
  .sort()
  .map((club) => {
    const matches = sides.filter((side) => side.club === club);
    const scored = matches.reduce((sum, { own }) => sum + own, 0);
    const conceded = matches.reduce((sum, { other }) => sum + other, 0);
    return {
      club,
      played: matches.length,
      won: matches.filter(({ own, other }) => own > other).length,
      drawn: matches.filter(({ own, other }) => own === other).length,
      lost: matches.filter(({ own, other }) => own < other).length,
      scored,
      conceded,
      difference: scored - conceded,
    };
  })
  .sort((a, b) => b.difference - a.difference);
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');

/** Every match's goals as a plain dot plot, which stacks equal numbers about the middle. */
const undecorated: ChartSpec = {
  width: 760,
  height: 440,
  fontSize: 14,
  axes: {
    x: { type: 'linear', min: -36, max: 36, hidden: true, grid: false },
    y: { type: 'linear', title: 'Goals in the match', step: 1, grid: false },
  },
  series: [{ type: 'distribution', display: 'isotype', symbol: 'circle', name: 'Matches', data: boxingDay.map(goalsIn), color: '#2f7a55' }],
};
const years = [...new Set(boxingDay.map((m) => m.year))];
const matchesEachYear: ChartSpec = {
  width: 760,
  height: 360,
  fontSize: 14,
  axes: { x: { type: 'band', categories: years.map(String) }, y: { type: 'linear', title: 'Matches', step: 2 } },
  series: [{ type: 'bar', name: 'Matches on 26 December', data: years.map((year) => boxingDay.filter((m) => m.year === year).length), color: '#c8372d' }],
};

const treeChart: StoryChart = {
  name: 'boxing-day-tree',
  title: 'The Boxing Day tree',
  note: 'One mark per match: circles are home wins, diamonds draws, squares away wins, and the star, also a home win, is the one match with nine goals.',
  spec: tree,
};
const clubsChart: StoryChart = {
  name: 'boxing-day-presents-and-coal',
  title: 'Presents and coal',
  note: 'Boxing Day goals scored minus goals conceded, for the five highest and five lowest of 48 clubs.',
  spec: clubs,
};
export const boxingDayTree: Story = {
  slug: 'boxing-day-tree',
  edition: '14',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Every Premier League match played on Boxing Day from 1992 to 2025, stacked by goals scored into a hand-drawn Christmas tree, with a star, a pot and some coal.',
  finding:
    'The Premier League played 283 matches on Boxing Day, 26 December, from 1992 to 2025. Stack them by goals scored, and they grow a Christmas tree: one match with nine goals for the star, 68 with two goals for the widest branch, and 31 goalless draws for the pot.',
  date: '26 December, 1992–2025',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1858,
    alt: 'A Christmas tree made of the 283 Premier League matches played on 26 December from 1992 to 2025, one mark per match and one row per number of goals. The star is the only match with nine goals, Manchester City 6–3 Leicester City in 2021. Below it are 1 match with 8 goals, 5 with 7 goals, 8 with 6 goals, 23 with 5 goals, 51 with 4 goals, 58 with 3 goals and 68 with 2 goals, the widest branch. The trunk is 37 matches with one goal and the pot 31 with none. Counting the star, 124 were home wins, 77 draws and 82 away wins. Below the tree, bars show the clubs with the highest and lowest Boxing Day goal differences: Manchester United +44, Liverpool +37, Tottenham Hotspur +31, Arsenal +27 and Manchester City +18; Aston Villa and Middlesbrough −14, Norwich City −15, West Bromwich Albion −16 and Leicester City −25.',
  },
  aside: {
    title: 'What Santa left under the tree',
    items: [
      { label: 'The star', text: 'Manchester City 6–3 Leicester City, 2021. Leicester were four down at half-time, scored three, and still lost by three.' },
      { label: 'The loneliest bauble', text: 'Chelsea 4–4 Aston Villa, 2007. Eight goals, and nobody got what they wanted.' },
      { label: 'The pot', text: '31 goalless draws, the socks of football. Nobody asks for them, but they do keep the tree standing.' },
      { label: 'The biggest sack of coal', text: 'Leicester City, who let in 25 more Boxing Day goals than they scored. Yes, the 6–3 is in there.' },
      { label: 'The saddest cracker', text: 'Norwich City. Eight Boxing Days, no win, one goal.' },
      { label: 'The myth', text: 'Boxing Day isn’t a goal feast. It averages 2.71 goals a match, against 2.69 on other days. Blame the turkey.' },
    ],
  },
  how: [
    'The tree is one chart. The branches, the trunk and the pot are `xyArea` series with a gap between rows, the baubles are three `scatter` series with a symbol for each result, and the star is a `bubble`. `specs.mjs`, in the source folder, works out every position from the list of matches.',
    'Presents and coal is a `bar` chart with the clubs on its `y` axis: one series for the goal differences above zero and one for those below, in one stack so that each club has a single bar.',
  ],
  charts: [treeChart, clubsChart],
  view: {
    label: 'Draw the matches as',
    options: [
      {
        value: 'undecorated',
        label: 'A tree with no decorations',
        note: 'The goals of the same 283 matches as a plain dot plot. It has no branches and no star, but the tree is still there.',
        chart: { name: 'boxing-day-undecorated', title: 'Goals in each Boxing Day match', note: 'One dot per match, stacked about the middle.', spec: undecorated },
      },
      {
        value: 'years',
        label: 'Bars, one for each year',
        note: 'How many of the 283 matches each Boxing Day had. In 2025 there was one, Manchester United 1–0 Newcastle United: a tree with a single bauble.',
        chart: { name: 'boxing-day-matches-by-year', title: 'Premier League matches each Boxing Day', note: 'Matches played on 26 December of each year.', spec: matchesEachYear },
      },
    ],
  },
  tables: [
    {
      caption: 'Boxing Day matches by number of goals',
      columns: ['Goals in the match', 'Home wins', 'Draws', 'Away wins', 'Matches'],
      rows: [
        ...[...new Set(drawn.flat())].sort((a, b) => b - a).map((goals) => branchRow(String(goals), (drawnGoals) => drawnGoals === goals)),
        branchRow('All matches', () => true),
      ],
    },
    {
      caption: 'Goals a match, Boxing Day and other days',
      columns: ['Day', 'Matches', 'Goals', 'Goals a match'],
      rows: [
        ['26 December', whole(boxingDay.length), whole(boxingDayGoals), twoPlaces(boxingDayGoals / boxingDay.length)],
        ['Other days, 1992/93 to 2025/26', whole(otherDays.matches), whole(otherDays.goals), twoPlaces(otherDays.goals / otherDays.matches)],
      ],
    },
    {
      caption: 'Every club on Boxing Day',
      columns: ['Club', 'Matches', 'Won', 'Drawn', 'Lost', 'Goals scored', 'Goals conceded', 'Difference'],
      rows: clubRows.map((c) => [c.club, ...[c.played, c.won, c.drawn, c.lost, c.scored, c.conceded].map(String), signed(c.difference)]),
    },
    {
      caption: 'Every Boxing Day match',
      columns: ['Year', 'Home', 'Score', 'Away'],
      rows: boxingDay.map((m) => [String(m.year), m.home, `${m.homeGoals}–${m.awayGoals}`, m.away]),
    },
  ],
  method:
    'The results come from OpenFootball’s files of the 34 Premier League seasons from 1992/93 to 2025/26, which hold all 13,166 matches. The figure counts the 283 played on 26 December: a match moved to another day of the Christmas round is not one of them. A match’s goals are both teams’ goals at full time. The rows of one and no goals are drawn as the trunk and the pot. With each bauble’s place counted as 1, a branch is its number of matches plus 6 wide at its foot, and the trunk and the pot are theirs plus 2. A club’s goal difference adds up all its Boxing Day matches, so clubs with more seasons in the league have had more chances to move it. Manchester City’s 4–0 half-time lead over Leicester City in 2021 is in the same files, but not in `matches.json`. `matches.mjs`, in the source folder, reads the files again at the version linked here, and `specs.mjs` turns the matches into the charts.',
  sources: [
    { label: 'OpenFootball: England, at the version used', url: 'https://github.com/openfootball/england/tree/6e4993ec11ef5f5951ad0d6406f2c98eafa57c34' },
    { label: 'Licence: CC0 1.0', url: 'https://github.com/openfootball/england/blob/6e4993ec11ef5f5951ad0d6406f2c98eafa57c34/LICENSE.md' },
  ],
  credit: 'Data: OpenFootball, Premier League results, CC0 1.0.',
  licenceCredit: 'Premier League from 1992/93 to 2025/26',
  packages: pinned(treePackage),
};
