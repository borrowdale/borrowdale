import { escape } from './drawing';
import { chartView, chartCodeDetails } from './chart-view';
import { tableHtml } from './data-table';
import { examplePath, siteUrl } from './routing';
import { stories, storyPath, type Story, type StoryChart, type StoryTable } from './stories';

/** Which drawing each story's "See it another way" section shows, by slug; the first option until changed. */
export const storyState: { view: Record<string, string> } = { view: {} };
/** The id of the select that chooses a story's other drawing. */
export const storyViewId = 'story-view';
const repository = 'https://github.com/borrowdale/borrowdale';
const list = new Intl.ListFormat('en-GB', { type: 'conjunction' });

function revision() {
  const value = import.meta.env.VITE_SOURCE_REVISION;
  if (!value) throw new Error('VITE_SOURCE_REVISION is not set: story pages link their source at a commit.');
  return value;
}
export const archiveName = (story: Story) => `${story.slug}-source.zip`;
/** Plain text with `code` spans, as the story texts write them. */
function prose(text: string) {
  return escape(text).replace(/`([^`]+)`/g, '<code>$1</code>');
}
function panel(item: StoryChart) {
  return `<article class="chart-panel story-panel"><header><div><h3>${escape(item.title)}</h3><p>${escape(item.note)}</p></div></header>${chartView(item.title, item.spec)}${chartCodeDetails(item.spec)}<p class="story-edit"><a class="text-link" href="${escape(examplePath({ category: 'charts', name: item.name }))}">Edit in the playground →</a></p></article>`;
}
// A long table scrolls inside its box, so the box takes keyboard focus and is named by the caption.
function table({ caption, columns, rows }: StoryTable) {
  return `<div class="table-scroll story-table" tabindex="0" role="region" aria-label="${escape(caption)}">${tableHtml(caption, columns, rows)}</div>`;
}
function aside({ aside }: Story) {
  if (!aside) return '';
  return `<section class="story-section" id="aside" aria-labelledby="aside-title"><h2 id="aside-title">${escape(aside.title)}</h2><ul class="story-aside" role="list">${aside.items.map(({ label, text }) => `<li><strong>${escape(label)}:</strong> ${prose(text)}</li>`).join('')}</ul></section>`;
}
function anotherWay(story: Story) {
  const view = story.view;
  if (!view) return '';
  const chosen = view.options.find((o) => o.value === storyState.view[story.slug]) ?? view.options[0];
  const control =
    view.options.length > 1
      ? `<label class="story-control">${escape(view.label)} <select id="${storyViewId}">${view.options
          .map((o) => `<option value="${escape(o.value)}"${o === chosen ? ' selected' : ''}>${escape(o.label)}</option>`)
          .join('')}</select></label>`
      : '';
  return `<section class="story-section" id="another-way" aria-labelledby="another-way-title"><h2 id="another-way-title">See it another way</h2><p>${prose(chosen.note)}</p>${control}${panel(chosen.chart)}</section>`;
}
// The figure's own charts. A figure that is not a chart, as the bracket is not, has none to show.
function figureCharts(story: Story) {
  if (!story.charts.length) return '';
  return `<section class="story-section" id="code" aria-labelledby="code-title"><h2 id="code-title">The charts and their code</h2><p>Each chart in the figure, drawn live by the packages this site is built with. Copy its code, or open it in the playground and change it.</p><div class="story-panels">${story.charts.map(panel).join('')}</div></section>`;
}
export function storyPage(story: Story) {
  const pagePath = storyPath(story);
  const { file, width, height, alt } = story.figure;
  const { version, names } = story.packages;
  const source = `${repository}/tree/${revision()}/apps/examples/data-stories/${story.slug}`;
  const download = (name: string, label: string) => `<li><a href="${escape(`${pagePath}${name}`)}" download>${label}</a></li>`;
  return `<article class="story">
<section class="page-heading story-heading"><p class="eyebrow">DATA STORY ${escape(story.edition)} / ${escape(story.kicker.toUpperCase())}</p><h1>${escape(story.title)}</h1><p>${prose(story.finding)}</p></section>
<figure class="story-figure"><img src="${escape(siteUrl(`${pagePath}${file}.svg`))}" width="${width}" height="${height}" alt="${escape(alt)}"><figcaption>${escape(story.date)}. ${escape(story.credit)}</figcaption></figure>
${aside(story)}
${anotherWay(story)}
<section class="story-section" id="how-it-works" aria-labelledby="how-it-works-title"><h2 id="how-it-works-title">How it works</h2>${story.how.map((p) => `<p>${prose(p)}</p>`).join('')}</section>
${figureCharts(story)}
<section class="story-section" id="data" aria-labelledby="data-title"><h2 id="data-title">Data and method</h2>${story.tables.map(table).join('')}<p>${prose(story.method)}</p><ul class="story-links">${story.sources.map((s) => `<li><a href="${escape(s.url)}" target="_blank" rel="noreferrer">${escape(s.label)} ↗</a></li>`).join('')}</ul></section>
<section class="story-section" id="download" aria-labelledby="download-title"><h2 id="download-title">Download and reproduce</h2><ul class="story-downloads">${download(`${file}.svg`, 'Figure as SVG')}${download(`${file}.png`, 'Figure as PNG')}${download(archiveName(story), 'Source as a zip archive')}<li><a href="${escape(source)}" target="_blank" rel="noreferrer">Source on GitHub, at the commit this page was built from ↗</a></li></ul><p>The archive holds the figure's code, its specs with every value drawn, the figure itself and the licences. To draw the figure again, unpack it and run, with Node.js 24:</p><pre class="story-command"><code>cd ${escape(story.slug)}
npm ci
node render-svg.mjs out</code></pre><p>The new <code>out/${escape(file)}.svg</code> is the figure above, byte for byte: <code>package-lock.json</code> pins ${list.format(names.map((n) => `<code>${escape(n)}</code>`))} ${escape(version)} from npm. The PNG is the same SVG, exported in a browser.</p></section>
</article>`;
}
/** The story cards on the examples page, in the order of the stories list. */
export function storyCards() {
  return `<section class="story-index" aria-labelledby="stories-title"><div class="section-top"><div><p class="eyebrow">REAL DATA, FROM FINDING TO CODE</p><h2 id="stories-title">Data stories</h2></div></div><p>Each story draws one finding with BorrowdaleJS and gives the figure, its code, its data and a download that draws it again.</p><div class="demo-grid">${stories
    .map(
      (s) =>
        `<a class="demo-card story-card" href="${escape(storyPath(s))}"><div class="demo-preview"><img src="${escape(siteUrl(`${storyPath(s)}${s.figure.file}.png`))}" width="${s.figure.width}" height="${s.figure.height}" alt="" loading="lazy"></div><div class="demo-caption"><small>DATA STORY ${escape(s.edition)} · ${escape(s.kicker.toUpperCase())}</small><h3>${escape(s.title)} ↗</h3><p>${escape(s.date)}</p></div></a>`,
    )
    .join('')}</div></section>`;
}
