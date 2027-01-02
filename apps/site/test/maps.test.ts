import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import corpus from '../../../packages/geo/test/golden/corpus.json';
import { docs } from '../src/documents';
import { findExample } from '../src/editor';
import { mapCode } from '../src/example-code';
import { categories, examples, galleryState } from '../src/gallery';
import { loadCountries, mapExamples } from '../src/map-examples';
import { metadata } from '../src/metadata';
import { pageHtml } from '../src/pages';

beforeAll(loadCountries);

const initialGallery = { ...galleryState };
afterEach(() => {
  Object.assign(galleryState, initialGallery);
});

const inGroup = (entries: typeof examples, category: string) => entries.filter((entry) => entry.category === category);
const drawn = (entries: typeof examples) => entries.map((entry) => entry.render('svg'));
const maps = inGroup(examples, 'maps');
const withoutMaps = categories.filter((category) => category !== 'maps' && category !== 'panels');
const names = corpus.map(({ name }) => name);
const listed = maps.map(({ name }) => name);
const named = <Entry extends { name: string }>(entries: readonly Entry[], name: string): Entry => entries.find((entry) => entry.name === name)!;
const example = (name: string) => named(maps, name);
const cards = (page: string) => [...page.matchAll(/class="example-card" href="([^"]+)"/g)].map((match) => match[1]);
const ofCountries = mapExamples.filter(({ map }) => map === 'countries');
const countryBorders = [...new Set(ofCountries.map(({ spec }) => spec.borders))];
const reference = docs.find(({ url }) => url === '/docs/geo/');

describe('maps in the playground', () => {
  it('lists every golden map once', () => {
    expect(listed).toEqual(names);
  });

  it('imports the country map rather than writing out its positions', () => {
    const code = example('globe').code();

    expect(code).toContain("import { countries } from '@borrowdale/geo/countries-110m';");
    expect(code.length).toBeLessThan(1_000);
  });

  it('writes an invented map out, a region a line', () => {
    const code = example('island-districts').code();

    expect(code).toContain("const map = {\n  type: 'FeatureCollection',\n  features: [\n    {\"type\":\"Feature\",\"id\":\"north\"");
    expect(code.split('\n').length).toBeLessThan(60);
  });

  it('writes an invented plan out, a region a line', () => {
    const code = example('museum').code();

    expect(code).toContain("const map = {\n  type: 'Plan',\n  regions: [\n    {\"id\":\"hall\",\"name\":\"Hall\",\"path\":\"M0 0H160V110");
    expect(code.split('\n').length).toBeLessThan(60);
  });

  it('writes the values of a map out, a region a line', () => {
    const code = example('life-expectancy').code();

    expect(code).toContain('        ["HUN", 76.7],\n');
    expect(code.split('\n').length).toBeLessThan(230);
  });

  it('writes two values of a region on its line too', () => {
    const code = example('life-expectancy-and-gdp').code();

    expect(code).toContain('        ["HUN", 76.7, 23305],\n');
    expect(code).toContain('        ["GRL", 70.3, null],\n');
    expect(code.split('\n').length).toBeLessThan(250);
  });

  it('writes a place of a map on a line', () => {
    expect(example('cities-of-europe').code()).toContain('        { "longitude": 13.41, "latitude": 52.52, "name": "Berlin", "size": 3426354 },\n');
    expect(example('people-by-country').code()).toContain('        { "id": "HUN", "size": 9514251 },\n');
    expect(example('museum-visitors').code()).toContain('        { "x": 110, "y": 40, "name": "Ticket desk", "size": 58 }\n');
    expect(example('earthquakes').code().split('\n').length).toBeLessThan(270);
    expect(example('ages-in-europe').code()).toContain('        { "id": "HUN", "values": [14.4, 64.4, 21.2] },\n');
    expect(example('museum-ways').code()).toContain('          "from": { "id": "hall" },\n          "to": { "id": "east" },\n          "size": 140\n');
  });

  it('writes texts as they are, spaces and brackets included', () => {
    const spec = { width: 300, height: 200, title: 'Rain [ 1,  2 ] mm', series: [{ type: 'choropleth' as const, name: 'Rain', data: [['a  b', 1], ['c ]d', 2]] as [string, number][] }] };

    expect(mapCode({ name: 'odd-texts', map: 'island', spec })).toContain('        ["a  b", 1],\n        ["c ]d", 2]\n');
    expect(mapCode({ name: 'odd-texts', map: 'island', spec })).toContain('"title": "Rain [ 1,  2 ] mm"');
    const places = { width: 300, height: 200, series: [{ type: 'points' as const, name: 'Places', data: [{ longitude: 1, latitude: 2, name: 'Quay [ old ]' }] }] };

    expect(mapCode({ name: 'odd-names', map: 'island', spec: places })).toContain('        { "longitude": 1, "latitude": 2, "name": "Quay [ old ]" }\n');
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

  // Before the figure is laid out: on a canvas that is too late to say more than that it failed.
  it('says so in place of a figure with such a map too, and leaves the other figures alone', async () => {
    vi.resetModules();
    const { drawingsOf, panelExamples } = await import('../src/panel-examples');

    expect(() => drawingsOf(named(panelExamples, 'map-beside-bars'))).toThrow('The country map did not load. Reload the page to try again.');
    expect(() => drawingsOf(named(panelExamples, 'stock-panels'))).not.toThrow();
  });

  it.each(categories)('has all that the %s are drawn from once their page has loaded it', { timeout: 30_000 }, async (category) => {
    vi.resetModules();
    const [gallery, { loadData }] = [await import('../src/gallery'), await import('../src/pages')];
    await loadData('gallery', category);

    expect(() => drawn(inGroup(gallery.examples, category))).not.toThrow();
  });

  it.each([['home', 'maps'], ...withoutMaps.map((category) => ['gallery', category] as const)] as const)('leaves the country map out of the page %s with the %s', async (page, category) => {
    vi.resetModules();
    const [{ countryMap }, { loadData }] = [await import('../src/map-examples'), await import('../src/pages')];
    await loadData(page, category);

    expect(countryMap).toThrow('The country map did not load.');
  });

  it.each(['panels', 'maps'] as const)('has an example among the %s that cannot be drawn without it', async (category) => {
    vi.resetModules();
    const gallery = await import('../src/gallery');

    expect(() => drawn(inGroup(gallery.examples, category))).toThrow('The country map did not load.');
  });

  it('finds maps by the type of their series, as it finds charts', () => {
    galleryState.category = 'maps';
    galleryState.search = 'choropleth';

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/maps/life-expectancy/', '/playground/maps/island-by-value/', '/playground/maps/theatre/', '/playground/maps/island-towns/']);
  });

  it('finds plans', () => {
    galleryState.category = 'maps';
    galleryState.search = 'plan';

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/maps/theatre/', '/playground/maps/museum/', '/playground/maps/museum-visitors/', '/playground/maps/museum-ways/']);
  });

  it('finds maps of two values', () => {
    galleryState.category = 'maps';
    galleryState.search = 'bivariate';

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/maps/life-expectancy-and-gdp/', '/playground/maps/island-two-values/']);
  });

  it.each([
    ['points', ['earthquakes', 'island-towns', 'shortest-ways', 'shortest-ways-on-a-globe', 'flight-delays', 'island-buses']],
    ['bubble', ['people-by-country', 'island-towns', 'museum-visitors']],
    ['spike', ['cities-of-europe']],
    ['pie', ['ages-in-europe', 'island-livestock']],
    ['hexbin', ['earthquakes-in-hexagons', 'island-rain-gauges']],
    ['density', ['earthquake-density']],
    ['route', ['shortest-ways', 'shortest-ways-on-a-globe', 'flight-delays']],
    ['flow', ['island-buses', 'museum-ways']],
  ])('finds maps with a %s series', (type, found) => {
    galleryState.category = 'maps';
    galleryState.search = type;

    expect(cards(pageHtml('/playground/'))).toEqual(found.map((name) => `/playground/maps/${name}/`));
  });

  it('finds maps by size', () => {
    galleryState.category = 'maps';
    galleryState.search = 'cartogram';

    expect(cards(pageHtml('/playground/'))).toEqual(['/playground/maps/europe-by-people/', '/playground/maps/island-by-size/']);
  });

  it.each(['SP.DYN.LE00.IN', 'NY.GDP.PCAP.CD', 'SP.POP.TOTL', 'SP.POP.0014.TO.ZS', 'SP.POP.65UP.TO.ZS', 'GeoNames', 'the 737 earthquakes'])('credits the data of a map under the datasets of the examples: %s', (source) => {
    const page = pageHtml('/license/');
    const credit = page.indexOf(source);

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
