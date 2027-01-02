import { describe, expect, it } from 'vitest';
import type { ChartLayout, ColorAxis, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError } from '@borrowdale/charts';
import { markPaths, texts, unmarkedSketches } from './support/layout.js';
import { barPanel, figure, groupsOf, layingPanels, linear, linePanel, panelsOf } from './support/panels.js';

/** The colour each swatch of the legend is drawn in, in order. */
const swatches = (layout: ChartLayout): string[] => unmarkedSketches(layout).map(({ sketch }) => sketch.paths[0]!.stroke);

/** With how many paths the first swatch is drawn: a line with one, a hatched box with its outline and its hatching. */
const swatchPaths = (layout: ChartLayout): number => unmarkedSketches(layout)[0]!.sketch.paths.length;

/** A heatmap of two cells holding these values, `null` for a missing one. */
const heat = (name: string, values: [number, number | null], colorAxis?: Partial<ColorAxis>): PanelSpec => ({
  axes: { x: { type: 'band', categories: ['a', 'b'] }, y: { type: 'band', categories: ['c'] } },
  ...(colorAxis && { colorAxis: { type: 'linear', ...colorAxis } }),
  series: [{ type: 'heatmap', name, data: [['a', 'c', values[0]], ['b', 'c', values[1]]] }],
});
/** One horizon in a row of its own. */
const horizon = (name: string, layers?: number): PanelSpec =>
  ({ axes: { x: linear(), y: { type: 'band', categories: ['c'] } }, series: [{ type: 'horizon', name, row: 'c', layers, data: [[0, 1], [1, 2]] }] });
const under = (panel: PanelSpec, row = 1): PanelSpec => ({ ...panel, row });

/** The colours of the cells of each panel. */
const cells = (layout: ChartLayout): string[][] => panelsOf(layout).map((panel) => markPaths(panel).map(({ fill }) => fill).filter((fill) => fill !== 'none'));

const shareColor = { share: { color: 'all' } } as const satisfies Partial<PanelsSpec>;

describe('the legend of a figure', () => {
  it('shows each name once, in the order the names first appear', () => {
    const layout = figure([linePanel('Rain'), under(linePanel('Wind')), under(linePanel('Rain'), 2)]);

    expect(texts(layout)).toEqual(['Rain', 'Wind']);
    expect(swatches(layout)).toEqual(['#e69f00', '#56b4e9']);
  });

  it('is left out for one name, unless the spec places it', () => {
    const same = [linePanel('Rain'), under(linePanel('Rain'))];

    expect(texts(figure(same))).toEqual([]);
    expect(texts(figure(same, { legend: 'bottom' }))).toEqual(['Rain']);
  });

  it('is left out where the spec says so', () => {
    expect(texts(figure([linePanel('Rain'), under(linePanel('Wind'))], { legend: 'none' }))).toEqual([]);
  });

  it('leaves out what only panels kept out of it show, whose names keep their colours', () => {
    const layout = figure([{ legend: 'none', ...linePanel('Counts') }, under(linePanel('Rain')), under(linePanel('Wind'), 2)]);

    expect(texts(layout)).toEqual(['Rain', 'Wind']);
    expect(swatches(layout)).toEqual(['#56b4e9', '#009e73']);
  });

  it('shows a name as the first panel does that is not kept out of it', () => {
    const line = swatchPaths(figure([linePanel('A'), under(barPanel('A', ['a'], [1])), under(linePanel('B'), 2)]));
    const box = swatchPaths(figure([{ legend: 'none', ...linePanel('A') }, under(barPanel('A', ['a'], [1])), under(linePanel('B'), 2)]));

    expect([line, box]).toEqual([1, 2]);
  });

  it('takes its room from the plots when it stands on the right', () => {
    const panels = [linePanel('A'), { column: 1, ...linePanel('B') }];
    const [, plain] = groupsOf(figure(panels, { legend: 'none' }));
    const [, beside] = groupsOf(figure(panels, { legend: 'right' }));

    expect(beside!.x).toBeLessThan(plain!.x - 10);
  });
});

describe('colour scales of a figure', () => {
  it('are each their panel\'s own, told apart by their titles', () => {
    const layout = figure([heat('North', [0, 10], { title: 'North' }), under(heat('South', [0, 40], { title: 'South' }))]);

    expect(texts(layout)).toEqual(['North', '0', '10', 'South', '0', '40']);
    expect(cells(layout)).toEqual([['#440154', '#fde725'], ['#440154', '#fde725']]);
  });

  it('are one scale over the values of every panel where they are shared', () => {
    const layout = figure([heat('North', [0, 10]), under(heat('South', [0, 40]))], shareColor);

    expect(texts(layout)).toEqual(['0', '40']);
    expect(cells(layout)).toEqual([['#440154', '#3b528b'], ['#440154', '#fde725']]);
  });

  it('are shared with the options that one panel gives', () => {
    const layout = figure([heat('North', [0, 10]), under(heat('South', [0, 40], { title: 'Visits', max: 100 }))], shareColor);

    expect(texts(layout)).toEqual(['Visits', '0', '100']);
  });

  // Four classes need four values, which no panel has alone.
  it('are shared where the values of one panel alone do not suit the options', () => {
    const quartiles = { scale: 'quantile', classes: 4 } as const;

    expect(layingPanels([heat('North', [1, 2], quartiles), under(heat('South', [3, 4]))], shareColor)).not.toThrow();
    expect(layingPanels([heat('North', [1, 2], quartiles)])).toThrow('but the values have only 2 distinct values');
  });

  it('leave panels without values as they are', () => {
    expect(texts(figure([heat('North', [0, 10]), under(linePanel('Rain'))], shareColor))).toEqual(['Rain', '0', '10']);
  });

  it('show one swatch for a missing value, whichever panels miss one', () => {
    expect(texts(figure([heat('North', [0, null]), under(heat('South', [10, null]))], shareColor))).toEqual(['0', '10', 'no value']);
  });

  it('stay in the legend with the missing values of a panel that keeps its names out', () => {
    const quiet: PanelSpec = { legend: 'none', ...heat('South', [1000, null], { title: 'South' }) };

    expect(texts(figure([heat('North', [10, 20], { title: 'North' }), under(quiet)]))).toEqual(['North', '10', '20', 'South', '0', '1,000', 'no value']);
  });

  it('need no titles in a figure without a legend', () => {
    expect(layingPanels([heat('North', [0, 10]), under(heat('South', [0, 40]))], { legend: 'none' })).not.toThrow();
  });
});

/** Panels, the second under the first, and the error a figure of them throws. */
const refused: [what: string, first: PanelSpec, second: PanelSpec, options: object, path: string, problem: string][] = [
  ['two scales, one without a title', heat('N', [0, 1], { title: 'North' }), heat('S', [0, 2]), {}, 'panels[1].colorAxis.title',
    'is missing: the legend shows 2 colour scales, so give each a title, or share one scale with share.color'],
  ['two scales without titles, one of a panel that keeps its names out', heat('N', [10, 20]), { legend: 'none', ...heat('S', [1000, 2000]) }, {}, 'panels[0].colorAxis.title',
    'is missing: the legend shows 2 colour scales, so give each a title, or share one scale with share.color'],
  ['shared options that differ', heat('N', [0, 1], { max: 5 }), heat('S', [0, 2], { max: 6 }), shareColor, 'panels[1].colorAxis.max', 'is 6, but panels[0].colorAxis.max is 5: they share one scale'],
  ['shared schemes that differ', heat('N', [0, 1], { scheme: 'viridis' }), heat('S', [0, 2], { stops: ['#fff', '#000'] }), shareColor, 'panels[0].colorAxis',
    'cannot combine scheme and stops, with panels[1].colorAxis.stops'],
  ['values past a shared end', heat('N', [0, 1], { max: 5 }), heat('S', [0, 9]), shareColor, 'panels[0].colorAxis.max', 'is 5, but the data reach 9'],
  ['values that need other scales', heat('N', [0, 1]), horizon('H'), shareColor,
    'panels[1].series[0]', 'cannot share the colour axis of panels[0].series[0]: their values need different scales'],
  ['a shared scale that horizons cannot take', horizon('A'), { ...horizon('B'), colorAxis: { type: 'linear', scale: 'sequential' } }, shareColor, 'panels[1].colorAxis.scale',
    'must be quantize on a horizon chart, got sequential'],
  ['classes that do not suit the layers of another panel', { ...horizon('A', 2), colorAxis: { type: 'linear', scale: 'quantize', classes: 4 } }, horizon('B', 3), shareColor, 'panels[0].colorAxis.classes',
    'must be 6, twice panels[1].series[0].layers, got 4'],
  ['a colour axis with nothing to colour', heat('N', [0, 1]), { ...linePanel('A'), colorAxis: { type: 'linear', max: 5 } }, shareColor, 'panels[1].colorAxis',
    'needs a series coloured by value: heatmap, polarHeatmap, calendar, horizon, contour without a color, raster, surface without a color'],
  ['a break that the format of another panel cannot write', heat('N', [0.3, 0.7], { format: { decimals: 1 } }), heat('S', [0.3, 0.7], { scale: 'threshold', breaks: [0.55] }), shareColor, 'panels[1].colorAxis.breaks[0]',
    'is 0.55, which panels[0].colorAxis.format.decimals 1 writes as 0.6: give a value it writes exactly, or more decimals'],
  ['a colour axis of null', heat('N', [0, 1]), { ...heat('S', [0, 2]), colorAxis: null as unknown as undefined }, shareColor, 'panels[1].colorAxis', 'must be an object, got null'],
  ['a mistake in one colour axis', heat('N', [0, 1]), heat('S', [0, 2], { classes: 1 }), shareColor, 'panels[1].colorAxis.classes', 'must be an integer from 2 to 12, got 1'],
  ['a title without room beside its scale', linePanel('A'), heat('N', [0, 1], { title: 'North' }), { width: 280, legend: 'right' }, 'panels[1].colorAxis.title', 'does not fit even cut short: there are 6 units for it'],
  ['a shared title without room, where the spec gives it', heat('N', [0, 1]), heat('S', [0, 1], { title: 'Visits' }), { ...shareColor, width: 280, legend: 'right' }, 'panels[1].colorAxis.title',
    'does not fit even cut short: there are 6 units for it, in panels[0]'],
];

describe('a figure', () => {
  it.each(refused)('refuses %s', (_, first, second, options, path, problem) => {
    expect(layingPanels([first, under(second)], options)).toThrow(new InvalidChartError(path, problem));
  });
});
