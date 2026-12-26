import { sketch, toSvgSketch, type Shape, type SketchOptions } from '@borrowdale/core';
import { layoutChart, layoutPanels, toSvgChart, drawChart, type ChartLayout, type ChartSpec, type ChartImage, type LayoutPanelsOptions, type PanelsSpec } from '@borrowdale/charts';
import { pattern, type PatternOptions } from '@borrowdale/fills';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { layoutText, textBounds, toSvgText, type LayoutTextOptions } from '@borrowdale/text';

export const colors = ['#de9b24', '#397e92', '#3b7662', '#bd6556', '#7b79a3', '#8c8a50'] as const;
// Every drawing's outline colour; fitted curves use it too, so they stand apart from the palette.
export const ink = '#263b33';
export const escape = (value: unknown) =>
  String(value).replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  );
export let seed = 7;
export function reseed() {
  seed += 1;
}
export const exampleSeed = (original?: string | number) => original === undefined ? seed : `${seed}:${original}`;
export function shapeSvg(shape: Shape, options: SketchOptions = {}, width = 300, height = 180, fit = false) {
  return `<svg ${fit ? 'data-fit' : ''} viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(shape.kind)} drawing">${toSvgSketch(sketch(shape, { stroke: ink, ...options, seed: exampleSeed(options.seed) }))}</svg>`;
}
// Draws with exactly the seed given, whatever the page's re-sketch seed: for a drawing that must
// always match a file, such as the header mark and `public/favicon.svg`.
export function fixedShapeSvg(shape: Shape, options: SketchOptions & { seed: number }, width: number, height: number) {
  return `<svg viewBox="0 0 ${width} ${height}" role="img" aria-label="${escape(shape.kind)} drawing">${toSvgSketch(sketch(shape, { stroke: ink, ...options }))}</svg>`;
}
// Hides an ornamental drawing from assistive technology, so it adds nothing to the name of the link or
// button around it.
export function decorative(svg: string) {
  return svg.replace(/ role="img" aria-label="[^"]*"/, ' aria-hidden="true" focusable="false"');
}
export function scribble(width = 260, height = 64, fill = '#f0c557') {
  return decorative(
    shapeSvg(
      { kind: 'rectangle', x: 3, y: 3, width: width - 6, height: height - 6 },
      { fill, fillStyle: 'solid', roughness: 0.8 },
      width,
      height,
    ),
  );
}
export function textSvg(text: string, options: LayoutTextOptions) {
  const layout = layoutText(text, options),
    box = textBounds(layout);
  return {
    svg: `<svg viewBox="${box.x - 12} ${box.y - 12} ${Math.max(box.width + 24, 40)} ${Math.max(box.height + 24, 40)}" role="img" aria-label="${escape(layout.text)}">${toSvgText(layout, { fill: ink })}</svg>`,
    missing: layout.missing,
  };
}
export function patternSvg(options: PatternOptions) {
  const p = pattern({ ...options, seed: exampleSeed(options.seed) });
  return `<svg viewBox="0 0 300 160" role="img" aria-label="${escape(options.kind)} pattern"><defs>${p.def}</defs><rect width="300" height="160" fill="${p.fill}"/></svg>`;
}
const pending = new Map<string, { layout: () => ChartLayout; images: Map<string, ChartImage> }>();
let chartId = 0;
export function chart(spec: ChartSpec, renderer: 'svg' | 'canvas' = 'svg', assets: Record<string, string> = {}) {
  const images = new Map(Object.entries(assets).map(([name, dataUrl]) => [name, { dataUrl }]));
  const seeded = { ...spec, seed };
  return drawn(seeded, 'Chart preview', () => layoutChart(seeded), renderer, images);
}
// Every letter typed into the collection's search shows its maps again, and laying them all out takes a quarter of a
// second: each map, and each figure that may hold some, is kept until the seed changes.
const laidOut = new WeakMap<object, { at: number; layout: ChartLayout }>();
function kept(spec: object, lay: (seed: number) => ChartLayout): () => ChartLayout {
  // Read as the markup is made: a canvas is drawn after that.
  const at = seed;
  return () => {
    const known = laidOut.get(spec);
    if (known?.at === at) return known.layout;
    const layout = lay(at);
    laidOut.set(spec, { at, layout });
    return layout;
  };
}
export function map(spec: MapSpec, renderer: 'svg' | 'canvas' = 'svg') {
  return drawn(spec, 'Map preview', kept(spec, (at) => layoutMap({ ...spec, seed: at })), renderer);
}
export function panels(spec: PanelsSpec, renderer: 'svg' | 'canvas' = 'svg', drawings?: LayoutPanelsOptions['drawings']) {
  return drawn(spec, 'Preview of several charts', kept(spec, (at) => layoutPanels({ ...spec, seed: at }, { drawings })), renderer);
}
// A chart's or a map's markup. A canvas is only a place for one: hydrateDrawings draws it once it is on the page.
function drawn(
  spec: Pick<ChartSpec, 'width' | 'height' | 'title'>, untitled: string, layout: () => ChartLayout, renderer: 'svg' | 'canvas', images = new Map<string, ChartImage>(),
) {
  if (renderer === 'canvas') {
    const id = `chart-${++chartId}`;
    pending.set(id, { layout, images });
    return `<canvas id="${id}" width="${spec.width * 2}" height="${spec.height * 2}" role="img" aria-label="${escape(spec.title ?? untitled)}"></canvas>`;
  }
  return toSvgChart(layout(), { images, idPrefix: `site-chart-${++chartId}` });
}
export function hydrateDrawings() {
  for (const [id, { layout, images }] of pending) {
    const canvas = document.getElementById(id) as HTMLCanvasElement | null;
    if (!canvas) continue;
    const draw = async () => {
      for (const asset of images.values()) {
        const source = new Image();
        source.src = asset.dataUrl;
        await source.decode();
        asset.source = source;
      }
      if (!canvas.isConnected) return;
      const context = canvas.getContext('2d');
      if (!context) throw new Error('Canvas rendering is unavailable.');
      context.scale(2, 2);
      drawChart(context, layout(), { images });
    };
    void draw().catch(() => {
      if (!canvas.isConnected) return;
      const message = document.createElement('p');
      message.className = 'render-error';
      message.textContent = 'Could not render this Canvas preview. Try SVG or reload to retry.';
      canvas.replaceWith(message);
    });
  }
  pending.clear();
  document.querySelectorAll<SVGSVGElement>('svg[data-fit]').forEach((svg) => {
    const b = svg.getBBox();
    svg.setAttribute(
      'viewBox',
      `${b.x - 4} ${b.y - 4} ${Math.max(b.width + 8, 12)} ${Math.max(b.height + 8, 12)}`,
    );
  });
}
export function download(name: string, contents: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([contents], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function chartSpec(
  title: string,
  categories: string[],
  series: ChartSpec['series'],
  extra: Partial<ChartSpec> = {},
): ChartSpec {
  return {
    width: 660,
    height: 310,
    title,
    // Name the series whenever there is more than one, so they are never told apart by colour alone.
    legend: series.length > 1 ? 'top' : 'none',
    fontSize: 12,
    axes: { x: { type: 'band', categories }, y: { type: 'linear', grid: true } },
    style: { roughness: 0.8, fillStyle: 'solid' },
    series,
    ...extra,
  } as ChartSpec;
}
