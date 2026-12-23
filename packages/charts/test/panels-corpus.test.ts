import { describe, expect, it } from 'vitest';
import { layoutChart, layoutPanels, toSvgChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import statisticalExamples from '../../../apps/examples/statistical-cases.json' with { type: 'json' };
import corpus from './golden/corpus.json' with { type: 'json' };
import { groupsOf } from './support/panels.js';

const cases = [...corpus, ...statisticalExamples] as unknown as { name: string; spec: ChartSpec }[];

/** A figure of this chart alone, whose title and legend are the figure's. */
function figureOf({ width, height, seed, fontSize, legend, title, ...panel }: ChartSpec): ChartLayout {
  return layoutPanels({ width, height, seed, fontSize, legend, title, panels: [panel] });
}

const withNodes = (layout: ChartLayout, nodes: ChartLayout['nodes']): string => toSvgChart({ ...layout, nodes });

describe('every recorded chart as the one panel of a figure', () => {
  // Without a title and a legend the panel stands where the chart does, so that its hatching falls alike.
  it.each(cases)('$name is drawn stroke by stroke as it is alone', ({ spec }) => {
    const bare: ChartSpec = { ...spec, title: undefined, legend: 'none' };
    const layout = figureOf(bare);

    expect(withNodes(layout, groupsOf(layout)[0]!.nodes)).toBe(toSvgChart(layoutChart(bare)));
  });

  it.each(cases)('$name has the title and the legend it has alone', ({ spec }) => {
    const [layout, alone] = [figureOf(spec), layoutChart(spec)];
    const head = layout.nodes.slice(0, -1);

    expect(withNodes(layout, head)).toBe(withNodes(alone, alone.nodes.slice(0, head.length)));
  });
});
