// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { appendChart, drawChart, toSvgChart } from '@borrowdale/charts';
import { gradient, layoutOf, line, RecordingContext, RecordingPath2D } from './support/nodes.js';

const drawnLine = '<path d="M0 0 L1 1" stroke="#000" stroke-width="1" fill="none"/>';

const moved = layoutOf([{ kind: 'group', x: 12.5, y: -3, nodes: [line] }, line]);
/** Groups in groups, holding a tooltip, a cut and a gradient, which each renderer looks up by its node. */
const nested = layoutOf([{ kind: 'group', x: 1, y: 2, nodes: [
  { kind: 'mark', title: 'Bar', nodes: [{ kind: 'group', x: 3, y: 4, nodes: [{ kind: 'clip', box: { x: 0, y: 0, width: 5, height: 5 }, nodes: [gradient] }] }] },
] }]);

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('group nodes in SVG', () => {
  it('moves the nodes inside, and nothing after them', () => {
    expect(toSvgChart(moved)).toContain(`<g transform="translate(12.5 -3)">${drawnLine}</g>${drawnLine}</svg>`);
  });

  it('defines what the nodes in groups inside groups refer to', () => {
    const svg = toSvgChart(nested);

    expect(svg).toContain('<linearGradient id="chart-gradient-0"');
    expect(svg).toContain('<clipPath id="chart-clip-0_0_5_5">');
    expect(svg).toContain('<g transform="translate(1 2)"><g><title>Bar</title><g transform="translate(3 4)"><g clip-path="url(#chart-clip-0_0_5_5)">');
  });
});

describe('group nodes in the DOM', () => {
  it('appends groups in groups, with the mark and the cut between them', () => {
    const parent = document.createElement('div');
    appendChart(parent, nested);

    expect(parent.querySelectorAll('g[transform="translate(1 2)"] > g > g[transform="translate(3 4)"] > g[clip-path] > path')).toHaveLength(1);
  });

  it('moves the nodes inside, and nothing after them', () => {
    const svg = appendChart(document.createElement('div'), moved);

    expect(svg.querySelectorAll('g[transform="translate(12.5 -3)"] > path')).toHaveLength(1);
    expect(svg.querySelectorAll(':scope > path')).toHaveLength(1);
  });
});

describe('group nodes on a canvas', () => {
  it('moves the nodes inside, and puts the canvas back for what comes after', () => {
    vi.stubGlobal('Path2D', RecordingPath2D);
    const context = new RecordingContext();

    drawChart(context as unknown as CanvasRenderingContext2D, moved);

    expect(context.calls).toEqual(['save', 'translate 12.5 -3', 'save', 'stroke', 'restore', 'restore', 'save', 'stroke', 'restore']);
  });
});
