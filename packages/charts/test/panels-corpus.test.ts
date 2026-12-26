import { describe, expect, it } from 'vitest';
import { layoutChart, layoutPanels, toSvgChart, type ChartLayout, type ChartSpec, type InsetSpec } from '@borrowdale/charts';
import { charts } from './support/cases.js';
import { asPart, groupsOf, nothing, pie } from './support/panels.js';

/** A figure of this chart alone, whose title and legend are the figure's, with these insets. */
function figureOf(spec: ChartSpec, insets: InsetSpec[] = []): ChartLayout {
  const { size, head, part } = asPart(spec);
  return layoutPanels({ ...size, ...head, panels: [{ ...part, insets }] });
}
const layingOf = (spec: ChartSpec, insets: InsetSpec[]) => () => figureOf(spec, insets);

/** The padding of a panel, on both sides. */
const PADDING = 16;
/** This chart as an inset over the whole of an empty panel, which leaves it the size it has alone. */
function insetOf(spec: ChartSpec): ChartLayout {
  const { size, part } = asPart(spec);
  const panel = { drawing: 'nothing', insets: [{ ...part, ...whole }] };
  return layoutPanels({ ...size, width: size.width + PADDING, height: size.height + PADDING, legend: 'none', panels: [panel] }, { drawings: new Map([['nothing', nothing]]) });
}

const withNodes = (layout: ChartLayout, nodes: ChartLayout['nodes']): string => toSvgChart({ ...layout, nodes });
const bare = (spec: ChartSpec): ChartSpec => ({ ...spec, title: undefined, legend: 'none' });

/** The whole of a plot, and a corner of it. */
const whole = { left: 0, right: 0, top: 0, bottom: 0 };
const corner = { right: 0.5, bottom: 0.5, covered: 'hide' } as const;
/** Every recorded chart but the one of 100 by 30 units, which has no room for an inset in a corner. */
const roomy = charts.filter(({ name }) => name !== 'sparkline-bars');

describe('every recorded chart as the one panel of a figure', () => {
  // Without a title and a legend the panel stands where the chart does, so that its hatching falls alike.
  it.each(charts)('$name is drawn stroke by stroke as it is alone', ({ spec }) => {
    const layout = figureOf(bare(spec));

    expect(withNodes(layout, groupsOf(layout)[0]!.nodes)).toBe(toSvgChart(layoutChart(bare(spec))));
  });

  it.each(charts)('$name has the title and the legend it has alone', ({ spec }) => {
    const [layout, alone] = [figureOf(spec), layoutChart(spec)];
    const head = layout.nodes.slice(0, -1);

    expect(withNodes(layout, head)).toBe(withNodes(alone, alone.nodes.slice(0, head.length)));
    // Together they are all that the chart draws, so nothing of its title or legend is missing.
    expect(head.length + groupsOf(layout)[0]!.nodes.length).toBe(alone.nodes.length);
  });

  it.each(roomy)('$name is drawn under an inset as it is without', ({ spec }) => {
    const layout = figureOf(spec, [{ ...corner, legend: 'none', ...pie }]);

    // The plate and the group of the inset come last.
    expect(withNodes(layout, layout.nodes.slice(0, -2))).toBe(toSvgChart(figureOf(spec)));
  });

  it.each(charts)('$name refuses an inset over the whole of its plot', ({ spec }) => {
    expect(layingOf(bare(spec), [{ ...whole, ...pie }])).toThrow(/^Invalid chart: panels\[0\]\.insets\[0\] covers /);
  });
});

describe('every recorded chart as an inset', () => {
  // The figure adds the place of an inset to its seed.
  it.each(charts)('$name is drawn stroke by stroke as it is alone', ({ spec }) => {
    const alone = layoutChart({ ...bare(spec), seed: `${spec.seed ?? 1}|inset|0` });
    const group = groupsOf(insetOf(spec)).at(-1)!;

    expect(withNodes(alone, group.nodes)).toBe(toSvgChart(alone));
    expect([group.x, group.y]).toEqual([8, 8]);
  });
});
