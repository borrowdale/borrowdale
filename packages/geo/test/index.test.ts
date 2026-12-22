import { expect, it } from 'vitest';
import * as geo from '@borrowdale/geo';

it('exports what draws a map, the renderers and their error', () => {
  expect(Object.keys(geo).sort()).toEqual(['InvalidChartError', 'appendChart', 'drawChart', 'layoutMap', 'toSvgChart']);
});
