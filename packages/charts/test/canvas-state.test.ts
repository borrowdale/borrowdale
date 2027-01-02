import { beforeAll, describe, expect, it } from 'vitest';
import type * as Charts from '@borrowdale/charts';
import { layoutText } from '@borrowdale/text';
import { evaluateIn } from '../../core/test/support/browsers.js';
import type { ChartNode } from '../src/types.js';
import { layoutOf } from './support/nodes.js';

// A label whose font the page never loads, so drawing it throws.
const label: ChartNode = { kind: 'text', text: layoutText('A', { x: 10, y: 20 }), fill: '#000' };
const clip: ChartNode = { kind: 'clip', box: { x: 0, y: 0, width: 8, height: 8 }, nodes: [label] };
const group: ChartNode = { kind: 'group', x: 17, y: 9, nodes: [label] };
const cases = [
  { name: 'a clip', node: clip },
  { name: 'a group', node: group },
  { name: 'a clip inside a group', node: { kind: 'group', x: 17, y: 9, nodes: [clip] } },
  { name: 'a group inside a clip', node: { kind: 'clip', box: clip.box, nodes: [group] } },
] satisfies { name: string; node: ChartNode }[];

type Outcome = { error: string; moved: boolean; painted: number[] };

/** Draws each layout on a canvas of its own, then fills that canvas and reads the pixel at its far corner. */
function drawFailing(layouts: Charts.ChartLayout[]): Outcome[] {
  const { drawChart } = (globalThis as unknown as { charts: typeof Charts }).charts;
  return layouts.map((layout) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 40;
    const context = canvas.getContext('2d')!;
    let error = '';
    try {
      drawChart(context, layout);
    } catch (thrown) {
      error = String(thrown);
    }
    context.fillStyle = '#ff0000';
    context.fillRect(0, 0, 40, 40);
    return { error, moved: !context.getTransform().isIdentity, painted: [...context.getImageData(39, 39, 1, 1).data] };
  });
}

describe('a canvas on which drawing a chart fails', () => {
  let outcomes: Record<string, Outcome>;

  beforeAll(async () => {
    const drawn = await evaluateIn('chromium', new URL('../src/index.ts', import.meta.url), 'charts', '', drawFailing, cases.map(({ node }) => layoutOf([node])));
    outcomes = Object.fromEntries(cases.map(({ name }, index) => [name, drawn[index]!]));
  }, 120_000);

  it.each(cases)('tells the caller why, for a label inside $name', ({ name }) => {
    expect(outcomes[name]?.error).toContain('Font not loaded: Excalifont');
  });

  it.each(cases)('is where the caller had it, after a label inside $name failed', ({ name }) => {
    expect(outcomes[name]?.moved).toBe(false);
  });

  // A clip left behind would keep the corner empty.
  it.each(cases)('can be painted all over, after a label inside $name failed', ({ name }) => {
    expect(outcomes[name]?.painted).toEqual([255, 0, 0, 255]);
  });
});
