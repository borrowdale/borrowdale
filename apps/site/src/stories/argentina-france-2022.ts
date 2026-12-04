import finalLead from '../../../examples/data-stories/argentina-france-2022/specs/10-world-cup.json';
import finalStages from '../../../examples/data-stories/argentina-france-2022/specs/10-world-cup-stages.json';
import finalPackage from '../../../examples/data-stories/argentina-france-2022/package.json';
import { story as figure } from '../../../examples/data-stories/argentina-france-2022/story.mjs';
import { spec, values, points, pinned, at, axisLabel, type Story, type StoryChart } from './shared';

const lead = spec(finalLead);
const stages = spec(finalStages);
const goalsOf = (name: string) => points(lead, 'scatter', name).map(([minute]) => minute);
const france = values(stages, 'bar', 'France');
const goals = [
  ...goalsOf('Argentina goal').map((minute) => ({ minute, team: 'Argentina' })),
  ...goalsOf('France goal').map((minute) => ({ minute, team: 'France' })),
].sort((a, b) => a.minute - b.minute);
const argentinaFranceLead: StoryChart = { name: 'argentina-france-lead', title: 'Argentina’s lead, goal by goal', note: 'Goal difference by match minute; extra time is shaded.', spec: lead };
const argentinaFranceScoreByStage: StoryChart = { name: 'argentina-france-score-by-stage', title: 'The score at each whistle', note: 'Goals; the shoot-out is scored separately.', spec: stages };
export const argentinaFrance2022: Story = {
  slug: 'argentina-france-2022',
  edition: '10',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Follow the six goals of the 2022 men’s World Cup final, Argentina against France, as a hand-drawn step chart of the lead, with the score at each whistle.',
  finding:
    'Argentina led the 2022 men’s World Cup final 2–0 until the 80th minute. France scored twice in two minutes to draw level. Argentina led again in the 108th minute and France levelled at 3–3 in the 118th. Argentina won the shoot-out 4–2.',
  date: 'Lusail, 18 December 2022',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1165,
    alt: 'Step chart of Argentina’s goal lead in the 2022 World Cup final. Messi at 23 and Di María at 36 make it 2–0. Mbappé at 80 and 81 levels it. Messi at 108 makes it 3–2 and Mbappé at 118 levels it again. The lower panel separates the score at half-time, after 90 minutes and after 120 minutes from the 4–2 shoot-out that Argentina won.',
  },
  how: [
    'The lead is an `xyLine` series drawn in steps: flat between goals, with a jump at each one. The goals themselves are `scatter` marks on the same axes, and extra time is shaded with an annotation.',
    'The bars below compare the score at each whistle. The shoot-out is kept apart, because its kicks do not count as goals in the match.',
  ],
  charts: [
    argentinaFranceLead,
    argentinaFranceScoreByStage,
  ],
  tables: [
    {
      caption: 'Goals',
      columns: ['Minute', 'Team', 'Score after the goal (Argentina–France)'],
      rows: goals.map(({ minute, team }, i) => {
        const soFar = goals.slice(0, i + 1);
        const argentina = soFar.filter((g) => g.team === 'Argentina').length;
        return [String(minute), team, `${argentina}–${soFar.length - argentina}`];
      }),
    },
    {
      caption: 'Score at each whistle',
      columns: ['Stage', 'Argentina', 'France'],
      rows: values(stages, 'bar', 'Argentina').map((argentina, i) => [axisLabel(stages, 'x', i), String(argentina), String(at(france, i))]),
    },
  ],
  method:
    'Scoring minutes and the score at each stage come from OpenFootball’s record of the final. Argentina scored in minutes 23, 36 and 108, France in minutes 80, 81 and 118. The lead is Argentina’s goals minus France’s after each goal. Stage scores add up from the start of the match; the shoot-out is a separate score and is not on the match clock. Stoppage time has no place of its own on the axis.',
  sources: [
    { label: 'OpenFootball: the 2022 World Cup, at the version used', url: 'https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/2022/worldcup.json' },
    { label: 'Licence: CC0 1.0', url: 'https://github.com/openfootball/worldcup.json/blob/0c4b73b3c1fbb877e8274eb321b1ec4d9220a3a4/LICENSE.md' },
  ],
  credit: 'Data: OpenFootball, Qatar 2022 match events, CC0 1.0.',
  licenceCredit: 'OpenFootball',
  packages: pinned(finalPackage),
};
