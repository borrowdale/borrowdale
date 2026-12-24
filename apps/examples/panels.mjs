// Render the figures of several charts as standalone SVG documents with their font embedded.
// Usage: npm run build && node apps/examples/panels.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { layoutPanels, toSvgChart } from '@borrowdale/charts';
import { excalifontFiles } from '@borrowdale/text/excalifont-files';
import cases from '../../packages/charts/test/golden/panels.json' with { type: 'json' };

const directory = new URL('./out/', import.meta.url);
mkdirSync(directory, { recursive: true });
for (const { name, spec } of cases) {
  const svg = toSvgChart(layoutPanels(spec), { fontFiles: excalifontFiles, idPrefix: name });
  writeFileSync(new URL(`${name}.svg`, directory), svg);
  console.log(name);
}
