import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { InsetSpec, PanelsSpec } from '@borrowdale/charts';
import figures from '../../../packages/charts/test/golden/panels.json';
import mapFigures from '../../../packages/geo/test/golden/panels.json';
import { chartsIn, dataRows, dataTable } from '../src/data-table';
import { panels } from '../src/drawing';
import { findExample } from '../src/editor';
import { examples, galleryState } from '../src/gallery';
import { loadCountries } from '../src/map-examples';
import { metadata } from '../src/metadata';
import { pageHtml } from '../src/pages';
import { panelExamples } from '../src/panel-examples';

beforeAll(loadCountries);

const initialGallery = { ...galleryState };
afterEach(() => {
  Object.assign(galleryState, initialGallery);
});

const names = [...figures, ...mapFigures].map(({ name }) => name);
const listed = examples.filter((example) => example.category === 'panels').map(({ name }) => name);
const example = (name: string) => examples.find((entry) => entry.name === name)!;
const cards = (page: string) => [...page.matchAll(/class="example-card" href="([^"]+)"/g)].map((match) => match[1]);
/** Every chart of every example figure. */
const charts = panelExamples.flatMap(({ name, spec }) => chartsIn(spec).map((chart, i) => ({ name: `${name}, chart ${i + 1}`, spec: chart })));

/** Two charts, the first with a title of its own. */
const shops: PanelsSpec = { width: 400, height: 300, panels: [
  { title: 'North <1>', axes: { x: { type: 'band', categories: ['Tea'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'Sales', data: [3] }] },
  { row: 1, axes: { x: { type: 'band', categories: ['Milk'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'Sales', data: [1234] }] },
] };

describe('figures of several charts in the playground', () => {
  it('lists every golden figure once', () => {
    expect(listed).toEqual(names);
  });

  it('lists a figure under the family of each of its charts', () => {
    expect(example('histograms-along-the-edges').families).toEqual(['histogram', 'scatter']);
    expect(example('map-beside-bars').families).toEqual(['bar', 'choropleth']);
  });

  it('says how many charts and maps a figure has, its insets among them', () => {
    expect(example('cities-on-one-scale').tag).toBe('5 charts');
    expect(example('temperature-close-up').tag).toBe('2 charts');
    expect(example('map-beside-bars').tag).toBe('chart + map');
    expect(example('chart-with-a-globe').tag).toBe('chart + map');
  });

  it('imports the country map for the maps of a figure, and has each drawn in the size of its place', () => {
    const code = example('map-beside-bars').code();

    expect(code).toContain("import { countries } from '@borrowdale/geo/countries-110m';");
    expect(code).toContain("  ['north', (box) => layoutMap({ map: countries, ...north, ...box })],\n");
    expect(code).toContain('        ["NOR", 83.2],\n');
    expect(code.length).toBeLessThan(4_000);
  });

  it('has a page of its own for each figure, named as one', () => {
    expect(findExample('/playground/panels/stock-panels/')?.name).toBe('stock-panels');
    expect(metadata('/playground/panels/stock-panels/').title).toBe('Stock panels · Multi-panel example — BorrowdaleJS');
    expect(pageHtml('/playground/panels/stock-panels/')).toContain('← BACK TO SEVERAL PANELS');
  });

  it.each(['inset', 'Insets'])('is found by its insets: %s', (search) => {
    galleryState.category = 'panels';
    galleryState.search = search;

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/panels/temperature-close-up/', '/playground/panels/chart-with-a-globe/']);
  });

  it('has a name on Canvas without a title', () => {
    expect(panels(shops, 'canvas')).toMatch(/^<canvas id="chart-\d+" width="800" height="600" role="img" aria-label="Preview of several charts">/);
  });

  it('is a group of the collection, in SVG and on Canvas', () => {
    galleryState.category = 'panels';
    galleryState.renderer = 'canvas';
    const html = pageHtml('/playground/');

    expect(html).toContain(`>Several panels <small>${names.length}</small>`);
    expect(html).toContain('id="gallery-renderer"');
    expect(html).toMatch(/<canvas id="chart-\d+" width="1280" height="1120" role="img" aria-label="Price, volume and strength \(illustrative\)">/);
  });
});

const headingsOf = (html: string) => [...html.matchAll(/<h3>(.*?)<\/h3>/g)].map((match) => match[1]);

describe('the data table of a figure', () => {
  it('has the charts of its insets, and leaves out finished drawings', () => {
    const [first, second] = shops.panels;
    const html = dataTable('Shops', { ...shops, panels: [{ ...first!, insets: [{ ...second!, title: 'Closer' } as InsetSpec, { drawing: 'map' }] }, { row: 1, drawing: 'plan' }] });

    expect(headingsOf(html)).toEqual(['North &lt;1&gt;', 'Closer']);
  });

  it('is one table for each chart, under its title or its number', () => {
    const html = dataTable('Shops', shops);

    expect(html.match(/<table>/g)).toHaveLength(2);
    expect(html).toContain('<h3>North &lt;1&gt;</h3><table><caption class="visually-hidden">Shops, North &lt;1&gt; data</caption>');
    expect(html).toContain('<h3>Chart 2</h3><table><caption class="visually-hidden">Shops, Chart 2 data</caption>');
    expect(html).toContain('<th scope="row">Sales</th><td>Milk</td><td>1,234</td>');
  });

  it.each(charts)('has rows for $name', ({ spec }) => {
    expect(dataRows(spec).length).toBeGreaterThan(0);
  });
});
