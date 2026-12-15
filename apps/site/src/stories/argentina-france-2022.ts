import finalLead from '../../../examples/data-stories/argentina-france-2022/specs/10-world-cup.json';
import finalistGoals from '../../../examples/data-stories/argentina-france-2022/specs/10-world-cup-goals.json';
import finalPackage from '../../../examples/data-stories/argentina-france-2022/package.json';
import { story as figure } from '../../../examples/data-stories/argentina-france-2022/story.mjs';
import { spec, points, setRows, pinned, type Story, type StoryChart } from './shared';

const lead = spec(finalLead);
const tournament = spec(finalistGoals);
const goalsOf = (name: string) => points(lead, 'scatter', name).map(([minute]) => minute);
const goals = [
  ...goalsOf('Argentina goal').map((minute) => ({ minute, team: 'Argentina' })),
  ...goalsOf('France goal').map((minute) => ({ minute, team: 'France' })),
].sort((a, b) => a.minute - b.minute);
const argentinaFranceLead: StoryChart = { name: 'argentina-france-lead', title: 'Argentina’s lead, goal by goal', note: 'Goal difference by match minute; extra time is shaded.', spec: lead };
const argentinaFranceGoals: StoryChart = { name: 'argentina-france-goals', title: 'Every goal both finalists scored in Qatar', note: 'Goals, by team, scorer and round.', spec: tournament };
export const argentinaFrance2022: Story = {
  slug: 'argentina-france-2022',
  edition: '10',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Follow the six goals of the 2022 men’s World Cup final, Argentina against France, as a hand-drawn step chart of the lead, with every goal both finalists scored in Qatar as parallel sets.',
  finding:
    'Argentina led the 2022 men’s World Cup final 2–0 until the 80th minute. France scored twice in two minutes to draw level. Argentina led again in the 108th minute and France levelled at 3–3 in the 118th. Argentina won the shoot-out 4–2. Mbappé’s three goals in the final took him to 8 in the tournament, one more than Messi.',
  date: 'Qatar, 22 November – 18 December 2022',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1604,
    alt: 'Step chart of Argentina’s goal lead in the 2022 World Cup final. Messi at 23 and Di María at 36 make it 2–0. Mbappé at 80 and 81 levels it. Messi at 108 makes it 3–2 and Mbappé at 118 levels it again. Below, parallel sets join each of the 31 goals Argentina and France scored in Qatar from team to scorer to round. Argentina’s 15 goals, in gold, come mostly from Messi, 7, and Álvarez, 4; France’s 16, in blue, from Mbappé, 8, and Giroud, 4. Eleven of the 31 came in the group stage and six in the final.',
  },
  how: [
    'The lead is an `xyLine` series drawn in steps: flat between goals, with a jump at each one. The goals themselves are `scatter` marks on the same axes, and extra time is shaded with an annotation.',
    'Below it, a `parallelSets` series counts every goal on three band dimensions, team, scorer and round, in the order the axes list them. Each ribbon is coloured by its team, the first dimension, so a scorer’s goals can be followed into the rounds they came in.',
  ],
  charts: [argentinaFranceLead, argentinaFranceGoals],
  tables: [
    {
      caption: 'Goals in the final',
      columns: ['Minute', 'Team', 'Score after the goal (Argentina–France)'],
      rows: goals.map(({ minute, team }, i) => {
        const soFar = goals.slice(0, i + 1);
        const argentina = soFar.filter((g) => g.team === 'Argentina').length;
        return [String(minute), team, `${argentina}–${soFar.length - argentina}`];
      }),
    },
    {
      caption: 'Goals in Qatar by scorer and round',
      columns: ['Team', 'Scorer', 'Round', 'Goals'],
      rows: setRows(tournament, 'Goals').map(({ values, count }) => [...values, String(count)]),
    },
  ],
  method:
    'Every goal Argentina and France scored at the 2022 World Cup comes from OpenFootball’s match records: 15 for Argentina and 16 for France, none of them an own goal. The three group matchdays are one round. Scorers are named by surname, as usually spelt: OpenFootball writes Mbappé two ways, both counted as his, and Hernández without its accent. In the final, Argentina scored in minutes 23, 36 and 108, France in minutes 80, 81 and 118, and the lead is Argentina’s goals minus France’s after each goal. The shoot-out is a separate score, kept out of both charts. Stoppage time has no place of its own on the axis.',
  sources: [
    { label: 'OpenFootball: the 2022 World Cup, at the version used', url: 'https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/2022/worldcup.json' },
    { label: 'Licence: CC0 1.0', url: 'https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/LICENSE.md' },
  ],
  credit: 'Data: OpenFootball, Qatar 2022 match events, CC0 1.0.',
  licenceCredit: 'OpenFootball',
  packages: pinned(finalPackage),
};
