import { describe, expect, it } from 'vitest';
import { layoutChart, layoutPanels, toSvgChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import { charts } from './support/cases.js';
import { groupsOf } from './support/panels.js';

/** A figure of this chart alone, whose title and legend are the figure's. */
function figureOf({ width, height, seed, fontSize, legend, title, ...panel }: ChartSpec): ChartLayout {
  return layoutPanels({ width, height, seed, fontSize, legend, title, panels: [panel] });
}

const withNodes = (layout: ChartLayout, nodes: ChartLayout['nodes']): string => toSvgChart({ ...layout, nodes });

describe('every recorded chart as the one panel of a figure', () => {
  // Without a title and a legend the panel stands where the chart does, so that its hatching falls alike.
  it.each(charts)('$name is drawn stroke by stroke as it is alone', ({ spec }) => {
    const bare: ChartSpec = { ...spec, title: undefined, legend: 'none' };
    const layout = figureOf(bare);

    expect(withNodes(layout, groupsOf(layout)[0]!.nodes)).toBe(toSvgChart(layoutChart(bare)));
  });

  it.each(charts)('$name has the title and the legend it has alone', ({ spec }) => {
    const [layout, alone] = [figureOf(spec), layoutChart(spec)];
    const head = layout.nodes.slice(0, -1);

    expect(withNodes(layout, head)).toBe(withNodes(alone, alone.nodes.slice(0, head.length)));
    // Together they are all that the chart draws, so nothing of its title or legend is missing.
    expect(head.length + groupsOf(layout)[0]!.nodes.length).toBe(alone.nodes.length);
  });
});
