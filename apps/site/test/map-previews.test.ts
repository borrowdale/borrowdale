// @vitest-environment happy-dom
import { afterEach, expect, it, vi } from 'vitest';
import { drawChart } from '@borrowdale/charts';
import { layoutMap } from '@borrowdale/geo';
import { hydrateDrawings, map, panels, reseed, seed } from '../src/drawing';
import { loadCountries, mapExamples, mapSpec } from '../src/map-examples';
import { drawingsOf, panelExamples } from '../src/panel-examples';

vi.mock('@borrowdale/charts', async (original) => ({ ...await original<typeof import('@borrowdale/charts')>(), drawChart: vi.fn() }));
vi.mock('@borrowdale/geo', async (original) => {
  const geo = await original<typeof import('@borrowdale/geo')>();
  return { ...geo, layoutMap: vi.fn(geo.layoutMap) };
});
const island = () => mapSpec(mapExamples.find(({ name }) => name === 'island-coast')!);
afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.innerHTML = '';
});

it('draws a map on its canvas', async () => {
  const spec = island();
  document.body.innerHTML = map(spec, 'canvas');
  vi.spyOn(document.querySelector('canvas')!, 'getContext').mockReturnValue({ scale: vi.fn() } as unknown as CanvasRenderingContext2D);
  hydrateDrawings();

  await vi.waitFor(() => expect(drawChart).toHaveBeenCalledOnce());
  expect(vi.mocked(drawChart).mock.calls[0]![1]).toEqual(layoutMap({ ...spec, seed }));
});

it('names a map without a title', () => {
  expect(map(island(), 'canvas')).toContain('aria-label="Map preview"');
});

// The collection shows all of its maps again for every letter typed into its search.
it('lays a map out once, until it is sketched again', () => {
  reseed();
  map(island());
  map(island());
  expect(layoutMap).toHaveBeenCalledTimes(1);

  reseed();
  map(island());
  expect(layoutMap).toHaveBeenCalledTimes(2);
});

it('lays a figure with a map out once, until it is sketched again', async () => {
  await loadCountries();
  const figure = panelExamples.find(({ name }) => name === 'map-beside-bars')!;
  reseed();
  panels(figure.spec, 'svg', drawingsOf(figure));
  panels(figure.spec, 'svg', drawingsOf(figure));
  expect(layoutMap).toHaveBeenCalledTimes(1);

  reseed();
  panels(figure.spec, 'svg', drawingsOf(figure));
  expect(layoutMap).toHaveBeenCalledTimes(2);
});
