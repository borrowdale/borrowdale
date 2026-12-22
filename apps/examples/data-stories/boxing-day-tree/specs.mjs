// Turns the Boxing Day results in matches.json into the figure's two chart specs, in specs/. Every mark
// comes from a result: a match is a bauble, a number of goals is a branch, and the match with the most
// goals is the star.
//
// Usage, with Node.js 24, in this folder:
//   node specs.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const { boxingDay } = JSON.parse(readFileSync(new URL('./matches.json', import.meta.url), 'utf8'));

// A shape and a colour for each result, in the order a branch holds them from left to right.
const RESULTS = [
  { name: 'Home win', symbol: 'circle', color: '#c8372d', is: (m) => m.homeGoals > m.awayGoals },
  { name: 'Draw', symbol: 'diamond', color: '#f0b429', is: (m) => m.homeGoals === m.awayGoals },
  { name: 'Away win', symbol: 'square', color: '#3c7da2', is: (m) => m.homeGoals < m.awayGoals },
];
const INK = '#233e34';
// Rows of this many goals and more are branches. Those of one and none are the trunk and the pot.
const LOWEST_BRANCH = 2;
// Half the height of a row, where one more goal is 1.
const HALF_ROW = 0.42;

const hundredths = (value) => Math.round(value * 100) / 100;
const rows = Map.groupBy(boxingDay, (m) => m.homeGoals + m.awayGoals);
const most = Math.max(...rows.keys());
if (rows.get(most).length !== 1) throw new Error(`The star is one match, but ${rows.get(most).length} had ${most} goals.`);
const [star] = rows.get(most);
// The figure's key and the page name this match, and count it as a home win.
if (star.year !== 2021 || star.home !== 'Manchester City') {
  throw new Error(`The star is now ${star.home} ${star.homeGoals}–${star.awayGoals} ${star.away}, ${star.year}: change the texts that name it and, if it is not a home win, the key and the table that count it as one. Then change this check.`);
}

// On the x axis a match is 1 wide. A branch slopes from past its outermost baubles at the bottom to
// about their centres at the top, which is at least 1.4 wide so that a branch with one match does not
// end in a point. The trunk and the pot have upright sides.
function branch(goals, matches) {
  const [low, high] = [hundredths(goals - HALF_ROW), hundredths(goals + HALF_ROW)];
  const bottom = matches / 2 + 3;
  const top = Math.max(matches / 2 - 0.4, 0.7);
  return [[-bottom, low, low], [-top, low, high], [top, low, high], [bottom, low, low]];
}
function box(goals, matches) {
  const [low, high] = [hundredths(goals - HALF_ROW), hundredths(goals + HALF_ROW)];
  const side = matches / 2 + 1;
  return [[-side, low, high], [side, low, high]];
}
// A row's baubles hang in two lines, taking turns, so that neighbours do not touch.
function hang(goals, matches) {
  const inOrder = RESULTS.flatMap((result) => matches.filter(result.is).map(() => result.name));
  return inOrder.map((name, i) => ({ name, at: [i - (matches.length - 1) / 2, hundredths(goals - 0.06 + (i % 2 ? 0.13 : -0.13))] }));
}
// Shapes with a gap between each two, as an area series separates its runs.
const separated = (shapes) => shapes.flatMap((points, i) => (i ? [null, ...points] : points));

const goalsDown = [...rows.keys()].sort((a, b) => b - a);
const baubles = goalsDown.filter((goals) => goals < most).flatMap((goals) => hang(goals, rows.get(goals)));
const tree = {
  width: 600,
  height: 490,
  fontSize: 11.5,
  legend: 'none',
  style: { roughness: 0.6 },
  // Hover text gives a mark's two positions, as in "Away win: 5 across, goals 5". Each needs its word, or
  // the pair reads as a score.
  axes: {
    x: { type: 'linear', min: -40, max: 40, hidden: true, grid: false, format: { suffix: ' across' } },
    y: {
      type: 'linear',
      min: -0.5,
      max: most + 0.6,
      // A bauble hangs a little off its row, so its hover text rounds to the row's number of goals.
      format: { decimals: 0, prefix: 'goals ' },
      grid: false,
      ticks: Array.from({ length: most + 1 }, (_, goals) => ({ value: goals, label: goals === 1 ? '1 goal' : `${goals} goals` })),
    },
  },
  annotations: goalsDown.map((goals) => ({ type: 'label', at: [rows.get(goals).length / 2 + 4.8, goals], text: String(rows.get(goals).length) })),
  series: [
    {
      type: 'xyArea',
      name: 'Branches',
      data: separated(goalsDown.filter((goals) => goals >= LOWEST_BRANCH).map((goals) => branch(goals, rows.get(goals).length))),
      color: '#2f7a55',
      style: { hachureGap: 3.2, stroke: '#28594a' },
    },
    {
      type: 'xyArea',
      name: 'Trunk and pot',
      data: separated(goalsDown.filter((goals) => goals < LOWEST_BRANCH).map((goals) => box(goals, rows.get(goals).length))),
      color: '#9a6a3c',
      style: { hachureGap: 3.6, stroke: '#6d4a2a' },
    },
    ...RESULTS.map(({ name, symbol, color }) => ({
      type: 'scatter',
      name,
      data: baubles.filter((bauble) => bauble.name === name).map((bauble) => bauble.at),
      symbol,
      color,
      style: { stroke: INK, strokeWidth: 0.7, fill: color, fillStyle: 'solid' },
    })),
    {
      type: 'bubble',
      name: 'Star',
      data: [[0, most + 0.12, 1]],
      symbol: 'star',
      color: '#f0b429',
      style: { stroke: '#82622b', fill: '#f0b429', fillStyle: 'solid' },
    },
  ],
};

const difference = new Map();
for (const { home, homeGoals, awayGoals, away } of boxingDay) {
  difference.set(home, (difference.get(home) ?? 0) + homeGoals - awayGoals);
  difference.set(away, (difference.get(away) ?? 0) + awayGoals - homeGoals);
}
const SHOWN = 5;
const ranked = [...difference].sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
// A club level with the last one shown at either end would have as good a claim to its place.
if (ranked.at(SHOWN - 1)[1] === ranked.at(SHOWN)[1] || ranked.at(-SHOWN)[1] === ranked.at(-SHOWN - 1)[1]) {
  throw new Error(`Clubs are level at the edge of the ${SHOWN} highest or lowest: show more or fewer.`);
}
const shown = [...ranked.slice(0, SHOWN), ...ranked.slice(-SHOWN)];
const clubs = {
  width: 1100,
  height: 360,
  fontSize: 17,
  legend: 'none',
  style: { roughness: 0.7 },
  axes: {
    x: { type: 'linear', min: -30, max: 50, step: 10 },
    y: { type: 'band', categories: shown.map(([club]) => club) },
  },
  series: [
    { type: 'bar', name: 'Presents', stack: 'difference', data: shown.map(([, goals]) => (goals > 0 ? goals : null)), color: '#c8372d', dataLabels: true },
    { type: 'bar', name: 'Coal', stack: 'difference', data: shown.map(([, goals]) => (goals < 0 ? goals : null)), color: '#4a4a4a', dataLabels: true },
  ],
};

for (const [name, spec] of [['14-boxing-day', tree], ['14-boxing-day-clubs', clubs]]) {
  writeFileSync(new URL(`./specs/${name}.json`, import.meta.url), `${JSON.stringify(spec, null, 2)}\n`);
}
