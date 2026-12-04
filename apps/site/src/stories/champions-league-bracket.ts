import knockout from '../../../examples/data-stories/champions-league-bracket/specs/06-football.json';
import knockoutPackage from '../../../examples/data-stories/champions-league-bracket/package.json';
import { story as figure } from '../../../examples/data-stories/champions-league-bracket/story.mjs';
import type { ChartSpec, TreeNode } from '@borrowdale/charts';
import { pinned, at, type Story, type StoryChart } from './shared';

type Side = readonly [string, number, number?];
type Tie = readonly [Side, Side];
type Round = { name: string; ties: readonly Tie[] };
const rounds = (knockout as unknown as { rounds: readonly Round[] }).rounds;
const score = ([a, b]: Tie) =>
  `${a[0]} ${a[1]}–${b[1]} ${b[0]}${a[2] === undefined ? '' : `, ${a[2]}–${b[2]} on penalties`}`;
/** The knockout rounds as a tree: the final at the root, and each tie's children the two ties that fed it. */
export function knockoutTree(allRounds: readonly Round[]): TreeNode {
  const node = (round: number, tie: Tie): TreeNode => {
    const name = `${tie[0][0]} ${tie[0][1]}–${tie[1][1]} ${tie[1][0]}${tie[0][2] === undefined ? '' : ` (${tie[0][2]}–${tie[1][2]} p.)`}`;
    if (round === 0) return { name };
    const feeders = at(allRounds, round - 1).ties.filter((t) => t[0][0] === tie[0][0] || t[0][0] === tie[1][0]);
    if (feeders.length !== 2) throw new Error(`The tie ${name} needs two ties feeding it, found ${feeders.length}.`);
    return { name, children: feeders.map((t) => node(round - 1, t)) };
  };
  const last = allRounds.length - 1;
  const [finalTie] = allRounds[last]?.ties ?? [];
  if (!finalTie) throw new Error('The knockout has no final.');
  return node(last, finalTie);
}
const tree: ChartSpec = {
  // Wide enough that each level's boxes fit their longest result, the quarter-final shoot-out.
  width: 1180,
  height: 640,
  fontSize: 16,
  legend: 'none',
  series: [{ type: 'hierarchy', name: 'Knockout rounds', display: 'tree', direction: 'left', links: 'elbow', shape: 'box', data: knockoutTree(rounds) }],
};
const championsLeagueKnockoutTree: StoryChart = { name: 'champions-league-knockout-tree', title: 'The knockout rounds as a tree', note: 'The final on the right; each tie’s two feeders to its left.', spec: tree };
export const championsLeagueBracket: Story = {
  slug: 'champions-league-bracket',
  edition: '06',
  kicker: figure.section,
  title: figure.headline,
  description:
    'Trace Real Madrid’s 2023/24 men’s Champions League title through every knockout tie, in a hand-drawn bracket and as a native tree chart you can edit.',
  finding:
    'Real Madrid won the 2023/24 men’s Champions League through four knockout rounds. One of them went to penalties: the quarter-final against Manchester City, drawn 4–4 on aggregate and won 4–3 in the shoot-out. Arsenal–Porto and Atlético–Inter were also settled by shoot-outs.',
  date: '2023/24 season',
  figure: {
    file: figure.file,
    width: 1200,
    height: 1235,
    alt: 'Four-column tree for all 16 clubs in the 2023/24 men’s Champions League knockouts. Madrid beat Leipzig 2–1 on aggregate, advanced past Manchester City after 4–4 and a 4–3 shoot-out, beat Bayern 4–3, then Dortmund 2–0 in the single-match final. Arsenal–Porto and Atlético–Inter also went to shoot-outs.',
  },
  how: [
    'The figure above is not drawn by a chart type. Its boxes and elbow connectors are sketched shapes from `@borrowdale/core`, placed by the bracket code in this story’s source, and its club names and scores are laid out with `@borrowdale/text`.',
    'The charts package can also draw the same knockout as a native tree: a `hierarchy` series with `display: \'tree\'`, boxed nodes and elbow links. Each box is a tie, and its two children are the ties that fed it.',
  ],
  charts: [],
  view: {
    label: 'Draw it as',
    options: [
      {
        value: 'tree',
        label: 'A native tree',
        note: 'The bracket above is placed by its own code. Here the charts package lays out the same 15 ties as a tree.',
        chart: championsLeagueKnockoutTree,
      },
    ],
  },
  tables: [
    {
      caption: 'Every tie',
      columns: ['Round', 'Result'],
      rows: rounds.flatMap((round) => round.ties.map((tie) => [round.name, score(tie)])),
    },
  ],
  method:
    'Results are from OpenFootball’s record of the 2023/24 season. Through the semi-finals, each tie’s score adds up both legs; the final is a single match. The first club named in each tie went through. Shoot-out scores are kept apart from goals.',
  sources: [
    { label: 'OpenFootball: the 2023/24 Champions League, at the version used', url: 'https://github.com/openfootball/champions-league/blob/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef/2023-24/cl.txt' },
    { label: 'Licence: CC0 1.0', url: 'https://github.com/openfootball/champions-league/blob/abfaeddc2ee3d14f99ecc163c9ddb46cb4d67cef/LICENSE.md' },
  ],
  credit: 'Data: OpenFootball, 2023/24 men’s Champions League, CC0 1.0.',
  licenceCredit: 'OpenFootball',
  packages: pinned(knockoutPackage),
};
