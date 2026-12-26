// Render the figures of several charts as standalone SVG documents with their font embedded.
// Usage: npm run build && node apps/examples/panels.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { layoutPanels, toSvgChart } from '@borrowdale/charts';
import { layoutMap } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import cases from '../../packages/charts/test/golden/panels.json' with { type: 'json' };
import mapCases from '../../packages/geo/test/golden/panels.json' with { type: 'json' };

const directory = new URL('./out/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const { name, spec, drawings = {} } of [...cases, ...mapCases]) {
  // Each map is laid out in the size of its place in the figure.
  const maps = Object.entries(drawings).map(([key, map]) => [key, (box) => layoutMap({ map: countries, ...map, ...box })]);
  const svg = toSvgChart(layoutPanels(spec, { drawings: new Map(maps) }), { fontFiles: excalifontFiles, idPrefix: name });
  writeFileSync(new URL(`${name}.svg`, directory), svg);
  console.log(name);
}
