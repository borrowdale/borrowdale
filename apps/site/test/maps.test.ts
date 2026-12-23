import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import corpus from '../../../packages/geo/test/golden/corpus.json';
import { docs } from '../src/documents';
import { editorCode, findExample } from '../src/editor';
import { examples, galleryState } from '../src/gallery';
import { loadCountries, mapExamples } from '../src/map-examples';
import { metadata } from '../src/metadata';
import { pageHtml } from '../src/pages';
import { executeExample } from '../src/playground-runtime';

beforeAll(loadCountries);

const initialGallery = { ...galleryState };
afterEach(() => {
  Object.assign(galleryState, initialGallery);
});

const maps = examples.filter((example) => example.category === 'maps');
const names = corpus.map(({ name }) => ({ name }));
const listed = maps.map(({ name }) => ({ name }));
const example = (name: string) => maps.find((entry) => entry.name === name)!;
// Clip and gradient ids carry a number that differs between two drawings on one page.
const paths = (svg: string) => [...svg.matchAll(/<path[^>]* d="([^"]+)"/g)].map((match) => match[1]);
const cards = (page: string) => [...page.matchAll(/class="example-card" href="([^"]+)"/g)].map((match) => match[1]);
const ofCountries = mapExamples.filter(({ map }) => map === 'countries');
const countryBorders = [...new Set(ofCountries.map(({ spec }) => spec.borders))];
const reference = docs.find(({ url }) => url === '/docs/geo/');

describe('maps in the playground', () => {
  it('lists every golden map once', () => {
    expect(listed).toEqual(names);
  });

  it.each(names)('runs the code of $name and draws what its card shows', ({ name }) => {
    expect(paths(executeExample(editorCode(example(name))))).toEqual(paths(example(name).render('svg')));
  });

  it('imports the country map rather than writing out its positions', () => {
    const code = editorCode(example('globe'));

    expect(code).toContain("import { countries } from '@borrowdale/geo/countries-110m';");
    expect(code.length).toBeLessThan(1_000);
  });

  it('writes an invented map out, a region a line', () => {
    const code = editorCode(example('island-districts'));

    expect(code).toContain("const map = {\n  type: 'FeatureCollection',\n  features: [\n    {\"type\":\"Feature\",\"id\":\"north\"");
    expect(code.split('\n').length).toBeLessThan(60);
  });

  it('writes the values of a map out, a region a line', () => {
    const code = editorCode(example('life-expectancy'));

    expect(code).toContain('        ["HUN", 76.7],\n');
    expect(code.split('\n').length).toBeLessThan(230);
  });

  it('draws countries by their coastlines alone', () => {
    expect(countryBorders).toEqual(['coast']);
  });

  // It is as large as the dashboards, and most pages draw none of it.
  it('says so in place of a map of countries when their map is not loaded', async () => {
    vi.resetModules();
    const { mapSpec } = await import('../src/map-examples');

    expect(() => mapSpec(ofCountries[0]!)).toThrow('The country map did not load. Reload the page to try again.');
  });

  it('finds maps by the type of their series, as it finds charts', () => {
    galleryState.category = 'maps';
    galleryState.search = 'choropleth';

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/maps/life-expectancy/', '/playground/maps/island-by-value/']);
  });

  it('credits the values of a map under the datasets of the examples', () => {
    const page = pageHtml('/license/');
    const credit = page.indexOf('SP.DYN.LE00.IN');

    expect(credit).toBeGreaterThan(page.indexOf('id="example-datasets"'));
    expect(credit).toBeLessThan(page.indexOf('id="data-stories"'));
  });

  it('has a page of its own for each map, named as one', () => {
    expect(findExample('/playground/maps/globe/')?.name).toBe('globe');
    expect(metadata('/playground/maps/globe/').title).toBe('Globe · Map example — BorrowdaleJS');
  });

  it('offers SVG and Canvas for maps, as for charts', () => {
    galleryState.category = 'maps';
    galleryState.renderer = 'canvas';

    expect(pageHtml('/playground/')).toContain('id="gallery-renderer"');
    expect(pageHtml('/playground/')).toMatch(/<canvas id="chart-\d+" width="1600" height="880" role="img" aria-label="The world, every area in proportion">/);
  });

  it('has a reference page and its notices on the site', () => {
    expect(reference?.title).toBe('Maps');
    expect(pageHtml('/docs/geo/')).toContain('href="/playground/?category=maps"');
    expect(pageHtml('/license/')).toContain('This license applies to GeographicLib');
  });

  it('counts the packages it links', () => {
    expect(pageHtml('/')).toContain('FIVE SMALL PACKAGES.');
    expect(pageHtml('/')).toContain('href="/playground/?category=maps"><small>05</small> @borrowdale/<b>geo</b>');
  });
});
