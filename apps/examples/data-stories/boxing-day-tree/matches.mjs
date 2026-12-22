// Reads every Premier League season from 1992/93 to 2025/26 out of OpenFootball's England files and
// writes matches.json: each match played on 26 December, and how many matches and goals the other days
// had. specs.mjs draws its charts from that file; run this to check it against the source or,
// after raising LAST_YEAR and checking out a later version of the files, to add a season.
//
// Usage, with Node.js 24, in this folder, after downloading those files as README.md says:
//   node matches.mjs england
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [england, ...extra] = process.argv.slice(2);
if (!england || extra.length) throw new Error('Usage: node matches.mjs ENGLAND_FOLDER');

const FIRST_YEAR = 1992;
const LAST_YEAR = 2025;
// The league had 22 clubs until 1994/95 and has had 20 since, each meeting every other home and away.
const fixtures = (year) => (year < 1995 ? 22 * 21 : 20 * 19);
// Every club that has played on a Boxing Day, by the name the figure gives it. A name that is not here
// stops the script, so that a new spelling cannot count one club as two.
const CLUBS = new Set([
  'Arsenal', 'Aston Villa', 'Barnsley', 'Birmingham City', 'Blackburn Rovers', 'Bolton Wanderers', 'Bournemouth',
  'Bradford City', 'Brentford', 'Brighton & Hove Albion', 'Burnley', 'Cardiff City', 'Charlton Athletic', 'Chelsea',
  'Coventry City', 'Crystal Palace', 'Derby County', 'Everton', 'Fulham', 'Huddersfield Town', 'Hull City', 'Ipswich Town',
  'Leeds United', 'Leicester City', 'Liverpool', 'Luton Town', 'Manchester City', 'Manchester United', 'Middlesbrough',
  'Newcastle United', 'Norwich City', 'Nottingham Forest', 'Portsmouth', 'Queens Park Rangers', 'Reading', 'Sheffield United',
  'Sheffield Wednesday', 'Southampton', 'Stoke City', 'Sunderland', 'Swansea City', 'Tottenham Hotspur', 'Watford',
  'West Bromwich Albion', 'West Ham United', 'Wigan Athletic', 'Wimbledon', 'Wolverhampton Wanderers',
]);
// Shorter names some seasons use.
const SHORT_NAMES = new Map([
  ['Bradford', 'Bradford City'], ['Coventry', 'Coventry City'], ['Derby', 'Derby County'], ['Leeds', 'Leeds United'],
  ['Leicester', 'Leicester City'], ['Newcastle Utd', 'Newcastle United'], ['Sheffield Wed', 'Sheffield Wednesday'],
  ['Tottenham', 'Tottenham Hotspur'], ['West Ham', 'West Ham United'],
]);
function club(written) {
  const name = written.trim().replace(/^AFC | A?FC$/g, '');
  const known = SHORT_NAMES.get(name) ?? name;
  if (!CLUBS.has(known)) {
    throw new Error(`Unknown club: ${JSON.stringify(written)}. Add it to CLUBS, or to SHORT_NAMES if it is another spelling of one there.`);
  }
  return known;
}

const DAY = /^\s*\[?(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun) ([A-Z][a-z]{2})[ /](\d{1,2})\b/;
const KICK_OFF = /^\s*(?:\d{1,2}[:.]\d{2})?\s+/;
// A result is written "Home v Away 2-1 (1-0)" in some seasons and "Home 2-1 (1-0) Away" in others.
const TEAMS_FIRST = /^(.+?)\s+v\s+(.+?)\s+(\d+)-(\d+)(?!\d)/;
const SCORE_BETWEEN = /^(\S.*?)\s+(\d+)-(\d+)(?:\s+\(\d+-\d+\))?\s+([^\s[(].*?)\s*(?:\[.*)?$/;
function result(line) {
  const text = line.replace(KICK_OFF, '');
  const first = TEAMS_FIRST.exec(text);
  if (first) return { home: first[1], away: first[2], homeGoals: Number(first[3]), awayGoals: Number(first[4]) };
  const between = SCORE_BETWEEN.exec(text);
  return between && { home: between[1], away: between[4], homeGoals: Number(between[2]), awayGoals: Number(between[3]) };
}

const boxingDay = [];
const otherDays = { matches: 0, goals: 0 };
for (let year = FIRST_YEAR; year <= LAST_YEAR; year++) {
  const season = `${year}-${String((year + 1) % 100).padStart(2, '0')}`;
  const file = join(england, year < 2000 ? 'archive/1990s' : '', season, '1-premierleague.txt');
  let day;
  let played = 0;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const date = DAY.exec(line);
    if (date) day = `${date[1]} ${date[2]}`;
    const match = date || /^[=#▪]/.test(line) ? null : result(line);
    if (!match) continue;
    played++;
    const { home, away, homeGoals, awayGoals } = match;
    if (day === 'Dec 26') boxingDay.push({ year, home: club(home), homeGoals, awayGoals, away: club(away) });
    else {
      otherDays.matches++;
      otherDays.goals += homeGoals + awayGoals;
    }
  }
  if (played !== fixtures(year)) throw new Error(`${file} has ${played} results, not ${fixtures(year)}.`);
  // Every season so far has had one. A date written another way would leave the day before it in force.
  if (!boxingDay.some((match) => match.year === year)) throw new Error(`${file} has no match on 26 December: is its date written another way?`);
}
boxingDay.sort((a, b) => a.year - b.year || (a.home < b.home ? -1 : 1));

// One match a line, so that a change to one shows as one line.
const lines = boxingDay.map((match) => `    ${JSON.stringify(match)}`).join(',\n');
writeFileSync(
  new URL('./matches.json', import.meta.url),
  `{\n  "otherDays": ${JSON.stringify(otherDays)},\n  "boxingDay": [\n${lines}\n  ]\n}\n`,
);
console.log(`${boxingDay.length} matches on 26 December, ${otherDays.matches} on other days.`);
