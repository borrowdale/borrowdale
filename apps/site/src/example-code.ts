// The code the playground shows for an example: it draws what the example's card shows, and hands it to `render`.
import type { ChartSpec, PanelsSpec } from '@borrowdale/charts';
import { exampleSeed, seed } from './drawing';
import { rows } from './map-examples';
import type { PanelExample } from './panel-examples';

const json = (x: unknown) => JSON.stringify(x, null, 2);

/** A chart, or a figure of several, laid out by the function for it. */
export function specCode(spec: ChartSpec | PanelsSpec, images?: Record<string, string>) {
  const layout = 'panels' in spec ? 'layoutPanels' : 'layoutChart';
  const assets = images ? `const images = new Map(Object.entries(${json(images)}).map(([name, dataUrl]) => [name, { dataUrl }]));\n\n` : '';
  return `import { ${layout}, toSvgChart } from '@borrowdale/charts';\nimport { excalifontFiles } from '@borrowdale/text/excalifont-files';\n\n${assets}const spec = ${json({ ...spec, seed })};\n\nconst svg = toSvgChart(${layout}(spec), { ${images ? 'images, ' : ''}fontFiles: excalifontFiles });\nrender(svg);`;
}
/** A figure of several charts, with the maps that its spec names: the country map is imported, as it holds thousands of positions. */
export function figureCode({ spec, drawings }: PanelExample) {
  if (!drawings) return specCode(spec);
  const maps = Object.entries(drawings).map(([name, map]) => `const ${name} = ${rows(json(map))};\n\n`).join('');
  const functions = Object.keys(drawings).map((name) => `  ['${name}', (box) => layoutMap({ map: countries, ...${name}, ...box })],\n`).join('');
  return `import { layoutPanels, toSvgChart } from '@borrowdale/charts';\nimport { layoutMap } from '@borrowdale/geo';\nimport { countries } from '@borrowdale/geo/countries-110m';\nimport { excalifontFiles } from '@borrowdale/text/excalifont-files';\n\n${maps}const spec = ${json({ ...spec, seed })};\n\n// Each map is laid out in the size of its place in the figure.\nconst drawings = new Map([\n${functions}]);\n\nconst svg = toSvgChart(layoutPanels(spec, { drawings }), { fontFiles: excalifontFiles });\nrender(svg);`;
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
