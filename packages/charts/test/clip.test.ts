// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendChart, drawChart, toSvgChart, type ChartLayout } from '@borrowdale/charts';
import type { ChartNode } from '../src/types.js';
import { gradient, layoutOf, line, RecordingContext, RecordingPath2D } from './support/nodes.js';

const raster = 'data:image/png;base64,iVBORw0KGgo=';
const box = { x: 10, y: 20, width: 30, height: 40 };
const image: ChartNode = { kind: 'image', asset: 'photo', x: 1, y: 2, width: 3, height: 4 };

const clipped = layoutOf([{ kind: 'clip', box, nodes: [line] }]);
const twice = layoutOf([{ kind: 'clip', box, nodes: [line] }, { kind: 'clip', box, nodes: [line] }]);
/** Two clips whose boxes differ in their height only. */
const taller = layoutOf([{ kind: 'clip', box, nodes: [line] }, { kind: 'clip', box: { ...box, height: 41 }, nodes: [line] }]);
/** A clip as large, one unit further to the right. */
const elsewhere = layoutOf([{ kind: 'clip', box: { ...box, x: 11 }, nodes: [line] }]);
/** Three clips with boxes of their own, so three ids to place. */
const three = layoutOf([1, 2, 3].map((width) => ({ kind: 'clip' as const, box: { ...box, width }, nodes: [line] })));

/** A parent in the document, removed after each test. */
const inDocument = () => document.body.appendChild(document.createElement('div'));
const wrappingGradient = layoutOf([{ kind: 'clip', box, nodes: [gradient] }]);
const wrappingImage = layoutOf([{ kind: 'mark', title: 'Bar', nodes: [{ kind: 'clip', box, nodes: [image] }] }]);

/** The ids of the clip paths in the SVG of a layout. */
const definedIn = (layout: ChartLayout) => toSvgChart(layout).match(/<clipPath id="[^"]+"/g);

/** Rendering `layout` to SVG, run later, so that an error it throws can be expected. */
function rendering(layout: ChartLayout, options: Parameters<typeof toSvgChart>[1] = {}) {
  return () => toSvgChart(layout, options);
}

/** The ids of the clip paths under `parent`, and the clip each group of it refers to. */
function clipIds(parent: Element) {
  return {
    defined: [...parent.querySelectorAll('clipPath')].map((node) => node.id),
    used: [...parent.querySelectorAll('g[clip-path]')].map((node) => node.getAttribute('clip-path')),
  };
}

/** A Canvas source for the image, which the recording context never reads. */
const photo = new Map([['photo', { dataUrl: raster, source: {} as CanvasImageSource }]]);

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.body.replaceChildren();
});

describe('clip nodes in SVG', () => {
  it('draws the clipped nodes in a group cut by a clip path of the box', () => {
    const svg = toSvgChart(clipped);

    expect(svg).toContain('<defs><clipPath id="chart-clip-10_20_30_40"><rect x="10" y="20" width="30" height="40"/></clipPath></defs>');
    expect(svg).toContain('<g clip-path="url(#chart-clip-10_20_30_40)"><path d="M0 0 L1 1" stroke="#000" stroke-width="1" fill="none"/></g>');
  });

  it('defines one clip path for clips with the same box', () => {
    const svg = toSvgChart(twice);

    expect(svg.split('<clipPath ').length - 1).toBe(1);
    expect(svg.split('clip-path="url(#chart-clip-10_20_30_40)"').length - 1).toBe(2);
  });

  it('defines a clip path for each box, however little the boxes differ', () => {
    expect(toSvgChart(taller).split('<clipPath ').length - 1).toBe(2);
  });

  // Of two definitions with one id, a browser takes the first for both drawings.
  it('names clip paths alike in two drawings on one page only where they cut alike', () => {
    expect(definedIn(twice)).toEqual(definedIn(clipped));
    expect(definedIn(elsewhere)).not.toEqual(definedIn(clipped));
  });

  it('defines a gradient drawn inside a clip', () => {
    const svg = toSvgChart(wrappingGradient);

    expect(svg).toContain('<linearGradient id="chart-gradient-0"');
    expect(svg).toContain('stroke="url(#chart-gradient-0)"');
  });

  it('resolves an image drawn inside a clip inside a mark', () => {
    expect(rendering(wrappingImage)).toThrow(new Error('Missing chart image: "photo"'));
    expect(toSvgChart(wrappingImage, { images: new Map([['photo', { dataUrl: raster }]]) }))
      .toContain('<use href="#chart-image-0" x="1" y="2" width="3" height="4"/>');
  });

  it('keeps the box in the ids of an explicit prefix', () => {
    expect(toSvgChart(clipped, { idPrefix: 'sales' })).toContain('<clipPath id="sales-clip-10_20_30_40">');
  });

  // Checked before any id is made, so a chart with nothing to define rejects one too.
  it('rejects a prefix that cannot start an id', () => {
    expect(rendering(clipped, { idPrefix: '1sales' }))
      .toThrow('Chart idPrefix must be 1 to 100 letters, digits, underscores or hyphens, starting with a letter');
    expect(rendering(layoutOf([line]), { idPrefix: 'a b' }))
      .toThrow('Chart idPrefix must be 1 to 100 letters, digits, underscores or hyphens, starting with a letter');
  });
});

describe('clip nodes in the DOM', () => {
  // Searching the page for each id would cost the page's size for every clip a chart defines.
  it('reads the ids in the page once, however many clips a chart defines', () => {
    const parent = inDocument();
    const scans = vi.spyOn(document, 'querySelectorAll');
    const searches = vi.spyOn(document, 'querySelector');

    appendChart(parent, three);

    expect(scans).toHaveBeenCalledTimes(1);
    expect(searches).not.toHaveBeenCalled();
  });

  it('appends the clipped nodes inside the group that cuts them', () => {
    const parent = document.createElement('div');
    appendChart(parent, clipped);

    expect(parent.querySelectorAll('g[clip-path] > path')).toHaveLength(1);
  });

  it('gives the clips of two charts in one document distinct ids, each group using its own', () => {
    const parent = document.createElement('div');
    const first = appendChart(parent, clipped);
    const second = appendChart(parent, clipped);

    expect(new Set([...clipIds(first).defined, ...clipIds(second).defined]).size).toBe(2);
    expect(clipIds(first).used).toEqual([`url(#${clipIds(first).defined[0]})`]);
    expect(clipIds(second).used).toEqual([`url(#${clipIds(second).defined[0]})`]);
  });

  it('cuts with a rectangle of the box', () => {
    const rect = appendChart(document.createElement('div'), clipped).querySelector('clipPath rect');

    expect([rect?.getAttribute('x'), rect?.getAttribute('y'), rect?.getAttribute('width'), rect?.getAttribute('height')])
      .toEqual(['10', '20', '30', '40']);
  });
});

describe('clip nodes on a canvas', () => {
  it('clips to the box around the clipped nodes and restores the state after them', () => {
    vi.stubGlobal('Path2D', RecordingPath2D);
    const context = new RecordingContext();

    drawChart(context as unknown as CanvasRenderingContext2D, clipped);

    expect(context.calls).toEqual(['save', 'beginPath', 'rect 10 20 30 40', 'clip', 'save', 'stroke', 'restore', 'restore']);
  });

  it('draws an image inside a clip inside a mark', () => {
    vi.stubGlobal('Path2D', RecordingPath2D);
    const context = new RecordingContext();

    drawChart(context as unknown as CanvasRenderingContext2D, wrappingImage, { images: photo });

    expect(context.calls).toEqual(['save', 'beginPath', 'rect 10 20 30 40', 'clip', 'drawImage', 'restore']);
  });
});
