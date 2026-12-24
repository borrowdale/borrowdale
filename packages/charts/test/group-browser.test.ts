import { describe, expect, it } from 'vitest';
import type * as Charts from '@borrowdale/charts';
import { ENGINES, evaluateIn } from '../../core/test/support/browsers.js';
import type { ChartNode } from '../src/types.js';

const box = (x: number, y: number, fill: string): ChartNode =>
  ({ kind: 'sketch', sketch: { paths: [{ d: `M${x} ${y} h12 v12 h-12 Z`, stroke: 'none', strokeWidth: 0, fill }] } });
/** A solid box, one cut to its left half, and a line that turns from red to blue: all placed by their own coordinates. */
const nodes: ChartNode[] = [
  box(2, 2, '#008000'),
  { kind: 'clip', box: { x: 20, y: 2, width: 6, height: 12 }, nodes: [box(20, 2, '#000000')] },
  { kind: 'gradient', from: [2, 20], to: [32, 20], stops: [{ offset: 0, color: '#ff0000' }, { offset: 1, color: '#0000ff' }],
    sketch: { paths: [{ d: 'M2 20 L32 20', fill: 'none', stroke: '#000000', strokeWidth: 4 }] } },
];

/** The pixels of `nodes` in a group moved by (17, 9), and of the same nodes drawn on a canvas moved as far, natively and as SVG. */
async function pixels(nodes: ChartNode[]) {
  const api = (globalThis as unknown as { charts: typeof Charts }).charts;
  const layoutOf = (nodes: ChartNode[]) => ({ width: 64, height: 48, family: 'test', labels: [], missing: [], nodes });
  const plain = layoutOf(nodes);
  const grouped = layoutOf([{ kind: 'group', x: 17, y: 9, nodes }]);
  const drawn = async (draw: (context: CanvasRenderingContext2D) => void | Promise<void>) => {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 48;
    const context = canvas.getContext('2d')!;
    await draw(context);
    return [...context.getImageData(0, 0, 64, 48).data];
  };
  const svg = async (layout: Charts.ChartLayout) => {
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(api.toSvgChart(layout))}`;
    await image.decode();
    return image;
  };
  return {
    canvas: await drawn((context) => api.drawChart(context, grouped)),
    canvasMoved: await drawn((context) => { context.translate(17, 9); api.drawChart(context, plain); }),
    svg: await drawn(async (context) => context.drawImage(await svg(grouped), 0, 0)),
    svgMoved: await drawn(async (context) => context.drawImage(await svg(plain), 17, 9)),
  };
}

// Gradients and cuts are placed in the coordinates of what they paint, so a group has to carry them with it.
describe.each(ENGINES)('a group in %s', (engine) => {
  it('looks as its nodes do on a canvas moved as far', async () => {
    const result = await evaluateIn(engine, new URL('../src/index.ts', import.meta.url), 'charts', '', pixels, nodes);

    expect(result.canvas).toEqual(result.canvasMoved);
    expect(result.svg).toEqual(result.svgMoved);
    expect(new Set(result.canvas).size).toBeGreaterThan(2);
    expect(new Set(result.svg).size).toBeGreaterThan(2);
  }, 120_000);
});
