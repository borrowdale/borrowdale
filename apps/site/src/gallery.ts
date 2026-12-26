import statisticalCases from '../../examples/statistical-cases.json';
import { presentationExamples, type ChartExample } from './chart-examples';
import { storyExamples } from './stories';
import coreCases from '../../../packages/core/test/golden/corpus.json';
import chartCases from '../../../packages/charts/test/golden/corpus.json';
import textCases from '../../../packages/text/test/golden/corpus.json';
import fillCases from '../../../packages/fills/test/golden/corpus.json';
import type { Shape, SketchOptions } from '@borrowdale/core';
import type { ChartSpec, ChordLinks, ContourDisplay, StackBaseline, VectorDisplay, VoronoiDisplay } from '@borrowdale/charts';
import type { LayoutTextOptions } from '@borrowdale/text';
import type { PatternOptions } from '@borrowdale/fills';
import { axisOf, chartsIn } from './data-table';
import { examplePath } from './routing';
import { figureCode, mapCode, patternCode, recipeCode, shapeCode, specCode, textCode } from './example-code';
import { layingOf, mapExamples, mapSpec } from './map-examples';
import { drawingsOf, panelExamples } from './panel-examples';
import { chart, map, panels, shapeSvg, textSvg, patternSvg, scribble, escape, seed } from './drawing';
import { familiesOf, familyLabel, familyPanel, familyPickerButton, usesPicker } from './family-picker';
type CategoryInfo = {
  /** The heading of the group, on its tab and in the index. */
  label: string;
  /** What the title of an example's page calls the example. */
  kind: string;
  /** What the description of an example's page calls it: search engines show it, so it stays as it is. */
  described: string;
  /** Whether it is drawn by toSvgChart, and so on a canvas too. */
  canvas: boolean;
  /** Whether its families are chart series types, which have plain names and groups. */
  series: boolean;
  /** Whether some of it draws the country map, which has to be loaded first. */
  countries: boolean;
};
/** The groups of the collection, in the order of their tabs. */
export const categoryInfo = {
  charts: { label: 'Charts', kind: 'Chart', described: 'charts', canvas: true, series: true, countries: false },
  panels: { label: 'Several panels', kind: 'Multi-panel', described: 'multi-panel', canvas: true, series: true, countries: true },
  maps: { label: 'Maps', kind: 'Map', described: 'maps', canvas: true, series: false, countries: true },
  shapes: { label: 'Shapes', kind: 'Shape', described: 'shapes', canvas: false, series: false, countries: false },
  text: { label: 'Text', kind: 'Text', described: 'text', canvas: false, series: false, countries: false },
  patterns: { label: 'Patterns', kind: 'Pattern', described: 'patterns', canvas: false, series: false, countries: false },
  components: { label: 'Components', kind: 'UI recipe', described: 'components', canvas: false, series: false, countries: false },
} satisfies Record<string, CategoryInfo>;
export type Category = keyof typeof categoryInfo;
export const categories = Object.keys(categoryInfo) as Category[];
export type Example = {
  name: string;
  category: Category;
  tag: string;
  families?: string[];
  /** What the search finds it by, beside its name, its tag and its families. */
  words?: string;
  render: (renderer: 'svg' | 'canvas') => string;
  /** Its code in the playground, which draws what `render` does. */
  code: () => string;
};
const json = (x: unknown) => JSON.stringify(x, null, 2);
export function codeBlock(code: string) {
  return `<div class="code-block"><div class="code-bar"><span>JavaScript</span><button class="copy-code" type="button">Copy code</button></div><pre tabindex="0" aria-label="Code"><code>${escape(code)}</code></pre></div>`;
}
export function chartCode(spec: ChartSpec) {
  return `import { layoutChart, toSvgChart } from '@borrowdale/charts';\nimport { excalifontFiles } from '@borrowdale/text/excalifont-files';\n\nconst spec = ${json({ ...spec, seed })};\nconst svg = toSvgChart(layoutChart(spec), { fontFiles: excalifontFiles });\ndocument.querySelector('#chart').innerHTML = svg;`;
}
const shapes: Example[] = coreCases.map((e) => ({
  name: e.name,
  category: 'shapes',
  tag: e.shape.kind,
  render: () => shapeSvg(e.shape as Shape, e.options as SketchOptions, 300, 180, true),
  code: () => shapeCode(e.shape, e.options),
}));
export const chartExamples = [...chartCases, ...presentationExamples, ...statisticalCases, ...storyExamples] as ChartExample[];
/**
 * What a series is called in the gallery: a statistical, unit or funnel series by its display, a
 * heatmap by its shape, prefixed `correlation` when it is one, a pictorial bar and a pie of pie by
 * name, a hierarchy by its display, a pack as circle packing (packed bubbles where it packs leaves
 * alone) and an upward icicle as a flame graph, a tree by the chart it makes, a Voronoi series by what
 * it draws, a contour series by its bands or lines, a vector series by its arrows, spikes or barbs, a
 * graph by the diagram it makes, a word cloud by name, an area on a centred or wiggling baseline as a
 * stream graph, a bump series by the chart it makes, parallel coordinates and parallel sets by name, else
 * its type.
 */
function seriesTag(series: ChartSpec['series'][number], spec: ChartSpec): string {
  switch (series.type) {
    case 'heatmap': {
      const shape = series.display === undefined || series.display === 'rect' ? 'heatmap' : `${series.display} heatmap`;
      return series.correlation ? `correlation ${shape}` : shape;
    }
    case 'bar':
      return series.shape === 'pictorial' ? 'pictorial bar' : series.type;
    case 'pie':
      return series.breakout ? 'pie of pie' : series.type;
    case 'market':
    case 'distribution':
    case 'relationship':
    case 'units':
    case 'funnel':
      return series.display;
    case 'hierarchy':
      return hierarchyTag(series);
    case 'voronoi':
      return voronoiTags[series.display ?? 'cells'];
    case 'contour':
      return contourTags[series.display ?? 'filled'];
    case 'vector':
      return vectorTags[series.display ?? 'arrow'];
    case 'graph':
      return graphTag(series);
    case 'wordCloud':
      return 'word cloud';
    case 'area':
      return (baselineOf(spec, series.axis) ?? 'zero') === 'zero' ? series.type : 'stream graph';
    case 'bump':
      return series.display === 'area' ? 'area bump chart' : 'bump chart';
    case 'parallelCoordinates':
      return 'parallel coordinates';
    case 'parallelSets':
      return 'parallel sets';
    default:
      return untagged(series);
  }
}
// A Voronoi series by what it draws of its points; a new display fails to compile until it has a tag.
const voronoiTags: Record<VoronoiDisplay, string> = {
  cells: 'voronoi',
  mesh: 'voronoi mesh',
  delaunay: 'delaunay triangulation',
  hull: 'convex hull',
};
// A contour series by how it shows its levels; a new display fails to compile until it has a tag.
const contourTags: Record<ContourDisplay, string> = {
  filled: 'filled contour',
  lines: 'contour lines',
};
// A vector series by the mark it draws; a new display fails to compile until it has a tag.
const vectorTags: Record<VectorDisplay, string> = {
  arrow: 'vector field',
  spike: 'spikes',
  barb: 'wind barbs',
};
// A hierarchy by its display: a pack as circle packing, or packed bubbles where it packs leaves alone,
// an upward icicle as a flame graph, and a tree by the chart it makes.
function hierarchyTag(series: Extract<ChartSpec['series'][number], { type: 'hierarchy' }>): string {
  switch (series.display) {
    case 'treemap':
    case 'sunburst':
      return series.display;
    case 'icicle':
      return series.direction === 'up' ? 'flame graph' : 'icicle';
    case 'pack':
      return (series.data.children ?? []).every((child) => child.children === undefined) ? 'packed bubbles' : 'circle packing';
    case 'voronoi':
      return 'voronoi treemap';
    case 'tree':
    case 'radialTree':
      return treeTag(series);
    case 'indentedTree':
      return 'indented tree';
    case 'wordTree':
      return 'word tree';
    case 'edgeBundling':
      return 'edge bundling';
    default:
      return untaggedDisplay(series);
  }
}
// A graph by the diagram it makes: a sankey running down or up as a vertical one, a chord diagram by
// how it joins its nodes, and a network of arrows as a directed one.
function graphTag(series: Extract<ChartSpec['series'][number], { type: 'graph' }>): string {
  switch (series.display) {
    case 'sankey':
      return series.direction === 'down' || series.direction === 'up' ? 'vertical sankey' : 'sankey';
    case 'chord':
      return chordTags[series.links ?? 'ribbon'];
    case 'arc':
      return 'arc diagram';
    case 'network':
      return series.links === 'arrow' ? 'directed network' : 'network';
    case 'tangledTree':
      return 'tangled tree';
    default:
      return untaggedDisplay(series);
  }
}
// A chord diagram by how it joins its nodes; a new way fails to compile until it has a tag.
const chordTags: Record<ChordLinks, string> = {
  ribbon: 'chord diagram',
  arrow: 'directed chord diagram',
  line: 'non-ribbon chord diagram',
};
// A hierarchy or graph display added without a case above fails to compile here.
function untaggedDisplay(series: never): string {
  return String(series);
}
// A tree by the chart it makes: a phylogenetic tree by its lengths, a dendrogram by its cluster
// layout, an organisation chart by its boxes, else a tree or a radial tree.
function treeTag(series: Extract<ChartSpec['series'][number], { display: 'tree' | 'radialTree' }>): string {
  if (series.distance === 'length') return 'phylogenetic tree';
  if (series.layout === 'cluster') return 'dendrogram';
  if (series.display === 'tree' && series.shape === 'box') return 'organisation chart';
  return series.display === 'tree' ? 'tree' : 'radial tree';
}
// The baseline of the axis an area's values are on: its own axis, or x where y is the band axis.
function baselineOf(spec: ChartSpec, axis: 'y' | 'y2' | undefined): StackBaseline | undefined {
  const key = axis === 'y2' ? 'y2' : axisOf(spec, 'y')?.type === 'band' ? 'x' : 'y';
  return axisOf(spec, key)?.baseline;
}
/** What a chart is called in the gallery: its series' tags, each once, in order. */
export function chartTag(spec: ChartSpec): string {
  return [...new Set(spec.series.map((series) => seriesTag(series, spec)))].join(' + ');
}
// The type of a series that need not say its display: one that must, added without a case above,
// fails to compile here.
function untagged(series: Exclude<ChartSpec['series'][number], { display: string }>): string {
  return series.type;
}
const charts: Example[] = chartExamples.map((e) => ({
  name: e.name,
  category: 'charts',
  tag: chartTag(e.spec),
  families: [...new Set(e.spec.series.map((s) => s.type))],
  render: (renderer) => chart(e.spec, renderer, e.images),
  code: () => specCode(e.spec, e.images),
}));
const counted = (count: number, what: string): string[] => (count === 0 ? [] : [count === 1 ? what : `${count} ${what}s`]);
const severalCharts: Example[] = panelExamples.map((e) => {
  const maps = Object.values(e.drawings ?? {});
  return {
    name: e.name,
    category: 'panels',
    tag: [...counted(chartsIn(e.spec).length, 'chart'), ...counted(maps.length, 'map')].join(' + '),
    families: [...new Set([...chartsIn(e.spec), ...maps].flatMap(({ series = [] }) => series.map((s) => s.type)))],
    words: e.spec.panels.some(({ insets = [] }) => insets.length > 0) ? 'insets' : '',
    render: (renderer) => panels(e.spec, renderer, drawingsOf(e)),
    code: () => figureCode(e),
  };
});
const maps: Example[] = mapExamples.map((e) => ({
  name: e.name,
  category: 'maps',
  tag: layingOf(e),
  families: [layingOf(e), ...new Set((e.spec.series ?? []).map((s) => s.type))],
  render: (renderer) => map(mapSpec(e), renderer),
  code: () => mapCode(e),
}));
const texts: Example[] = textCases.map((e) => ({
  name: e.name,
  category: 'text',
  tag: e.name.startsWith('every-') ? 'character sets' : 'layout',
  render: () => {
    const t = textSvg(e.text, e.options as LayoutTextOptions);
    return `${t.svg}${t.missing.length ? `<span class="fallback-note">Fallback glyphs: ${escape(t.missing.join(' '))}</span>` : ''}`;
  },
  code: () => textCode(e.text, e.options),
}));
const patterns: Example[] = fillCases.map((e) => ({
  name: e.name,
  category: 'patterns',
  tag: e.options.kind,
  render: () => patternSvg(e.options as PatternOptions),
  code: () => patternCode(e.options),
}));
// Each UI recipe is written once, with ${frame(width,height,fill)} where a sketched frame goes: the
// playground shows this markup as code, and the gallery draws the frames into it for its preview.
const recipes = [
  {
    name: 'Primary action',
    tag: 'button',
    template:
      '<button class="sketch-button">${frame(260,64,"#f0c557")}<span>Make something ↗</span></button>',
  },
  {
    name: 'Choice controls',
    tag: 'checkbox',
    template:
      '<fieldset class="recipe-choices"><legend>Layers</legend><label><input type="checkbox" checked> Show labels</label><label><input type="checkbox"> Show grid</label></fieldset>',
  },
  {
    name: 'Segmented control',
    tag: 'radio',
    template:
      '<fieldset class="recipe-segments"><legend>Range</legend><label><input type="radio" name="range" checked><span>Week</span></label><label><input type="radio" name="range"><span>Month</span></label><label><input type="radio" name="range"><span>Year</span></label></fieldset>',
  },
  {
    name: 'Metric card',
    tag: 'card',
    template:
      '<div class="recipe-metric">${frame(260,145,"#f5e9c4")}<div><small>Sketches made</small><strong>12,480</strong><span>↑ 18% this month · sample data</span></div></div>',
  },
  {
    name: 'Status chips',
    tag: 'badge',
    template:
      '<div class="recipe-badges"><span>${frame(120,44,"#dfebd9")}<b>Ready</b></span><span>${frame(120,44,"#f5df9c")}<b>In progress</b></span><span>${frame(120,44,"#e3e5ec")}<b>Draft</b></span></div>',
  },
  {
    name: 'Progress indicator',
    tag: 'progress',
    template:
      '<div class="recipe-progress"><label>Collection complete <span>68%</span></label><progress max="100" value="68">68%</progress></div>',
  },
  {
    name: 'Note & disclosure',
    tag: 'disclosure',
    template:
      '<details class="recipe-note"><summary>A small observation</summary><p>Data can feel human without losing its precision.</p></details>',
  },
  {
    name: 'Form field',
    tag: 'input',
    template:
      '<label class="recipe-input">Name your collection<input placeholder="A new perspective…" maxlength="80"></label>',
  },
];
const recipeHtml = (template: string) =>
  template.replace(/\$\{frame\((\d+),(\d+),"(#[0-9a-f]+)"\)\}/g, (_, width, height, fill) =>
    scribble(Number(width), Number(height), fill),
  );
const components: Example[] = recipes.map((e) => ({
  name: e.name,
  tag: e.tag,
  category: 'components',
  render: () => recipeHtml(e.template),
  code: () => recipeCode(e.template),
}));
export const examples: Example[] = [...charts, ...severalCharts, ...maps, ...shapes, ...texts, ...patterns, ...components];
export const galleryState = {
  category: 'charts' as Category,
  search: '',
  tag: 'all',
  page: 0,
  renderer: 'svg' as 'svg' | 'canvas',
};
function exampleIndex() {
  return `<details class="example-index"><summary>Browse all ${examples.length} playgrounds</summary>${categories
    .map(
      (category) =>
        `<section><h2>${categoryInfo[category].label}</h2><ul>${examples
          .filter((e) => e.category === category)
          .map((e) => `<li><a href="${examplePath(e)}">${escape(e.name.replaceAll('-', ' '))}</a></li>`)
          .join('')}</ul></section>`,
    )
    .join('')}</details>`;
}
/** Shows the examples of one family, or of `all`, from the first page. */
export function showFamily(family: string): void {
  galleryState.tag = family;
  galleryState.page = 0;
}
/** What a link changes in what the collection shows: nothing; the family; or the category with its family. */
export type Arrival = { category?: never; tag?: never; page?: never } | { category?: never; tag: string; page: 0 } | { category: Category; tag: string; page: 0 };
// A family's name is short. A link that asks for one longer than this asks for none: at a million
// letters it would stop the page.
const LONGEST_FAMILY = 32;
/**
 * How a followed link or a fresh load changes what the collection shows: not at all; to a `family`,
 * from its first page; or to a `category`, with the family asked for or else all of them. A family no
 * example has shows the page of no examples; one of more than 32 letters is none.
 */
export function arrival(search: string): Arrival {
  const params = new URLSearchParams(search);
  const category = categories.find((name) => name === params.get('category'));
  const asked = params.get('family')?.trim();
  const family = asked && asked.length <= LONGEST_FAMILY ? asked : undefined;
  if (category) return { category, tag: family ?? 'all', page: 0 };
  return family ? { tag: family, page: 0 } : {};
}
// The control a family of `category` is chosen with. A long list of families that are drawn as
// charts gets the button that opens the panel of drawings. Any other list is a dropdown, with an
// option for a family a link asked for that no example here has.
function familyFilter(category: Category, families: string[], chosen: string): string {
  const { canvas, series } = categoryInfo[category];
  if (usesPicker(families, canvas)) return familyPickerButton(chosen === 'all' ? 'All families' : familyLabel(chosen, series));
  const option = (family: string) => `<option value="${escape(family)}"${chosen === family ? ' selected' : ''}>${escape(familyLabel(family, series))}</option>`;
  return `<label>Family <select id="gallery-family"><option value="all">All families</option>${families.map(option).join('')}${chosen === 'all' || families.includes(chosen) ? '' : option(chosen)}</select></label>`;
}
/** What the panel of drawings holds when it opens: the families of the category shown, the chosen one pressed. */
export function shownFamilyPanel(): string {
  const { category, tag } = galleryState;
  return familyPanel(
    examples.filter((example) => example.category === category),
    tag,
    categoryInfo[category].series,
  );
}
export function gallery() {
  const state = galleryState;
  const tags = [...new Set(examples.filter((x) => x.category === state.category).flatMap(familiesOf))];
  const { series } = categoryInfo[state.category];
  const filtered = examples.filter(
    (x) =>
      x.category === state.category &&
      (state.tag === 'all' || familiesOf(x).includes(state.tag)) &&
      // By the names the filter shows too, such as "Prices and indicators" for `market`.
      `${x.name} ${x.tag} ${x.families?.join(' ') ?? ''} ${familiesOf(x).map((family) => familyLabel(family, series)).join(' ')} ${x.words ?? ''}`
        .toLowerCase()
        .includes(state.search.toLowerCase()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 12));
  state.page = Math.min(state.page, pages - 1);
  const visible = filtered.slice(state.page * 12, state.page * 12 + 12);
  return `<section class="page-heading"><p class="eyebrow">THE PLAYGROUND / ${examples.length} EXAMPLES</p><h1>A mark for every idea.</h1><p>Explore every reference example, then take the code and make it yours.<br>Real BorrowdaleJS output. No screenshot stand-ins.</p></section>
 <div class="gallery-tools"><div class="tabs" role="group" aria-label="Example category">${categories.map((c) => `<button data-category="${c}" class="${c === state.category ? 'selected' : ''}" aria-pressed="${c === state.category}">${categoryInfo[c].label} <small>${examples.filter((e) => e.category === c).length}</small></button>`).join('')}</div>
 <div class="filter-row"><label class="search">⌕ <input id="gallery-search" type="search" placeholder="Find an example…" aria-label="Search examples" value="${escape(state.search)}"></label>${familyFilter(state.category, tags, state.tag)}${categoryInfo[state.category].canvas ? `<label>Render <select id="gallery-renderer"><option value="svg" ${state.renderer === 'svg' ? 'selected' : ''}>SVG</option><option value="canvas" ${state.renderer === 'canvas' ? 'selected' : ''}>Canvas</option></select></label>` : ''}</div></div>
 <p class="gallery-note">${state.category === 'components' ? 'UI recipes built with BorrowdaleJS primitives and native HTML—not a separate component package.' : state.category === 'text' ? 'Includes anchors, baselines, rotation, character sets, normalization and explicit fallback cases.' : 'Reference fixtures cover supported families and edge cases. Numeric and style combinations are open-ended.'}</p>
 <div class="gallery-grid">${
   visible
     .map((e, i) => {
       let preview: string;
       try {
         preview = e.render(state.renderer);
       } catch (error) {
         preview = `<p class="render-error">${escape(error)}</p>`;
       }
       return `<a class="example-card" href="${examplePath(e)}" aria-label="Open ${escape(e.name.replaceAll('-', ' '))} playground, ${escape(e.tag)}"><div class="example-preview ${state.category}" inert aria-hidden="true">${preview}</div><div class="example-caption"><span class="example-number">${String(state.page * 12 + i + 1).padStart(2, '0')}</span><div><h2>${escape(e.name.replaceAll('-', ' '))}</h2><span>${escape(e.tag)}</span></div></div><div class="example-open">Edit code & explore <span>↗</span></div></a>`;
     })
     .join('') ||
   '<div class="empty"><h2>No examples found.</h2><p>Try a different name or family.</p><button id="clear-search" class="button">Reset filters</button></div>'
 }</div>
 <div class="pagination"><span>${filtered.length} examples · Page ${state.page + 1} of ${pages}</span><div><button data-page="-1" ${state.page === 0 ? 'disabled' : ''}>← Previous</button><button data-page="1" ${state.page === pages - 1 ? 'disabled' : ''}>Next →</button></div></div>
 ${exampleIndex()}<section class="text-playground panel"><div><p class="eyebrow">TRY THE LETTERING</p><h2>Find your own words.</h2><p>Measured and drawn with @borrowdale/text.</p></div><label>Your text<input id="live-text" value="Hello, BorrowdaleJS!" maxlength="100"></label><label>Size <input id="live-size" type="range" min="16" max="64" value="36"></label><div id="live-text-output"></div><details><summary>View code</summary><div id="live-text-code"></div></details></section>`;
}
