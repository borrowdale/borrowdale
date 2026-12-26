import { describe, expect, it } from 'vitest';
import type { ChartLayout, DrawingPanelSpec, InsetSpec, LayoutPanelsOptions, PanelDrawing, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart, layoutPanels, toSvgChart } from '@borrowdale/charts';
import { handFont } from '../../text/test/support/hand-font.js';
import { placedAs, texts } from './support/layout.js';
import { askedOf, barPanel, drawnAs, figure, groupsOf, headTexts, layingPanels, linear, linePanel, nothing, pie, plotAt, strokesOf, type Drawings } from './support/panels.js';

const tea: DrawingPanelSpec = { drawing: 'tea' };
const milk: DrawingPanelSpec = { drawing: 'milk', column: 1 };
/** Bars whose names, ticks and title take room on the left and below. */
const bars: PanelSpec = { column: 1, axes: { x: linear({ title: 'Years' }), y: { type: 'band', categories: ['Lithuania', 'Latvia'] } }, series: [{ type: 'bar', name: 'B', data: [3, 5] }] };

const teas: Drawings = { tea: drawnAs(pie) };
/** An inset on a corner of its panel, whatever it covers. */
const half = { right: 0.5, bottom: 0.5, covered: 'hide' } as const;
/** A finished drawing that is a figure of two charts itself. */
const twoLines: PanelDrawing = (box) => layoutPanels({ ...box, panels: [linePanel('A'), { column: 1, ...linePanel('B') }] });

describe('a finished drawing in a panel', () => {
  it('is drawn as its function draws it, in the size it is asked for', () => {
    const [box] = askedOf([tea], ['tea']);
    const [group] = groupsOf(figure([tea], {}, teas));

    expect(box).toEqual({ width: 600, height: 400, fontSize: 12, seed: expect.any(Number) as number });
    expect(group).toEqual({ kind: 'group', x: 0, y: 0, nodes: layoutChart({ legend: 'none', ...pie, ...box! }).nodes });
  });

  // Inside the padding of 8 units that every chart and map keeps at its edges.
  it('starts and ends where the plots of its row do', () => {
    const panels = [tea, bars];
    const layout = figure(panels, {}, teas);
    const { top, bottom } = plotAt(layout, 1);
    const [group] = groupsOf(layout);

    expect(group!.y + 8).toBeCloseTo(top, 1);
    expect(group!.y + askedOf(panels, ['tea'])[0]!.height - 8).toBeCloseTo(bottom, 1);
    // The labels under the bars take room that the drawing keeps free too.
    expect(bottom).toBeLessThan(370);
  });

  it('starts and ends where the plots of its column do', () => {
    const panels = [tea, { ...bars, column: 0, row: 1 }];
    const layout = figure(panels, {}, teas);
    const { left, right } = plotAt(layout, 1);
    const [group] = groupsOf(layout);

    expect(group!.x + 8).toBeCloseTo(left, 1);
    expect(group!.x + askedOf(panels, ['tea'])[0]!.width - 8).toBeCloseTo(right, 1);
    expect(left).toBeGreaterThan(40);
  });

  it('has its title over its middle, beside those of other panels', () => {
    const panels = [{ ...tea, title: 'Share' }, { ...bars, title: 'Bars' }];
    const layout = figure(panels, {}, teas);
    const [group] = groupsOf(layout);
    const [title] = placedAs(layout, 'Share');
    const [box] = askedOf(panels, ['tea']);

    expect(title!.at[1]).toBe(placedAs(layout, 'Bars')[0]!.at[1]);
    expect(title!.at[0]).toBeCloseTo(group!.x + box!.width / 2, 1);
  });

  it('has its title cut short to its width', () => {
    const layout = figure([{ ...tea, title: 'Tea and milk, as shares of all the cups that were ever drunk here' }, { column: 1, ...linePanel('A') }, { column: 2, ...linePanel('B') }], {}, teas);

    expect(texts(layout)).toContainEqual(expect.stringMatching(/^Tea and milk.*…$/));
  });

  it('gives the figure its labels and the characters that its font lacks, so that the fonts of an SVG hold them', () => {
    const layout = figure([tea, { column: 1, ...linePanel('A') }], {}, { tea: drawnAs({ ...pie, title: 'Tea ☃' }) });

    expect(layout.labels).toContain('Tea ☃');
    expect(layout.missing).toEqual(['☃']);
  });

  it('gets the font size of the figure, and strokes of its own in every place', () => {
    const [first, second] = askedOf([tea, milk], ['tea', 'milk'], { fontSize: 15 });
    const [other] = askedOf([tea], ['tea'], { seed: 2 });

    expect([first!.fontSize, second!.fontSize]).toEqual([15, 15]);
    expect(new Set([first!.seed, second!.seed, other!.seed]).size).toBe(3);
  });

  it('gets strokes of its own in each inset, of every panel', () => {
    const asked = askedOf([{ ...linePanel('A'), insets: [{ ...tea, ...half }, { drawing: 'milk', ...half }] }, { column: 1, ...linePanel('B'), insets: [{ drawing: 'juice', ...half }] }], ['tea', 'milk', 'juice']);

    expect(new Set(asked.map(({ seed }) => seed)).size).toBe(3);
  });

  // A seed that is made longer by the place of a panel would be past what a chart takes.
  it('gets a seed that a chart takes, however long that of the figure is', () => {
    expect(layingPanels([tea, milk], { seed: 's'.repeat(100) }, { ...teas, milk: drawnAs(pie) })).not.toThrow();
  });

  it('is asked for once, whatever the rounds that the grid takes', () => {
    expect(askedOf([tea, bars, { row: 1, columnSpan: 2, ...linePanel('A') }], ['tea'])).toHaveLength(1);
  });

  it('takes no colour from the charts beside it, and is not in their legend', () => {
    const [, first, second] = strokesOf(figure([tea, { column: 1, ...linePanel('A') }, { column: 2, ...linePanel('B') }], {}, teas));
    const [alone, other] = strokesOf(figure([linePanel('A'), { column: 1, ...linePanel('B') }]));
    const layout = figure([tea, { column: 1, ...linePanel('A') }], { legend: 'top' }, teas);

    expect([first, second]).toEqual([alone, other]);
    expect(headTexts(layout)).toEqual(['A']);
  });

  it('stands between panels that share an axis', () => {
    const layout = figure([linePanel('A'), { ...tea, row: 1 }, { row: 2, ...linePanel('B') }], { share: { x: 'all' } }, teas);

    expect(plotAt(layout, 2).xs).toEqual(plotAt(layout, 0).xs);
  });

  it('can be a figure of several charts itself', () => {
    const [box] = askedOf([tea, bars], ['tea']);
    const layout = figure([tea, bars], {}, { tea: twoLines });

    expect(groupsOf(layout)[0]!.nodes).toEqual(twoLines(box!).nodes);
    // The drawing, its two charts, and the bars beside it.
    expect(toSvgChart(layout).match(/<g transform="translate\(/g)).toHaveLength(4);
  });
});

const wrongAxis = drawnAs({ axes: { x: linear({ step: -1 }), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: [[0, 0], [1, 1]] }] });
const labelledAxes = drawnAs({ axes: { x: linear(), y: linear({ title: 'Height' }) }, series: [{ type: 'xyLine', name: 'A', data: [[0, 0], [1, 1]] }] });

/** A drawing that keeps a size of its own, whatever it is asked for. */
const sized = (width: number, height: number): PanelDrawing => () => layoutChart({ width, height, ...pie });
const inAnotherFont: PanelDrawing = (box) => layoutChart({ ...pie, ...box }, { font: handFont });
const failing = (error: Error): PanelDrawing => () => {
  throw error;
};

/** A function that returns something else than a layout of the size it is asked for. */
const giving = (given: object | undefined): PanelDrawing => () => given as ChartLayout;
const noLayouts = [
  { what: 'nothing', given: undefined, got: 'undefined' },
  { what: 'a promise', given: Promise.resolve(nothing({ width: 600, height: 400, fontSize: 12, seed: 1 })), got: 'an object' },
  { what: 'a layout without nodes', given: { width: 600, height: 400, family: 'Excalifont', labels: [], missing: [] }, got: 'an object' },
  { what: 'a layout without labels', given: { width: 600, height: 400, family: 'Excalifont', nodes: [], missing: [] }, got: 'an object' },
  { what: 'a layout without the characters its font lacks', given: { width: 600, height: 400, family: 'Excalifont', nodes: [], labels: [] }, got: 'an object' },
];
const layingWith = (drawings: unknown) => () => layoutPanels({ width: 600, height: 400, panels: [tea] }, { drawings } as LayoutPanelsOptions);

// Each fails the typecheck of the tests if the types let a chart's field stand beside a drawing.
// @ts-expect-error: a drawing brings its own series.
const SERIES_BESIDE: PanelsSpec['panels'][number] = { drawing: 'tea', ...pie };
// @ts-expect-error: and its own legend.
const LEGEND_BESIDE: InsetSpec = { drawing: 'tea', legend: 'none' };

const mistakes: { what: string; panels: unknown[]; drawings?: Drawings; path: string; problem: string }[] = [
  { what: 'a name that the caller does not have', panels: [{ drawing: 'coffee' }], drawings: teas, path: 'panels[0].drawing', problem: 'is "coffee", which is not in the drawings that layoutPanels was given' },
  { what: 'a name when the caller has no drawings', panels: [tea], path: 'panels[0].drawing', problem: 'is "tea", which is not in the drawings that layoutPanels was given' },
  { what: 'a drawing in two places', panels: [tea, { ...tea, column: 1 }], drawings: teas, path: 'panels[1].drawing', problem: 'is "tea", as panels[0].drawing is: each drawing stands in one place' },
  { what: 'a name in an inset that the caller does not have', panels: [{ ...linePanel('A'), insets: [{ ...half, drawing: 'coffee' }] }], drawings: teas, path: 'panels[0].insets[0].drawing', problem: 'is "coffee", which is not in the drawings that layoutPanels was given' },
  { what: 'a drawing in a panel and in its inset', panels: [{ ...tea, insets: [{ ...half, ...tea }] }], drawings: teas, path: 'panels[0].insets[0].drawing', problem: 'is "tea", as panels[0].drawing is: each drawing stands in one place' },
  { what: 'a name that is no text', panels: [{ drawing: 7 }], path: 'panels[0].drawing', problem: 'must be a string of at most 100 characters, got 7' },
  { what: 'series beside a drawing', panels: [SERIES_BESIDE], drawings: teas, path: 'panels[0].series', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a legend beside a drawing in an inset', panels: [{ ...linePanel('A'), insets: [LEGEND_BESIDE] }], drawings: teas, path: 'panels[0].insets[0].legend', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a style beside a drawing', panels: [{ ...tea, style: {} }], drawings: teas, path: 'panels[0].style', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a mistake in the spec of the drawing', panels: [linePanel('A'), { ...tea, column: 1 }], drawings: { tea: wrongAxis }, path: 'panels[1].drawing', problem: 'is "tea", which cannot be drawn: axes.x.step must be a number above 0 and at most 1e15, got -1' },
];

describe('an error of a finished drawing', () => {
  it.each(mistakes)('names the place in the figure for $what', ({ panels, drawings, path, problem }) => {
    expect(layingPanels(panels, {}, drawings)).toThrow(new InvalidChartError(path, problem));
  });

  it('says of a drawing without room which size it was asked for', () => {
    expect(layingPanels([tea], { width: 50, height: 50 }, { tea: labelledAxes })).toThrow(
      new InvalidChartError('panels[0].drawing', 'is "tea", which cannot be drawn: a 50 × 50 chart leaves no room for the plot after its title, legend and labels'));
  });

  it('is a plain one for a layout of another size, which cannot be scaled', () => {
    expect(layingPanels([tea], {}, { tea: sized(300, 400) })).toThrow(new Error('The drawing "tea" must be 600 × 400 units, as it is asked for, got 300 × 400'));
    expect(layingPanels([tea], {}, { tea: sized(600, 200) })).toThrow(new Error('The drawing "tea" must be 600 × 400 units, as it is asked for, got 600 × 200'));
  });

  it('is a plain one for a layout in another font', () => {
    expect(layingPanels([tea], {}, { tea: inAnotherFont })).toThrow(/^The drawing "tea" must be in the font of the figure, "Excalifont", got "/);
  });

  it.each(noLayouts)('is a plain one for a function that returns $what', ({ given, got }) => {
    expect(layingPanels([tea], {}, { tea: giving(given) })).toThrow(new Error(`The function of the drawing "tea" must return a layout, as layoutChart and layoutMap do, got ${got}`));
  });

  it('is a plain one for drawings that are no Map', () => {
    expect(layingWith({ tea: drawnAs(pie) })).toThrow(new Error('The option drawings must be a Map of functions by name, got an object'));
  });

  it('is a plain one for a drawing that is no function, such as a layout', () => {
    expect(layingWith(new Map([['tea', nothing({ width: 600, height: 400, fontSize: 12, seed: 1 })]]))).toThrow(new Error('The drawing "tea" must be a function that returns a layout, got an object'));
  });

  it('is that of the caller where the caller fails', () => {
    expect(layingPanels([tea], {}, { tea: failing(new RangeError('no map today')) })).toThrow(new RangeError('no map today'));
  });

  it('comes from the spec before any drawing is asked for', () => {
    expect(layingPanels([tea, { column: 1, ...barPanel('A', ['a'], [1], { step: -1 }) }], {}, { tea: failing(new Error('asked')) })).toThrow(/^Invalid chart: panels\[1\]\.axes\.y\.step/);
  });
});
