import { afterEach, describe, expect, it } from 'vitest';
import type { PanelsSpec } from '@borrowdale/charts';
import figures from '../../../packages/charts/test/golden/panels.json';
import { dataRows, dataTable } from '../src/data-table';
import { editorCode, findExample } from '../src/editor';
import { examples, galleryState } from '../src/gallery';
import { metadata } from '../src/metadata';
import { pageHtml } from '../src/pages';
import { panelExamples } from '../src/panel-examples';
import { executeExample } from '../src/playground-runtime';

const initialGallery = { ...galleryState };
afterEach(() => {
  Object.assign(galleryState, initialGallery);
});

const listed = examples.filter((example) => example.category === 'panels');
const names = figures.map(({ name }) => ({ name }));
const example = (name: string) => listed.find((entry) => entry.name === name)!;
// Clip and gradient ids carry a number that differs between two drawings on one page.
const paths = (svg: string) => [...svg.matchAll(/<path[^>]* d="([^"]+)"/g)].map((match) => match[1]);
/** Every chart of every example figure. */
const charts = panelExamples.flatMap(({ name, spec }) => spec.panels.map((panel, i) => ({ name: `${name}, chart ${i + 1}`, spec: { width: spec.width, height: spec.height, ...panel } })));

/** Two charts, the first with a title of its own. */
const shops: PanelsSpec = { width: 400, height: 300, panels: [
  { title: 'North <1>', axes: { x: { type: 'band', categories: ['Tea'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'Sales', data: [3] }] },
  { row: 1, axes: { x: { type: 'band', categories: ['Milk'] }, y: { type: 'linear' } }, series: [{ type: 'bar', name: 'Sales', data: [1234] }] },
] };

describe('figures of several charts in the playground', () => {
  it('lists every golden figure once', () => {
    expect(listed.map(({ name }) => ({ name }))).toEqual(names);
  });

  it.each(names)('runs the code of $name and draws what its card shows', ({ name }) => {
    expect(paths(executeExample(editorCode(example(name))))).toEqual(paths(example(name).render('svg')));
  });

  it('has a page of its own for each figure, named as one', () => {
    expect(findExample('/playground/panels/stock-panels/')?.name).toBe('stock-panels');
    expect(metadata('/playground/panels/stock-panels/').title).toBe('Stock panels · Multi-panel example — BorrowdaleJS');
    expect(pageHtml('/playground/panels/stock-panels/')).toContain('← BACK TO SEVERAL PANELS');
  });

  it('is a group of the collection, in SVG and on Canvas', () => {
    galleryState.category = 'panels';
    galleryState.renderer = 'canvas';
    const html = pageHtml('/playground/');

    expect(html).toContain('>Several panels <small>5</small>');
    expect(html).toContain('id="gallery-renderer"');
    expect(html).toMatch(/<canvas id="chart-\d+" width="1280" height="1120" role="img" aria-label="Price, volume and strength \(made up\)">/);
  });
});

describe('the data table of a figure', () => {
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
