// Render maps of the bundled countries as standalone SVG documents with their font embedded.
// Usage: npm run build && node apps/examples/geo.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { layoutMap, toSvgChart } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const maps = {
  'world-coastlines': { width: 800, height: 440, title: 'The world, every area in proportion', borders: 'coast' },
  // Life expectancy at birth in years, 2024: World Bank, World Development Indicators (CC BY 4.0).
  'northern-europe': {
    width: 480, height: 520, title: 'Life expectancy, 2024', borders: 'coast', labels: 'name',
    projection: { type: 'conicEqualArea', rotate: [-17, 0], parallels: [56, 68] }, fit: { west: 4, south: 54, east: 32, north: 71.5 },
    colorAxis: { type: 'linear', title: 'Years' },
    series: [{ type: 'choropleth', name: 'Life expectancy', data: [['NOR', 83.2], ['SWE', 84.1], ['FIN', 82.3], ['DNK', 82.3], ['EST', 79.3], ['LVA', 76.4], ['LTU', 77.2]] }],
  },
  globe: { width: 440, height: 480, title: 'A globe, turned to Europe', borders: 'coast', projection: { type: 'orthographic', rotate: [-19, -47] } },
};

const directory = new URL('./out/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const [name, spec] of Object.entries(maps)) {
  const svg = toSvgChart(layoutMap({ ...spec, map: countries }), { fontFiles: excalifontFiles });
  writeFileSync(new URL(`${name}.svg`, directory), svg);
  console.log(name);
}
