// The code the playground shows for an example: it draws what the example's card shows, and hands it to `render`.
import type { ChartSpec } from '@borrowdale/charts';
import type { GeoJson, Plan, Topology } from '@borrowdale/geo';
import { exampleSeed, seed } from './drawing';
import { INVENTED, type MapExample } from './map-examples';
import type { PanelExample } from './panel-examples';

const json = (x: unknown) => JSON.stringify(x, null, 2);

const COUNTRIES = "import { countries } from '@borrowdale/geo/countries-110m';";

/** A program that lays a drawing out by the call `layout` and renders it, after its imports and what it sets up: a blank line between each two parts. */
function program(imports: readonly string[], setup: readonly string[], layout: string, options = ''): string {
  const head = [...imports, "import { excalifontFiles } from '@borrowdale/text/excalifont-files';"].join('\n');
  return [head, ...setup, `const svg = toSvgChart(${layout}, { ${options}fontFiles: excalifontFiles });\nrender(svg);`].join('\n\n');
}

// A region a line: indented like a spec, its coordinates would fill hundreds of lines.
function written(map: GeoJson | Topology | Plan): string {
  const [list, regions] = map.type === 'FeatureCollection' ? ['features', map.features] : map.type === 'Plan' ? ['regions', map.regions] : [];
  return regions === undefined
    ? JSON.stringify(map)
    : `{\n  type: '${map.type}',\n  ${list}: [\n${regions.map((region) => `    ${JSON.stringify(region)},\n`).join('')}  ],\n}`;
}
// A row of data: a place and what is known of it, or a region's id and its values.
const ROW = /\{\n\s+"(?:longitude|x|id)": [^{}]*\}|\[\n\s+(?:"[^"]*"|-?[\d.]+)(?:,\s+(?:-?[\d.]+|null)){1,2}\s+\]/g;
// Each row on one line: indented like the rest, each of its values would take a line. A row of a route or a flow takes a
// line for each of its places, as two named ones would not fit side by side.
const rows = (json: string): string => json.replace(ROW, (row) => row.replace(/\[\n\s*/g, '[').replace(/\n\s*\]/g, ']').replace(/\n\s*/g, ' '));

export function specCode(spec: ChartSpec, images?: Record<string, string>) {
  const assets = images ? [`const images = new Map(Object.entries(${json(images)}).map(([name, dataUrl]) => [name, { dataUrl }]));`] : [];
  return program(["import { layoutChart, toSvgChart } from '@borrowdale/charts';"], [...assets, `const spec = ${json({ ...spec, seed })};`], 'layoutChart(spec)', images ? 'images, ' : '');
}
/** A figure of several charts, with the maps that its spec names: the country map is imported, as it holds thousands of positions. */
export function figureCode({ spec, drawings }: PanelExample) {
  const charts = "import { layoutPanels, toSvgChart } from '@borrowdale/charts';";
  const figure = `const spec = ${json({ ...spec, seed })};`;
  if (!drawings) return program([charts], [figure], 'layoutPanels(spec)');
  const maps = Object.entries(drawings).map(([name, map]) => `const ${name} = ${rows(json(map))};`);
  const functions = Object.keys(drawings).map((name) => `  ['${name}', (box) => layoutMap({ map: countries, ...${name}, ...box })],\n`).join('');
  return program(
    [charts, "import { layoutMap } from '@borrowdale/geo';", COUNTRIES],
    [...maps, figure, `// Each map is laid out in the size of its place in the figure.\nconst drawings = new Map([\n${functions}]);`],
    'layoutPanels(spec, { drawings })',
  );
}
/** A map: the country map is imported, as it holds thousands of positions, and an invented one is written out. */
export function mapCode({ map, spec }: MapExample) {
  const imported = map === 'countries';
  return program(
    ["import { layoutMap, toSvgChart } from '@borrowdale/geo';", ...(imported ? [COUNTRIES] : [])],
    [...(imported ? [] : [`const map = ${written(INVENTED[map]!)};`]), `const spec = ${rows(json({ ...spec, seed }))};`],
    `layoutMap({ ...spec, map: ${imported ? 'countries' : 'map'} })`,
  );
}
export function shapeCode(shape: object, options: { seed?: string | number }) {
  return `import { sketch, toSvgSketch } from '@borrowdale/core';\n\nconst shape = ${json(shape)};\nconst options = ${json({ ...options, seed: exampleSeed(options.seed) })};\n\nconst drawing = sketch(shape, options);\nrender(\`<svg data-fit viewBox="0 0 300 240">\${toSvgSketch(drawing)}</svg>\`);\n// data-fit fits the preview to the drawn strokes.`;
}
export function textCode(text: string, options: object) {
  return `import { layoutText, textBounds, toSvgText } from '@borrowdale/text';\n\nconst label = layoutText(${json(text)}, ${json(options)});\nconst b = textBounds(label);\n\nrender(\`<svg viewBox="\${b.x-12} \${b.y-12} \${Math.max(b.width+24,40)} \${Math.max(b.height+24,40)}">\${toSvgText(label)}</svg>\`);\n// Excalifont is loaded in the preview. Check label.missing for fallback glyphs.`;
}
export function patternCode(options: { seed?: string | number }) {
  return `import { pattern } from '@borrowdale/fills';\n\nconst options = ${json({ ...options, seed: exampleSeed(options.seed) })};\nconst tile = pattern(options);\n\nrender(\`<svg viewBox="0 0 300 200"><defs>\${tile.def}</defs>\n  <rect width="300" height="200" fill="\${tile.fill}"/>\n</svg>\`);`;
}
export function recipeCode(template: string) {
  return `// UI recipe: native HTML + BorrowdaleJS drawing primitives.\n// Preview includes the site stylesheet and Excalifont.\nimport { sketch, toSvgSketch } from '@borrowdale/core';\n\nfunction frame(width, height, fill) {\n  const drawing = sketch(\n    { kind: 'rectangle', x: 3, y: 3, width: width-6, height: height-6 },\n    { seed: ${seed}, fill, fillStyle: 'solid', roughness: 0.8 }\n  );\n  return \`<svg viewBox="0 0 \${width} \${height}" aria-hidden="true">\${toSvgSketch(drawing)}</svg>\`;\n}\n\nrender(\`${template}\`);`;
}
