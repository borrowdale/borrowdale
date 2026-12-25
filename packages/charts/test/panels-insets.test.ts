import { describe, expect, it } from 'vitest';
import type { ChartLayout, ChartSpec, DrawingBox, InsetSpec, PanelDrawing, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart, layoutPanels, toSvgChart } from '@borrowdale/charts';
import { charts } from './support/cases.js';
import { markPaths, placedAs, placedTexts, texts } from './support/layout.js';
import { EXACT, figure, groupsOf, layingPanels, linear, linePanel, panelsOf, plotsOf, strokesOf } from './support/panels.js';

const pie = (name = 'Tea'): Pick<PanelSpec, 'series'> => ({ series: [{ type: 'pie', name: 'Share', data: [{ name, value: 3 }, { name: 'Milk', value: 1 }] }] });
// Most of these insets cover part of the line under them: what that takes is in panels-covered.test.ts.
const corner = { right: 0.5, bottom: 0.5, covered: 'hide' } as const;
/** A line in a panel, with these insets on its plot. */
const host = (...insets: InsetSpec[]): PanelSpec => ({ ...linePanel('A'), insets });
const flat = { left: 0, right: 0, top: 0, bottom: 0, covered: 'hide' } as const;

/** The white plates under the insets of a figure, by their corners. */
const platesOf = (layout: ChartLayout): number[][] => layout.nodes.flatMap((node) => (node.kind === 'sketch' && node.sketch.paths[0]!.fill === '#ffffff'
  ? [node.sketch.paths[0]!.d.match(/-?[\d.]+/g)!.map(Number)] : []));
const cornersOf = (numbers: number[]): { left: number; right: number; top: number; bottom: number } => {
  const [xs, ys] = [numbers.filter((_, i) => i % 2 === 0), numbers.filter((_, i) => i % 2 === 1)];
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
};

/** A figure of this chart, its title and legend the figure's, with these insets. */
const hostOf = ({ width, height, seed, fontSize, legend, title, ...panel }: ChartSpec, insets: InsetSpec[]): ChartLayout =>
  layoutPanels({ width, height, seed, fontSize, legend: legend ?? 'none', title, panels: [{ ...panel, insets }] });
/** The plot of the panel that is drawn first. */
const hostPlot = (layout: ChartLayout) => plotsOf({ ...layout, nodes: groupsOf(layout).slice(0, 1) })[0]!;
/** What these nodes of a figure are drawn as. */
const drawnFrom = (layout: ChartLayout, nodes: ChartLayout['nodes']): string => toSvgChart({ ...layout, nodes });

const EMPTY: PanelDrawing = ({ width, height }) => ({ width, height, family: 'Excalifont', nodes: [], labels: [], missing: [] });
/** This chart as an inset over the whole of an empty panel, which leaves it the size it has alone. */
const insetOf = ({ width, height, seed, fontSize, legend: _legend, title: _title, ...inset }: ChartSpec): ChartLayout =>
  layoutPanels({ width: width + 16, height: height + 16, seed, fontSize, legend: 'none', panels: [{ drawing: 'empty', insets: [{ ...inset, ...flat }] }] }, { drawings: new Map([['empty', EMPTY]]) });

/** Every recorded chart but the one of 100 by 30 units, which has no room for an inset. */
const hosts = charts.filter(({ name }) => name !== 'sparkline-bars');

describe('every recorded chart', () => {
  it.each(hosts)('$name is drawn under an inset as it is without', ({ spec }) => {
    const [layout, without] = [hostOf(spec, [{ ...corner, legend: 'none', ...pie() }]), hostOf(spec, [])];

    // The plate and the group of the inset come last.
    expect(drawnFrom(layout, layout.nodes.slice(0, -2))).toBe(toSvgChart(without));
  });

  // The figure adds the place of an inset to its seed.
  it.each(charts)('$name is drawn as an inset stroke by stroke as it is alone', ({ spec }) => {
    const alone = layoutChart({ ...spec, title: undefined, legend: 'none', seed: `${spec.seed ?? 1}|inset|0` });
    const group = groupsOf(insetOf(spec)).at(-1)!;

    expect(drawnFrom(alone, group.nodes)).toBe(toSvgChart(alone));
    expect([group.x, group.y]).toEqual([8, 8]);
  });
});

describe('the place of an inset', () => {
  it('is what its sides keep free of the plot', () => {
    const layout = figure([host({ ...flat, left: 0.1, right: 0.4, top: 0.2, bottom: 0.3, ...pie() })]);
    const plot = hostPlot(layout);
    const { left, right, top, bottom } = cornersOf(platesOf(layout)[0]!);

    expect((left - plot.left) / (plot.right - plot.left)).toBeCloseTo(0.1, 2);
    expect((plot.right - right) / (plot.right - plot.left)).toBeCloseTo(0.4, 2);
    expect((top - plot.top) / (plot.bottom - plot.top)).toBeCloseTo(0.2, 2);
    expect((plot.bottom - bottom) / (plot.bottom - plot.top)).toBeCloseTo(0.3, 2);
  });

  it('is on the plot of its own panel, wherever that is', () => {
    const layout = figure([linePanel('A'), { column: 1, row: 1, ...host({ ...flat, ...pie() }) }]);
    const [, plot] = plotsOf({ ...layout, nodes: groupsOf(layout).slice(0, 2) });
    const plate = cornersOf(platesOf(layout)[0]!);

    expect([plate.left, plate.right, plate.top, plate.bottom]).toEqual([plot!.left, plot!.right, plot!.top, plot!.bottom].map((edge) => expect.closeTo(edge, 1) as number));
  });

  it('is 3% from a side that the spec leaves out', () => {
    expect(platesOf(figure([host({ covered: 'hide', ...pie() })]))).toEqual(platesOf(figure([host({ covered: 'hide', left: 0.03, right: 0.03, top: 0.03, bottom: 0.03, ...pie() })])));
  });

  it('is a share of the box where the host has no x and y axes', () => {
    const { left, right, top, bottom } = cornersOf(platesOf(figure([{ ...pie(), insets: [{ ...flat, right: 0.5, ...linePanel('A') }] }], { legend: 'none' }))[0]!);

    // The padding of 8 units is around the box.
    expect([left, right, top, bottom]).toEqual([8, 300, 8, 392]);
  });

  it('may go up to the edges of the plot', () => {
    const layout = figure([host({ ...flat, ...pie() })]);
    const plot = hostPlot(layout);
    const plate = cornersOf(platesOf(layout)[0]!);

    expect([plate.left, plate.top]).toEqual([expect.closeTo(plot.left, 1), expect.closeTo(plot.top, 1)]);
  });
});

/** Two cells, of 0 and of this value. */
const heat = (value: number): Pick<PanelSpec, 'axes' | 'series'> =>
  ({ axes: { x: { type: 'band', categories: ['a', 'b'] }, y: { type: 'band', categories: ['c'] } }, series: [{ type: 'heatmap', name: 'H', data: [['a', 'c', 0], ['b', 'c', value]] }] });
const coloursOf = (layout: ChartLayout) => markPaths(layout).map(({ stroke, fill }) => [stroke, fill]);

describe('an inset', () => {
  it('stands on its host, on a white plate, in the order of the spec', () => {
    const layout = figure([host({ ...corner, ...pie() }, { left: 0.6, top: 0.6, covered: 'hide', ...pie() }), { column: 1, ...linePanel('B') }], { legend: 'none' });

    expect(layout.nodes.map(({ kind }) => kind)).toEqual(['group', 'sketch', 'group', 'sketch', 'group', 'group']);
    expect(platesOf(layout)).toHaveLength(2);
  });

  it('gives a name the colour it has in the panels, and takes the next colours for its own after all of them', () => {
    const [first, inset, second] = strokesOf(figure([host({ ...corner, ...linePanel('B') }), { column: 1, ...linePanel('B') }]));
    const [, other, last] = strokesOf(figure([host({ ...corner, ...linePanel('C') }), { column: 1, ...linePanel('B') }]));
    const [alone, beside] = strokesOf(figure([linePanel('A'), { column: 1, ...linePanel('B') }]));

    expect([first, second, last]).toEqual([alone, beside, beside]);
    expect(inset).toEqual(beside);
    expect([...alone!, ...beside!]).not.toContain(other![0]);
  });

  it('lists its names in the legend, unless its own legend is none', () => {
    const legendOf = (options: Pick<PanelSpec, 'legend'>) => {
      const layout = figure([host({ ...corner, ...linePanel('B'), ...options })]);
      return texts({ ...layout, nodes: layout.nodes.filter(({ kind }) => kind !== 'group') });
    };

    expect(legendOf({})).toEqual(['A', 'B']);
    expect(legendOf({ legend: 'none' })).toEqual([]);
  });

  it('has its title over its own plot, on the plate', () => {
    const layout = figure([host({ ...corner, title: 'Closer', ...linePanel('B') })]);
    const [title] = placedAs(layout, 'Closer');
    const plate = cornersOf(platesOf(layout)[0]!);

    expect(title!.box.y).toBeGreaterThanOrEqual(plate.top);
    expect(title!.box.x).toBeGreaterThan(plate.left);
    expect(title!.box.x + title!.box.width).toBeLessThan(plate.right);
  });

  it('has scales of its own, whatever the panels share', () => {
    const closer: InsetSpec = { ...corner, axes: { x: linear({ min: 2, max: 3 }), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: [[2, 1], [3, 9]] }] };
    const plain = figure([host(), { row: 1, ...linePanel('A') }], { share: { x: 'all', y: 'all' } });
    const [first, inset, second] = panelsOf(figure([host(closer), { row: 1, ...linePanel('A') }], { share: { x: 'all', y: 'all' } }));

    expect([first, second].map((panel) => texts(panel!))).toEqual(panelsOf(plain).map(texts));
    expect(texts(inset!)).toContain('2.4');
  });

  it('has the colours of the panels with share.color', () => {
    const [, inset] = panelsOf(figure([{ ...heat(10), insets: [{ ...corner, ...heat(5) }] }], { share: { color: 'all' } }));
    const [, own] = panelsOf(figure([{ ...heat(10), insets: [{ ...corner, ...heat(5), colorAxis: { type: 'linear', title: 'Near' } }], colorAxis: { type: 'linear', title: 'Far' } }]));
    const [shared, alone] = [{ share: { color: 'all' } } as const, {}].map((options) => panelsOf(figure([heat(5), { column: 1, ...heat(10) }], { legend: 'none', ...options }))[0]!);

    expect(coloursOf(inset!)).toEqual(coloursOf(shared!));
    expect(coloursOf(own!)).toEqual(coloursOf(alone!));
    expect(coloursOf(own!)).not.toEqual(coloursOf(inset!));
  });

  it('has strokes of its own, also beside another like it', () => {
    const twice = { ...flat, legend: 'none', ...linePanel('B') } as const;
    const [, first, second] = groupsOf(figure([host(twice, twice)], { style: {} }));

    expect(first!.nodes).not.toEqual(second!.nodes);
  });

  it('has its title cut short to the width of its plot', () => {
    const layout = figure([host({ ...corner, title: 'Every year since the first measurements of the station', ...linePanel('B') })]);
    const [title] = placedTexts(layout).filter(({ text }) => text.startsWith('Every year'));
    const plate = cornersOf(platesOf(layout)[0]!);

    expect(title!.text).toMatch(/…$/);
    expect(title!.box.x).toBeGreaterThan(plate.left);
    expect(title!.box.x + title!.box.width).toBeLessThan(plate.right);
  });

  it('needs a title for its colour scale beside that of a panel', () => {
    const far = { ...heat(10), colorAxis: { type: 'linear', title: 'Far' } } as const;

    expect(layingPanels([{ ...far, insets: [{ ...corner, ...heat(5) }] }])).toThrow(new InvalidChartError('panels[0].insets[0].colorAxis.title',
      'is missing: the legend shows 2 colour scales, so give each a title, or share one scale with share.color'));
  });

  it('has the legend explain a cell of it without a value', () => {
    const empty = { ...heat(5), series: [{ type: 'heatmap', name: 'H', data: [['a', 'c', 0], ['b', 'c', null]] }] } as const;
    const labelsWith = (inset: Pick<PanelSpec, 'axes' | 'series'>) => figure([{ ...heat(10), insets: [{ ...corner, ...inset }] }], { share: { color: 'all' } }).labels;

    expect(labelsWith(empty)).toContain('no value');
    expect(labelsWith(heat(5))).not.toContain('no value');
  });

  it('has the style of the figure under its own', () => {
    const [, styled] = strokesOf(figure([host({ ...corner, ...linePanel('B') })], { style: { stroke: '#123456' } }));
    const [, own] = strokesOf(figure([host({ ...corner, ...linePanel('B'), style: { stroke: '#654321' } })], { style: { stroke: '#123456' } }));

    expect([styled, own]).toEqual([['#123456'], ['#654321']]);
  });
});

describe('a finished drawing', () => {
  const asked = (panels: PanelsSpec['panels'], name: string): DrawingBox => {
    const boxes = new Map<string, DrawingBox>();
    const drawing = (key: string): PanelDrawing => (box) => {
      boxes.set(key, box);
      return layoutChart({ ...pie(), legend: 'none', ...box });
    };
    layoutPanels({ width: 600, height: 400, panels }, { drawings: new Map([['globe', drawing('globe')], ['map', drawing('map')]]) });
    return boxes.get(name)!;
  };

  it('fills the plate of an inset', () => {
    const layout = layoutPanels({ width: 600, height: 400, style: EXACT, panels: [host({ ...corner, drawing: 'globe' })] }, { drawings: new Map([['globe', EMPTY]]) });
    const { left, right, top, bottom } = cornersOf(platesOf(layout)[0]!);
    const box = asked([host({ ...corner, drawing: 'globe' })], 'globe');

    expect([box.width, box.height]).toEqual([expect.closeTo(right - left, 1), expect.closeTo(bottom - top, 1)]);
    expect(groupsOf(layout)[1]).toMatchObject({ x: expect.closeTo(left, 1), y: expect.closeTo(top, 1) });
  });

  it('can have a chart on it, inside its padding', () => {
    const layout = layoutPanels({ width: 600, height: 400, panels: [{ drawing: 'map', insets: [{ ...flat, right: 0.5, ...linePanel('A') }] }] }, { drawings: new Map([['map', EMPTY]]) });

    expect(cornersOf(platesOf(layout)[0]!)).toEqual({ left: 8, right: 300, top: 8, bottom: 392 });
  });
});

const wide = Array.from({ length: 1000 }, (_, i) => `c${i}`);
/** 1,000 categories without a value. */
const listed: Pick<PanelSpec, 'axes' | 'series'> = { axes: { x: { type: 'band', categories: wide }, y: linear({ hidden: true }) }, series: [{ type: 'line', name: 'A', data: Array(1000).fill(null) as null[] }] };
/** 1,000 ticks, made by a step. */
const stepped = linePanel('A', { step: 1, min: 0, max: 999, grid: false });
/** Cells whose colours a style with a fill would hide. */
const cells: InsetSpec = { axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } }, series: [{ type: 'heatmap', name: 'H', data: [['a', 'b', 1]] }] };
const longLine: InsetSpec = { axes: { x: linear(), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: Array.from({ length: 60_000 }, (_, i) => [i, 0]) }] };
const network: InsetSpec = { series: [{ type: 'graph', display: 'network', name: 'G', nodes: Array.from({ length: 300 }, (_, i) => ({ name: `n${i}` })), data: [{ source: 'n0', target: 'n1' }] }] };

const mistakes: { what: string; insets: unknown[]; path: string; problem: string; options?: Partial<PanelsSpec> }[] = [
  { what: 'an inset on an inset', insets: [host(pie())], path: 'panels[0].insets[0]', problem: 'has an unknown key, "insets"' },
  { what: 'a place in the grid', insets: [{ column: 1, ...pie() }], path: 'panels[0].insets[0]', problem: 'has an unknown key, "column"' },
  { what: 'a size of its own', insets: [{ width: 100, ...pie() }], path: 'panels[0].insets[0].width', problem: 'is not allowed: width is an option of the figure, not of an inset' },
  { what: 'a side past the plot', insets: [{ left: -0.1, ...pie() }], path: 'panels[0].insets[0].left', problem: 'must be a number from 0 to 1, got -0.1' },
  { what: 'sides that leave no width', insets: [{ left: 0.6, right: 0.4, ...pie() }], path: 'panels[0].insets[0]', problem: 'has no width: left, 0.6, and right, 0.4, must add up to less than 1' },
  { what: 'a side that leaves no height with the default of the other', insets: [{ top: 0.98, ...pie() }], path: 'panels[0].insets[0]', problem: 'has no height: top, 0.98, and bottom, 0.03, must add up to less than 1' },
  { what: 'an option of its chart', insets: [pie(), linePanel('B', { step: -1 })], path: 'panels[0].insets[1].axes.x.step', problem: 'must be a number above 0 and at most 1e15, got -1' },
  { what: 'no room for its plot', insets: [{ right: 0.95, covered: 'hide', ...linePanel('B') }], path: 'panels[0].insets[0]', problem: 'cannot be drawn: a 600 × 400 figure leaves no room for the plot after its title, legend and labels' },
  { what: 'colours that differ from those of a panel', insets: [{ ...linePanel('A'), style: { stroke: '#123456' } }], path: 'panels[0].insets[0].series[0]', problem: 'draws "A" with style.stroke "#123456", but panels[0].series[0] with no style.stroke: a name has one colour in every panel' },
  { what: 'series beside a drawing', insets: [{ drawing: 'globe', ...pie() }], path: 'panels[0].insets[0].series', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'more than 100 panels and insets', insets: Array(100).fill(pie()), path: 'panels[0].insets', problem: 'bring the figure to at least 101 panels and insets, more than the 100 it may have' },
  { what: 'more points than a figure may have', insets: [longLine, longLine], path: 'panels[0].insets[1].series', problem: 'bring the figure to at least 120002 data points in all, more than 100000' },
  { what: 'more nodes of networks than a figure may have', insets: Array(26).fill(network), path: 'panels[0].insets[25].series', problem: 'bring the figure to at least 7800 nodes of networks, more than the 7500 it may have' },
];

describe('an error of an inset', () => {
  it.each(mistakes)('names its place for $what', ({ insets, path, problem, options }) => {
    expect(layingPanels([{ ...linePanel('A'), insets }], options)).toThrow(new InvalidChartError(path, problem));
  });

  it('comes for more categories and ticks than a figure may have, listed or made by a step', () => {
    const large = { width: 5000, height: 2000 };

    expect(layingPanels([host(...Array<InsetSpec>(9).fill({ ...flat, ...listed }))], large)).not.toThrow();
    expect(layingPanels([{ ...listed, insets: Array(10).fill(listed) }], large)).toThrow(
      new InvalidChartError('panels[0].insets[9].axes', 'bring the figure to at least 11000 categories and ticks, more than the 10000 it may have'));
    expect(layingPanels([host(...Array<InsetSpec>(10).fill({ ...flat, ...stepped }))], large)).toThrow(/^Invalid chart: panels\[0\]\.insets\[9\]\.axes bring the figure to at least \d+ categories and ticks, more than the 10000 it may have/);
  });

  it('names an option that it has from the figure at the figure', () => {
    expect(layingPanels([host({ ...corner, ...cells })], { style: { fill: '#f00' } })).toThrow(
      new InvalidChartError('style.fill', 'is not allowed: series[0] is coloured by value, through the colour axis, in panels[0].insets[0]'));
  });
});
