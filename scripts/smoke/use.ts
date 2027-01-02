// What somebody who has installed the packages might write. The same lines run in Node.js, are checked by
// TypeScript and are bundled by Vite, so each finds the packages in its own way.
import { appendChart, drawChart, layoutChart, toSvgChart, type ChartSpec } from '@borrowdale/charts';
import { pattern } from '@borrowdale/fills';
import { layoutMap, toSvgChart as toSvgMap, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
// Made for each project: an import of every path that the packages export.
import { paths } from './paths.ts';

const bars: ChartSpec = {
  width: 320,
  height: 200,
  title: 'Pencils sold',
  axes: { x: { type: 'band', categories: ['January', 'February'] }, y: { type: 'linear' } },
  series: [{ type: 'bar', name: 'Pencils', data: [12, 15] }],
};
const world: MapSpec = { map: countries, width: 320, height: 200, title: 'The world', borders: 'coast' };

/** Draws with each package and each renderer, and counts what has to be there: no count may be 0. */
export function use(document: Document, context: CanvasRenderingContext2D): Record<string, number> {
  const chart = layoutChart(bars);
  const map = layoutMap(world);
  appendChart(document.body, chart);
  drawChart(context, chart);
  const exported = Object.entries(paths).map(([path, names]) => [`names exported by ${path}`, Object.keys(names).length]);
  return {
    ...Object.fromEntries(exported),
    'paths drawn by appendChart': document.querySelectorAll('svg path').length,
    'fonts in the SVG of toSvgChart': toSvgChart(chart, { fontFiles: excalifontFiles }).split('font/woff2').length - 1,
    'paths in a pattern': pattern({ kind: 'lines' }).def.split('<path').length - 1,
    'paths in the SVG of a map': toSvgMap(map, { fontFiles: excalifontFiles }).split('<path').length - 1,
  };
}
