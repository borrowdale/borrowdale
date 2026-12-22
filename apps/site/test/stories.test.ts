import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec } from '@borrowdale/charts';
import { allPaths, pageHtml, route } from '../src/pages';
import { stories, storyPath, findStory, storyCharts, type Story } from '../src/stories';
import { seriesNamed, values, points, bands, spans, milestones, lineAt, at, pinned, axisLabel, leaves, setRows } from '../src/stories/shared';
import { archiveName, storyPage, storyState } from '../src/story-page';
import { chartView } from '../src/chart-view';
import { axisOf } from '../src/data-table';
import { escape } from '../src/drawing';
import { examplePath } from '../src/routing';

function story(slug: string): Story {
  const found = findStory(`/examples/stories/${slug}/`);
  if (!found) throw new Error(`No story at ${slug}.`);
  return found;
}
const page = (slug: string) => pageHtml(storyPath(story(slug)));
function chartNamed(name: string): ChartSpec {
  const found = storyCharts.find((c) => c.name === name);
  if (!found) throw new Error(`No story chart named ${name}.`);
  return found.spec;
}
function rowsOf(slug: string, caption: string) {
  const found = story(slug).tables.find((t) => t.caption === caption);
  if (!found) throw new Error(`${slug} has no table captioned ${caption}.`);
  return found.rows;
}
// The head of a story's published SVG, read from the site's static files.
const figureHead = (s: Story) =>
  readFileSync(new URL(`../public/examples/stories/${s.slug}/${s.figure.file}.svg`, import.meta.url), 'utf8').slice(0, 300);
const readme = (s: Story) => readFileSync(new URL(`../../examples/data-stories/${s.slug}/README.md`, import.meta.url), 'utf8');
// The start of a story file's SHA-256, which any change to the file changes.
const digest = (path: string) =>
  createHash('sha256').update(readFileSync(new URL(`../../examples/data-stories/${path}`, import.meta.url))).digest('hex').slice(0, 16);
// The commit that a story's first source link names.
const sourceCommit = (s: Story) => at(s.sources, 0).url.match(/[0-9a-f]{40}/)?.[0];
// What the page says about a story that its source folder's README must say too.
const missingFromReadme = (s: Story) =>
  [`# ${s.title}`, s.finding, s.method, s.credit, ...s.sources.map((l) => `](${l.url})`)].filter((text) => !readme(s).includes(text));
const gap: ChartSpec = {
  width: 400,
  height: 300,
  axes: { x: { type: 'band', categories: ['2024', '2025'] }, y: { type: 'linear' } },
  series: [{ type: 'bar', name: 'Sales', data: [1, null] }],
};
const lineGap: ChartSpec = {
  width: 400,
  height: 300,
  axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{ type: 'xyLine', name: 'Sales', data: [[0, 1], null] }],
};
const xy = { width: 400, height: 300, axes: { x: { type: 'linear' }, y: { type: 'linear' } } } as const;
const line: ChartSpec = { ...xy, series: [{ type: 'xyLine', name: 'Sales', data: [[0, 1]] }] };
const bandGap: ChartSpec = { ...xy, series: [{ type: 'xyArea', name: 'Range', data: [[0, 1, 2], null] }] };
const milestone: ChartSpec = { ...xy, series: [{ type: 'xRange', name: 'Days', data: [{ row: 'A', from: 1 }] }] };
const span: ChartSpec = { ...xy, series: [{ type: 'xRange', name: 'Days', data: [{ row: 'A', from: 1, to: 2 }] }] };
// Values the chart types do not allow, as a hand-edited spec might hold them.
const wordBar = { ...gap, series: [{ type: 'bar', name: 'Sales', data: ['5'] }] } as unknown as ChartSpec;
const halfPoint = { ...xy, series: [{ type: 'xyLine', name: 'Sales', data: [[0, null]] }] } as unknown as ChartSpec;
const noX = { ...xy, series: [{ type: 'xyLine', name: 'Sales', data: [[null, 1]] }] } as unknown as ChartSpec;
const noHigh = { ...xy, series: [{ type: 'xyArea', name: 'Range', data: [[0, 1, null]] }] } as unknown as ChartSpec;
const datedSpan = { ...xy, series: [{ type: 'xRange', name: 'Days', data: [{ row: 'A', from: '2026-01-01', to: 2 }] }] } as unknown as ChartSpec;
const datedMilestone = { ...xy, series: [{ type: 'xRange', name: 'Days', data: [{ row: 'A', from: '2026-01-01' }] }] } as unknown as ChartSpec;
const endless = { ...gap, series: [{ type: 'bar', name: 'Sales', data: [Infinity] }] } as unknown as ChartSpec;
const titled: ChartSpec = { ...gap, title: 'Drawn title' };
const valuelessLeaf = {
  width: 400,
  height: 300,
  series: [{ type: 'hierarchy', name: 'Tree', display: 'sunburst', data: { name: 'Root', children: [{ name: 'Leaf' }] } }],
} as unknown as ChartSpec;
const twoDimensions = { dimensions: [{ name: 'A', type: 'band', categories: ['x'] }, { name: 'B', type: 'band', categories: ['y'] }] };
const wordCount = {
  width: 400,
  height: 300,
  axes: twoDimensions,
  series: [{ type: 'parallelSets', name: 'Rows', data: [{ values: ['x', 'y'], count: '2' }] }],
} as unknown as ChartSpec;
const uncounted = {
  width: 400,
  height: 300,
  axes: twoDimensions,
  series: [{ type: 'parallelSets', name: 'Rows', data: [{ values: ['x', 'y'] }] }],
} as unknown as ChartSpec;
const lock = (s: Story) =>
  JSON.parse(readFileSync(new URL(`../../examples/data-stories/${s.slug}/package-lock.json`, import.meta.url), 'utf8')) as {
    packages: Record<string, { version?: string }>;
  };
// The versions the lockfile installs for the packages the page names.
const lockedVersions = (s: Story) => new Set(s.packages.names.map((n) => lock(s).packages[`node_modules/${n}`]?.version));
// Links that open a new tab but would pass the page as referrer.
const referringLinks = (html: string) => (html.match(/<a [^>]*target="_blank"[^>]*>/g) ?? []).filter((a) => !a.includes('rel="noreferrer"'));
const insecureSources = (s: Story) => s.sources.filter((l) => !l.url.startsWith('https://'));
const storyPaths = stories.map(storyPath);
// The figure as its page shows it: the published SVG at its own size, named by its alt text.
const figureTag = (s: Story) =>
  `<img src="/examples/stories/${s.slug}/${s.figure.file}.svg" width="${s.figure.width}" height="${s.figure.height}" alt="${escape(s.figure.alt)}">`;
// The longest run of a story text outside its code spans; the page writes it escaped, as it is.
const plainRun = (text: string) => escape(text).split('`').reduce((longest, run) => (run.length > longest.length ? run : longest));
// The method, the paragraphs on how the figure works, the light-hearted notes and the sources of a story that its page leaves out.
const missingFromPage = (s: Story) => {
  const html = pageHtml(storyPath(s));
  return [
    plainRun(s.method),
    ...s.how.map(plainRun),
    ...(s.aside?.items.flatMap(({ label, text }) => [escape(label), plainRun(text)]) ?? []),
    ...s.sources.map((l) => `href="${escape(l.url)}"`),
    ...s.sources.map((l) => escape(l.label)),
  ].filter((text) => !html.includes(text));
};
// Markup in every text a story gives its page, as a pasted text could hold it.
const markup = '<i>x</i>';
const penguins = story('penguin-measurements');
const markedChart = { ...at(penguins.charts, 0), title: markup, note: markup };
const marked: Story = {
  ...penguins,
  slug: markup,
  edition: markup,
  kicker: markup,
  title: markup,
  finding: markup,
  date: markup,
  figure: { ...penguins.figure, file: markup, alt: markup },
  aside: { title: markup, items: [{ label: markup, text: markup }] },
  how: [markup, markup],
  charts: [markedChart],
  view: {
    label: markup,
    options: [
      { value: markup, label: markup, note: markup, chart: markedChart },
      { value: 'other', label: markup, note: markup, chart: markedChart },
    ],
  },
  tables: [{ caption: markup, columns: [markup], rows: [[markup]] }],
  method: markup,
  sources: [{ label: markup, url: markup }],
  credit: markup,
  packages: { version: markup, names: [markup] },
};
// A story whose figure has one chart; every real story has two or none.
const oneChart: Story = { ...penguins, charts: [{ name: 'one-chart', title: 'One chart', note: 'A note.', spec: gap }] };

describe('data story pages', () => {
  it.each(stories)('routes $slug to a story page with its title', (s) => {
    expect(route(storyPath(s))).toBe('story');
    expect(pageHtml(storyPath(s))).toContain(`<h1>${s.title}</h1>`);
  });

  it.each(stories)('shows the published figure of $slug at its own size', (s) => {
    expect(figureHead(s)).toContain(`width="${s.figure.width}" height="${s.figure.height}"`);
  });

  it.each(stories)('puts the figure of $slug on its page at that size, with its alt text', (s) => {
    expect(pageHtml(storyPath(s))).toContain(figureTag(s));
  });

  it.each(stories)('gives the method, how the figure works, the notes and every source of $slug on its page', (s) => {
    expect(missingFromPage(s)).toEqual([]);
  });

  it('draws every chart of a figure with two', () => {
    expect(page('penguin-measurements')).toContain('<h3>Flipper lengths by species</h3>');
    expect(page('penguin-measurements')).toContain('<h3>Bill against flipper length</h3>');
  });

  it('puts the code of each story chart under it', () => {
    expect(page('apollo-11-timeline')).toContain('<summary>View chart code');
  });

  it.each([
    ['apollo-11-timeline', 'apollo-11-mission'],
    ['new-year-midnights', 'new-year-population'],
    ['argentina-france-2022', 'argentina-france-goals'],
    ['boxing-day-tree', 'boxing-day-tree'],
    ['boxing-day-tree', 'boxing-day-presents-and-coal'],
  ])('draws on the %s page its %s chart', (slug, name) => {
    expect(page(slug)).toContain(`href="/playground/charts/${name}/">Edit in the playground →</a>`);
  });

  it('links each story chart to its page in the playground', () => {
    expect(page('apollo-11-timeline')).toContain('href="/playground/charts/apollo-11-intervals/">Edit in the playground →</a>');
  });

  it.each(storyCharts)('opens the $name chart in the playground', ({ name }) => {
    expect(route(examplePath({ category: 'charts', name }))).toBe('example');
  });

  it('escapes every text a story gives its page', () => {
    expect(storyPage(marked)).not.toMatch(/<i>/i);
  });

  it.each(stories)('links the figure, the PNG and the source archive of $slug', (s) => {
    expect(pageHtml(storyPath(s))).toContain(`href="/examples/stories/${s.slug}/${s.figure.file}.svg" download`);
    expect(pageHtml(storyPath(s))).toContain(`href="/examples/stories/${s.slug}/${s.figure.file}.png" download`);
    expect(pageHtml(storyPath(s))).toContain(`href="/examples/stories/${s.slug}/${archiveName(s)}" download`);
  });

  it.each(stories)('links the source of $slug at the commit the site is built from', (s) => {
    expect(pageHtml(storyPath(s))).toContain(
      `https://github.com/borrowdale/borrowdale/tree/${import.meta.env.VITE_SOURCE_REVISION}/apps/examples/data-stories/${s.slug}`,
    );
  });

  it.each(stories)('says in the README of $slug’s source folder what its page says', (s) => {
    expect(missingFromReadme(s)).toEqual([]);
  });

  it('draws the knockout tree once on the Champions League page', () => {
    expect(page('champions-league-bracket').split('<h3>The knockout rounds as a tree</h3>')).toHaveLength(2);
  });

  it('leaves out the figure’s charts where the figure is not a chart', () => {
    expect(page('champions-league-bracket')).not.toContain('id="code"');
  });

  it('gives a story its light-hearted section, each note led by its label', () => {
    expect(page('boxing-day-tree')).toContain('<h2 id="aside-title">What Santa left under the tree</h2>');
    expect(page('boxing-day-tree')).toContain('<li><strong>The saddest cracker:</strong> Norwich City. Eight Boxing Days, no win, one goal.</li>');
  });

  it('lists the notes of that section under its heading', () => {
    expect(storyPage({ ...penguins, aside: { title: 'Notes', items: [{ label: 'One', text: 'First.' }, { label: 'Two', text: 'Second.' }] } })).toContain(
      '<section class="story-section" id="aside" aria-labelledby="aside-title"><h2 id="aside-title">Notes</h2><ul class="story-aside" role="list"><li><strong>One:</strong> First.</li><li><strong>Two:</strong> Second.</li></ul></section>',
    );
  });

  it('leaves that section out where a story has none', () => {
    expect(page('penguin-measurements')).not.toContain('id="aside"');
  });

  it('gives a story table a caption, column headers and row headers', () => {
    expect(page('penguin-measurements')).toContain('<caption>Medians by species</caption>');
    expect(page('penguin-measurements')).toContain('<th scope="col">Median bill length (mm)</th>');
    expect(page('penguin-measurements')).toContain('<tr><th scope="row">Gentoo</th><td>123</td>');
  });

  it('names each live chart by its panel title', () => {
    expect(page('oil-price-change')).toContain('<svg aria-label="Monthly first purchase prices" xmlns=');
  });

  it('writes a chart’s name as given, quotes and dollar signs included', () => {
    expect(chartView("Cost (US$'000) <b>", gap)).toContain('<svg aria-label="Cost (US$&#39;000) &lt;b&gt;" xmlns=');
  });

  it('leaves a chart with its own title named by it, in a region named for the panel', () => {
    expect(chartView('Panel', titled)).not.toContain('<svg aria-label=');
    expect(chartView('Panel', titled)).toContain('role="img"><title>Drawn title</title>');
    expect(chartView('Panel', titled)).toContain('role="region" aria-label="Panel chart">');
  });

  it('shows the code of a figure with one chart', () => {
    expect(storyPage(oneChart)).toContain('<h2 id="code-title">The charts and their code</h2>');
  });

  it('writes code spans in a story’s text', () => {
    expect(page('apollo-11-timeline')).toContain('<p>A <code>hierarchy</code> series with <code>display: &#39;sunburst&#39;</code> draws');
  });

  it('escapes a story’s text before writing its code spans', () => {
    expect(storyPage({ ...story('apollo-11-timeline'), finding: 'Tom’s `<b>` & "c"' })).toContain('<p>Tom’s <code>&lt;b&gt;</code> &amp; &quot;c&quot;</p>');
  });

  it('writes every code span in a paragraph', () => {
    expect(storyPage({ ...story('apollo-11-timeline'), finding: 'Both `a` and `b`.' })).toContain('<p>Both <code>a</code> and <code>b</code>.</p>');
  });

  it.each(stories)('opens no new tab from $slug that passes the page as referrer', (s) => {
    expect(referringLinks(pageHtml(storyPath(s)))).toEqual([]);
  });

  it.each(stories)('links only https sources for $slug', (s) => {
    expect(insecureSources(s)).toEqual([]);
  });

  it.each(stories)('installs in $slug’s source folder the version its page names', (s) => {
    expect(lockedVersions(s)).toEqual(new Set([s.packages.version]));
  });

  it('lists every story page among the site’s pages', () => {
    expect(allPaths()).toEqual(expect.arrayContaining(storyPaths));
  });

  it('marks Examples in the navigation on a story page', () => {
    expect(page('apollo-11-timeline')).toContain('<a class="active" href="/examples/">Examples</a>');
  });

  it('gives the date first and then the credit under the figure', () => {
    expect(page('penguin-measurements')).toContain(
      '<figcaption>2007–2009. Data: Kristen Gorman and Palmer Station LTER, distributed as palmerpenguins by Horst, Hill and Gorman, CC0.</figcaption>',
    );
  });

  it('starts the commands to redraw a figure in the folder the archive unpacks to', () => {
    expect(page('penguin-measurements')).toContain('<pre class="story-command"><code>cd penguin-measurements\nnpm ci\nnode render-svg.mjs out</code></pre>');
  });

  it('lets a keyboard reach a long table that scrolls in its box', () => {
    expect(page('penguin-measurements')).toContain('<div class="table-scroll story-table" tabindex="0" role="region" aria-label="Every bird">');
  });

  it('names the packages a story’s source folder pins', () => {
    expect(page('penguin-measurements')).toContain(
      'pins <code>@borrowdale/charts</code>, <code>@borrowdale/core</code> and <code>@borrowdale/text</code> 0.8.0 from npm',
    );
    expect(page('champions-league-bracket')).toContain('pins <code>@borrowdale/core</code> and <code>@borrowdale/text</code> 0.8.0 from npm');
  });

  it.each(storyCharts)('lays out the $name chart', ({ spec }) => {
    expect(layoutChart.bind(null, { ...spec, seed: 7 })).not.toThrow();
  });

  it.each(stories)('lists $slug on the examples page', (s) => {
    expect(pageHtml('/examples/')).toContain(`href="${storyPath(s)}"`);
  });
});

describe('the control for another way to see a story', () => {
  afterEach(() => {
    storyState.view = {};
  });

  it('offers each drawing, the first chosen, where a story has more than one', () => {
    expect(page('penguin-measurements')).toContain(
      '<select id="story-view"><option value="bill" selected>Bill length</option><option value="flipper">Flipper length</option></select>',
    );
  });

  it('shows the drawing chosen last, with its own note', () => {
    storyState.view['penguin-measurements'] = 'flipper';
    expect(page('penguin-measurements')).toContain('<option value="flipper" selected>Flipper length</option>');
    expect(page('penguin-measurements')).toContain('<p>The violins and boxes in the figure, drawn from flipper lengths with a 2 mm bandwidth.</p>');
    expect(page('penguin-measurements')).not.toContain('<h3>Bill lengths by species</h3>');
  });

  it('offers no choice where a story has one other drawing', () => {
    expect(page('champions-league-bracket')).not.toContain('<select');
  });
});

describe('data story values', () => {
  it.each([
    ['Adélie', '151', '190', '38.8'],
    ['Chinstrap', '68', '196', '49.55'],
    ['Gentoo', '123', '216', '47.3'],
  ])('gives %s penguins their count and median measurements', (...row) => {
    expect(rowsOf('penguin-measurements', 'Medians by species')).toContainEqual(row);
  });

  it('lists every measured penguin', () => {
    expect(rowsOf('penguin-measurements', 'Every bird')).toHaveLength(342);
  });

  it('gives the May-to-August fall in Texas and Utah that the finding states', () => {
    expect(rowsOf('oil-price-change', 'May and August, US dollars per barrel')).toContainEqual(['Texas', '$106.68', '$80.77', '−$25.91']);
    expect(rowsOf('oil-price-change', 'May and August, US dollars per barrel')).toContainEqual(['Utah', '$82.14', '$67.75', '−$14.39']);
  });

  it('gives each month’s prices from the line at that month', () => {
    expect(rowsOf('oil-price-change', 'Monthly prices, US dollars per barrel')).toContainEqual(['May', '$105.01', '$106.68', '$82.14', '$82.14', '$106.68']);
  });

  it('gives every bird its flipper and bill length, each bill to its measured decimal', () => {
    expect(rowsOf('penguin-measurements', 'Every bird')[0]).toEqual(['Adélie', '181', '39.1']);
    expect(rowsOf('penguin-measurements', 'Every bird')[8]).toEqual(['Adélie', '190', '42.0']);
  });

  it('gives Oklahoma’s May and August prices to the cent', () => {
    expect(rowsOf('oil-price-change', 'May and August, US dollars per barrel')).toContainEqual(['Oklahoma', '$102.50', '$80.50', '−$22.00']);
  });

  it('gives daylight on the 25th of each month in each city', () => {
    expect(rowsOf('christmas-daylight', 'Hours of daylight on the 25th of each month, 2026')).toContainEqual(['Jun', '21.11', '15.96', '9.90']);
  });

  it('gives Virginia’s 2025 total as the finding states', () => {
    expect(rowsOf('virginia-electricity', 'Annual commercial electricity sales, TWh')).toContainEqual(['2025', '86.62']);
  });

  // 31 goals: Argentina 15, with Messi's 7, and France 16, with Mbappé's 8, as the story states.
  it('gives every goal both finalists scored in Qatar', () => {
    expect(rowsOf('argentina-france-2022', 'Goals in Qatar by scorer and round')).toEqual([
      ['Argentina', 'Messi', 'Group stage', '2'],
      ['Argentina', 'Messi', 'Round of 16', '1'],
      ['Argentina', 'Messi', 'Quarter-final', '1'],
      ['Argentina', 'Messi', 'Semi-final', '1'],
      ['Argentina', 'Messi', 'Final', '2'],
      ['Argentina', 'Álvarez', 'Group stage', '1'],
      ['Argentina', 'Álvarez', 'Round of 16', '1'],
      ['Argentina', 'Álvarez', 'Semi-final', '2'],
      ['Argentina', 'Di María', 'Final', '1'],
      ['Argentina', 'Fernández', 'Group stage', '1'],
      ['Argentina', 'Mac Allister', 'Group stage', '1'],
      ['Argentina', 'Molina', 'Quarter-final', '1'],
      ['France', 'Mbappé', 'Group stage', '3'],
      ['France', 'Mbappé', 'Round of 16', '2'],
      ['France', 'Mbappé', 'Final', '3'],
      ['France', 'Giroud', 'Group stage', '2'],
      ['France', 'Giroud', 'Round of 16', '1'],
      ['France', 'Giroud', 'Quarter-final', '1'],
      ['France', 'Hernández', 'Semi-final', '1'],
      ['France', 'Kolo Muani', 'Semi-final', '1'],
      ['France', 'Rabiot', 'Group stage', '1'],
      ['France', 'Tchouaméni', 'Quarter-final', '1'],
    ]);
  });

  it('gives a tie won on penalties its shoot-out', () => {
    expect(rowsOf('champions-league-bracket', 'Every tie')).toContainEqual(['Quarter-finals', 'Real Madrid 4–4 Man City, 4–3 on penalties']);
  });

  it('gives Christmas daylight in Cape Town and Reykjavík as the finding states', () => {
    expect(rowsOf('christmas-daylight', 'Christmas Day, local time')).toContainEqual(['Cape Town', '05:35', '20:00', '14 h 25 min']);
    expect(rowsOf('christmas-daylight', 'Christmas Day, local time')).toContainEqual(['Reykjavík', '11:25', '15:33', '4 h 8 min']);
  });

  it('puts Honolulu’s midnight 24 hours after Kiritimati’s', () => {
    expect(rowsOf('new-year-midnights', 'Local midnight on 1 January 2027')).toContainEqual(['Honolulu', '2027-01-01 10:00', '24']);
  });

  it('gives the February sales of every year, 6.38 TWh in 2025 as the finding states', () => {
    expect(rowsOf('virginia-electricity', 'Monthly commercial electricity sales, TWh')).toContainEqual(['Feb', '3.86', '4.28', '4.42', '5.26', '5.37', '6.21', '6.38']);
  });

  it('gives Apollo 11’s two intervals their durations', () => {
    expect(rowsOf('apollo-11-timeline', 'Intervals, in hours since launch')).toEqual([
      ['On the Moon', '102.76', '124.37', '21 h 36 min'],
      ['Hatch open', '109.13', '111.65', '2 h 32 min'],
    ]);
  });

  // The parts follow one another from liftoff to splashdown, 195.31 hours later, as the finding states.
  it('gives every part of Apollo 11 in mission order', () => {
    expect(rowsOf('apollo-11-timeline', 'The parts of the mission, in hours since launch')).toEqual([
      ['Earth orbit › Launch', '0.00', '0.20', '0 h 12 min'],
      ['Earth orbit › In Earth orbit', '0.20', '2.84', '2 h 38 min'],
      ['Outbound › Docking with Eagle', '2.84', '4.28', '1 h 27 min'],
      ['Outbound › Coast to the Moon', '4.28', '75.83', '71 h 33 min'],
      ['At the Moon › In orbit', '75.83', '100.20', '24 h 22 min'],
      ['At the Moon › Descent', '100.20', '102.76', '2 h 34 min'],
      ['At the Moon › On the Moon › Before', '102.76', '109.13', '6 h 22 min'],
      ['At the Moon › On the Moon › Hatch open', '109.13', '111.65', '2 h 32 min'],
      ['At the Moon › On the Moon › After', '111.65', '124.37', '12 h 43 min'],
      ['At the Moon › Ascent', '124.37', '128.05', '3 h 41 min'],
      ['At the Moon › In orbit again', '128.05', '135.40', '7 h 21 min'],
      ['Homebound › Coast to Earth', '135.40', '194.82', '59 h 26 min'],
      ['Homebound › Entry', '194.82', '195.31', '0 h 29 min'],
    ]);
  });

  it('keeps Apollo 11’s sunburst in mission order', () => {
    expect(seriesNamed(chartNamed('apollo-11-mission'), 'hierarchy', 'Apollo 11')).toMatchObject({ sort: false });
  });

  // Hours 6 to 8, from China's midnight to India's, add up to 3,828.8 million: the finding's "more than 3.8 billion".
  it('gives the hours from China’s midnight to India’s the people the finding states', () => {
    expect(rowsOf('new-year-midnights', 'People reaching midnight in each hour, millions').slice(6, 9)).toEqual([
      ['6', '1,608.9', '0.0', '3.4', '0.0', '0.0', '0.0', '0.0', '1,612.3'],
      ['7', '489.0', '0.0', '13.0', '0.0', '0.0', '0.0', '0.0', '502.0'],
      ['8', '13.7', '1,691.7', '9.2', '0.0', '0.0', '0.0', '0.0', '1,714.5'],
    ]);
  });

  // Guadeloupe and Martinique, part of France's World Bank population, reach midnight in hour 18.
  it('counts France’s overseas departments in their own hours', () => {
    expect(rowsOf('new-year-midnights', 'People reaching midnight in each hour, millions')[18]).toEqual(['18', '0.0', '0.0', '0.8', '0.0', '0.0', '83.1', '2.6', '86.5']);
  });

  // All hours add up to the 8.19 billion people of the 217 economies, 47% of whom reach midnight in hours 6 to 8.
  it('adds every hour up to the people the finding counts', () => {
    expect(rowsOf('new-year-midnights', 'People reaching midnight in each hour, millions')).toContainEqual(['All hours', '2,367.5', '1,692.3', '932.5', '828.0', '1,321.7', '666.6', '383.5', '8,192.1']);
  });

  it('scores the six goals of the 2022 final in order', () => {
    expect(rowsOf('argentina-france-2022', 'Goals in the final')).toEqual([
      ['23', 'Argentina', '1–0'],
      ['36', 'Argentina', '2–0'],
      ['80', 'France', '2–1'],
      ['81', 'France', '2–2'],
      ['108', 'Argentina', '3–2'],
      ['118', 'France', '3–3'],
    ]);
  });

  // matches.mjs writes the match list and specs.mjs both specs from it. A new digest belongs to a new run of
  // the scripts, never to an edit by hand, which could leave the tree and the tables telling different matches.
  it.each([
    ['matches.json', '697d9812b0030d22'],
    ['specs/14-boxing-day.json', '16a5672107f53267'],
    ['specs/14-boxing-day-clubs.json', '22f5a416efcf88fa'],
  ])('holds the Boxing Day %s as its script wrote it', (file, expected) => {
    expect(digest(`boxing-day-tree/${file}`)).toBe(expected);
  });

  it('checks out in the Boxing Day README the version of the season files its page links', () => {
    expect(readme(story('boxing-day-tree'))).toContain(`git -C england checkout ${sourceCommit(story('boxing-day-tree'))}\n`);
  });

  // The finding, the alt text, the light-hearted notes and the figure's own text write numbers like these by
  // hand, so change them together.
  it('hangs every Boxing Day match on the tree', () => {
    expect(rowsOf('boxing-day-tree', 'Boxing Day matches by number of goals')).toEqual([
      ['9', '1', '0', '0', '1'],
      ['8', '0', '1', '0', '1'],
      ['7', '5', '0', '0', '5'],
      ['6', '5', '2', '1', '8'],
      ['5', '12', '0', '11', '23'],
      ['4', '21', '13', '17', '51'],
      ['3', '32', '0', '26', '58'],
      ['2', '26', '30', '12', '68'],
      ['1', '22', '0', '15', '37'],
      ['0', '0', '31', '0', '31'],
      ['All matches', '124', '77', '82', '283'],
    ]);
  });

  it('counts beside each branch the matches on it', () => {
    expect(chartNamed('boxing-day-tree').annotations).toMatchObject([
      { at: [expect.any(Number), 9], text: '1' },
      { at: [expect.any(Number), 8], text: '1' },
      { at: [expect.any(Number), 7], text: '5' },
      { at: [expect.any(Number), 6], text: '8' },
      { at: [expect.any(Number), 5], text: '23' },
      { at: [expect.any(Number), 4], text: '51' },
      { at: [expect.any(Number), 3], text: '58' },
      { at: [expect.any(Number), 2], text: '68' },
      { at: [expect.any(Number), 1], text: '37' },
      { at: [expect.any(Number), 0], text: '31' },
    ]);
  });

  it('gives Boxing Day and the other days the goals a match that the myth compares', () => {
    expect(rowsOf('boxing-day-tree', 'Goals a match, Boxing Day and other days')).toEqual([
      ['26 December', '283', '766', '2.71'],
      ['Other days, 1992/93 to 2025/26', '12,883', '34,712', '2.69'],
    ]);
  });

  it.each([
    ['Leicester City', '18', '2', '3', '13', '17', '42', '−25'],
    ['Norwich City', '8', '0', '1', '7', '1', '16', '−15'],
    ['Manchester United', '30', '23', '4', '3', '75', '31', '+44'],
  ])('gives %s its Boxing Day record', (...row) => {
    expect(rowsOf('boxing-day-tree', 'Every club on Boxing Day')).toContainEqual(row);
  });

  it('gives each of the 48 clubs a row, the highest goal difference first and the lowest last', () => {
    expect(rowsOf('boxing-day-tree', 'Every club on Boxing Day')).toHaveLength(48);
    expect(rowsOf('boxing-day-tree', 'Every club on Boxing Day')[0]?.[0]).toBe('Manchester United');
    expect(rowsOf('boxing-day-tree', 'Every club on Boxing Day')[47]?.[0]).toBe('Leicester City');
  });

  it.each([
    ['2021', 'Manchester City', '6–3', 'Leicester City'],
    ['2007', 'Chelsea', '4–4', 'Aston Villa'],
    ['2025', 'Manchester United', '1–0', 'Newcastle United'],
  ])('lists the %s match at %s', (...row) => {
    expect(rowsOf('boxing-day-tree', 'Every Boxing Day match')).toContainEqual(row);
  });

  it('lists all 283 Boxing Day matches', () => {
    expect(rowsOf('boxing-day-tree', 'Every Boxing Day match')).toHaveLength(283);
  });

  it('draws the five highest and the five lowest goal differences', () => {
    expect(axisOf(chartNamed('boxing-day-presents-and-coal'), 'y')?.categories).toEqual([
      'Manchester United', 'Liverpool', 'Tottenham Hotspur', 'Arsenal', 'Manchester City',
      'Aston Villa', 'Middlesbrough', 'Norwich City', 'West Bromwich Albion', 'Leicester City',
    ]);
    expect(seriesNamed(chartNamed('boxing-day-presents-and-coal'), 'bar', 'Presents').data).toEqual([44, 37, 31, 27, 18, null, null, null, null, null]);
    expect(seriesNamed(chartNamed('boxing-day-presents-and-coal'), 'bar', 'Coal').data).toEqual([null, null, null, null, null, -14, -14, -15, -16, -25]);
  });

  it('refuses a gap in a series that a table prints', () => {
    expect(values.bind(null, gap, 'bar', 'Sales')).toThrow('has null at 1, not a number');
  });

  it('refuses a gap in a line that a table prints', () => {
    expect(points.bind(null, lineGap, 'xyLine', 'Sales')).toThrow('has a gap at 1, not a point');
  });

  it.each([
    { case: 'a gap in a band', read: bands.bind(null, bandGap, 'Range'), message: 'has a gap at 1' },
    { case: 'a milestone where a span is needed', read: spans.bind(null, milestone, 'Days'), message: 'has undefined at 0, not a number' },
    { case: 'a span where a milestone is needed', read: milestones.bind(null, span, 'Days'), message: 'has an end at 0' },
    { case: 'a line with no point at x', read: lineAt.bind(null, line, 'Sales', 5), message: 'has no point at x = 5' },
    { case: 'an index past the end', read: at.bind(null, [1], 1), message: 'No value at index 1 of 1' },
    { case: 'a value written as text', read: values.bind(null, wordBar, 'bar', 'Sales'), message: 'has "5" at 0, not a number' },
    { case: 'a point with no y value', read: points.bind(null, halfPoint, 'xyLine', 'Sales'), message: 'has null at 0, not a number' },
    { case: 'a point with no x value', read: points.bind(null, noX, 'xyLine', 'Sales'), message: 'has null at 0, not a number' },
    { case: 'a band with no high value', read: bands.bind(null, noHigh, 'Range'), message: 'has null at 0, not a number' },
    { case: 'a span from a date', read: spans.bind(null, datedSpan, 'Days'), message: 'has "2026-01-01" at 0, not a number' },
    { case: 'a milestone at a date', read: milestones.bind(null, datedMilestone, 'Days'), message: 'has "2026-01-01" at 0, not a number' },
    { case: 'an infinite value', read: values.bind(null, endless, 'bar', 'Sales'), message: 'has Infinity at 0, not a number' },
    { case: 'a place the axis has no label for', read: axisLabel.bind(null, gap, 'x', 5), message: 'The x axis has no label at 5' },
    { case: 'a leaf with no value', read: leaves.bind(null, valuelessLeaf, 'Tree'), message: 'has undefined at 0, not a number' },
    { case: 'a count written as text', read: setRows.bind(null, wordCount, 'Rows'), message: 'has "2" at 0, not a number' },
  ])('refuses $case', ({ read, message }) => {
    expect(read).toThrow(message);
  });

  it('reads a parallel sets row with no count as one', () => {
    expect(setRows(uncounted, 'Rows')).toEqual([{ values: ['x', 'y'], count: 1 }]);
  });

  it('refuses a series name the chart does not have', () => {
    expect(seriesNamed.bind(null, chartNamed('virginia-monthly-sales'), 'xyLine', '2018')).toThrow('has no xyLine series named "2018"');
  });

  it('refuses a series of the wrong type', () => {
    expect(seriesNamed.bind(null, chartNamed('virginia-monthly-sales'), 'bar', '2019')).toThrow('has no bar series named "2019"');
  });

  it('refuses a story folder whose packages are pinned to different versions', () => {
    expect(pinned.bind(null, { dependencies: { '@borrowdale/core': '0.8.0', '@borrowdale/text': '0.9.0' } })).toThrow('one exact version');
  });

  it('refuses a story folder whose packages are given a range', () => {
    expect(pinned.bind(null, { dependencies: { '@borrowdale/core': '^0.8.0' } })).toThrow('one exact version');
  });

  it('refuses a range that starts with an exact version', () => {
    expect(pinned.bind(null, { dependencies: { '@borrowdale/core': '0.8.0 - 0.9.0' } })).toThrow('one exact version');
  });
});

describe('other ways to see a story', () => {
  // The nine matches of 1992, in the order of the match list.
  it('gives the dot plot each match’s goals', () => {
    expect(seriesNamed(chartNamed('boxing-day-undecorated'), 'distribution', 'Matches').data).toHaveLength(283);
    expect(seriesNamed(chartNamed('boxing-day-undecorated'), 'distribution', 'Matches').data.slice(0, 9)).toEqual([0, 4, 2, 3, 2, 4, 2, 0, 6]);
  });

  it('gives each of 34 Boxing Days a bar, the last three with 5, 8 and 1 matches', () => {
    expect(axisOf(chartNamed('boxing-day-matches-by-year'), 'x')?.categories).toHaveLength(34);
    expect(axisOf(chartNamed('boxing-day-matches-by-year'), 'x')?.categories?.slice(-3)).toEqual(['2023', '2024', '2025']);
    expect(seriesNamed(chartNamed('boxing-day-matches-by-year'), 'bar', 'Matches on 26 December').data.slice(-3)).toEqual([5, 8, 1]);
  });

  it('redraws the penguin violins and boxes from bill lengths', () => {
    expect(seriesNamed(chartNamed('penguin-bill-violins'), 'distribution', 'Adélie').data).toHaveLength(151);
    expect(seriesNamed(chartNamed('penguin-bill-violins'), 'distribution', 'Adélie').data.slice(0, 3)).toEqual([39.1, 39.5, 40.3]);
  });

  it('draws the bill violins with a 1 mm bandwidth', () => {
    expect(seriesNamed(chartNamed('penguin-bill-violins'), 'distribution', 'Adélie')).toMatchObject({ bandwidth: 1 });
  });

  it('draws each species’ box from its own bill lengths', () => {
    expect(seriesNamed(chartNamed('penguin-bill-violins'), 'distribution', 'Gentoo quartiles').data).toHaveLength(123);
    expect(seriesNamed(chartNamed('penguin-bill-violins'), 'distribution', 'Gentoo quartiles').data.slice(0, 3)).toEqual([46.1, 50, 48.7]);
  });

  it('colours each Virginia month by its sales', () => {
    expect(seriesNamed(chartNamed('virginia-sales-against-2019-peak'), 'heatmap', 'Commercial electricity sales').data).toContainEqual([
      'Feb',
      '2025',
      6.3804,
    ]);
  });

  it('rings each month with its daylight', () => {
    expect(seriesNamed(chartNamed('daylight-rings'), 'polarHeatmap', 'Daylight').data).toContainEqual(['Jun', 'Reykjavík', 21.11]);
  });

  it('colours the Virginia months from the 2019 peak up', () => {
    expect(chartNamed('virginia-sales-against-2019-peak').colorAxis?.breaks).toEqual([5.08858]);
  });

  it('draws a ring of daylight for each city', () => {
    expect(axisOf(chartNamed('daylight-rings'), 'radius')?.categories).toEqual(['Reykjavík', 'Budapest', 'Cape Town']);
  });

  it('puts the final at the root of the knockout tree, fed by the two semi-finals', () => {
    expect(seriesNamed(chartNamed('champions-league-knockout-tree'), 'hierarchy', 'Knockout rounds').data).toMatchObject({
      name: 'Real Madrid 2–0 Dortmund',
      children: [{ name: 'Real Madrid 4–3 Bayern' }, { name: 'Dortmund 2–0 Paris SG' }],
    });
  });

  it('builds the knockout tree down to the round of 16, shoot-outs included', () => {
    expect(seriesNamed(chartNamed('champions-league-knockout-tree'), 'hierarchy', 'Knockout rounds').data).toMatchObject({
      children: [
        {
          children: [
            { name: 'Real Madrid 4–4 Man City (4–3 p.)', children: [{ name: 'Real Madrid 2–1 Leipzig' }, { name: 'Man City 6–2 Copenhagen' }] },
            { name: 'Bayern 3–2 Arsenal' },
          ],
        },
        { name: 'Dortmund 2–0 Paris SG' },
      ],
    });
  });
});
