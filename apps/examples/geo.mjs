// Render maps of the bundled countries as standalone SVG documents with their font embedded.
// Usage: npm run build && node apps/examples/geo.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { layoutMap, toSvgChart } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';

const maps = {
  'world-coastlines': { width: 800, height: 440, title: 'The world, every area in proportion', borders: 'coast' },
  globe: { width: 440, height: 480, title: 'A globe, turned to Europe', borders: 'coast', projection: { type: 'orthographic', rotate: [-19, -47] } },
};

const directory = new URL('./out/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const [name, spec] of Object.entries(maps)) {
  const svg = toSvgChart(layoutMap({ ...spec, map: countries }), { fontFiles: excalifontFiles });
  writeFileSync(new URL(`${name}.svg`, directory), svg);
  console.log(name);
}
