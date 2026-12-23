import { describe, expect, it } from 'vitest';
import { layoutChart, layoutPanels, toSvgChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import statisticalExamples from '../../../apps/examples/statistical-cases.json' with { type: 'json' };
import corpus from './golden/corpus.json' with { type: 'json' };
import { groupsOf } from './support/panels.js';

const cases = [...corpus, ...statisticalExamples] as unknown as { name: string; spec: ChartSpec }[];

/** A chart as the one panel of a figure, in SVG without the group that moves it. */
function asPanel({ width, height, seed, fontSize, legend, title, ...panel }: ChartSpec): string {
  const layout = layoutPanels({ width, height, seed, fontSize, panels: [panel] });
  return drawn({ ...layout, nodes: groupsOf(layout)[0]!.nodes });
}

const drawn = (layout: ChartLayout): string => toSvgChart(layout);

// A figure draws its own title and legend, so each chart is compared without them.
describe('every recorded chart as the one panel of a figure', () => {
  it.each(cases)('$name is drawn stroke by stroke as it is alone', ({ spec }) => {
    const { title, ...untitled } = spec;

    expect(asPanel(spec)).toBe(drawn(layoutChart({ ...untitled, legend: 'none' })));
  });
});
