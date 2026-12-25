import { describe, expect, it } from 'vitest';
import type { ChartLayout, ChartSpec, DrawingBox, DrawingPanelSpec, PanelDrawing, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart, layoutPanels, toSvgChart } from '@borrowdale/charts';
import { handFont } from '../../text/test/support/hand-font.js';
import { placedAs, texts } from './support/layout.js';
import { barPanel, EXACT, groupsOf, linear, linePanel, plotsOf, strokesOf } from './support/panels.js';

type Contents = Omit<ChartSpec, keyof DrawingBox>;

const pie: Contents = { legend: 'none', series: [{ type: 'pie', name: 'Share', data: [{ name: 'Tea', value: 3 }, { name: 'Milk', value: 1 }] }] };

/** A finished drawing of this chart in the box it is asked for. */
const drawnAs = (spec: Contents): PanelDrawing => (box) => layoutChart({ ...spec, ...box });

/** A figure of these panels, 600 by 400, with these finished drawings. */
const figureWith = (panels: PanelsSpec['panels'], drawings: Record<string, PanelDrawing>, options: Partial<PanelsSpec> = {}): ChartLayout =>
  layoutPanels({ width: 600, height: 400, style: EXACT, ...options, panels }, { drawings: new Map(Object.entries(drawings)) });
const layingWith = (panels: unknown[], drawings: Record<string, PanelDrawing> = {}, options: Partial<PanelsSpec> = {}) => () => figureWith(panels as PanelsSpec['panels'], drawings, options);
/** The plots of the charts in a figure whose first panel is a finished drawing. */
const plotsAfterFirst = (layout: ChartLayout) => plotsOf({ ...layout, nodes: groupsOf(layout).slice(1) });

/** What the figure asks of each drawing, in the order it does. */
const askedOf = (panels: PanelsSpec['panels'], names: string[], options: Partial<PanelsSpec> = {}): DrawingBox[] => {
  const asked: DrawingBox[] = [];
  figureWith(panels, Object.fromEntries(names.map((name) => [name, (box) => {
    asked.push(box);
    return layoutChart({ ...pie, ...box });
  }])), options);
  return asked;
};

const tea: DrawingPanelSpec = { drawing: 'tea' };
const milk: DrawingPanelSpec = { drawing: 'milk', column: 1 };
/** Bars whose names, ticks and title take room on the left and below. */
const bars: PanelSpec = { column: 1, axes: { x: linear({ title: 'Years' }), y: { type: 'band', categories: ['Lithuania', 'Latvia'] } }, series: [{ type: 'bar', name: 'B', data: [3, 5] }] };

describe('a finished drawing in a panel', () => {
  it('is drawn as its function draws it, in the size it is asked for', () => {
    const [box] = askedOf([tea], ['tea']);
    const [group] = groupsOf(figureWith([tea], { tea: drawnAs(pie) }));

    expect(box).toEqual({ width: 600, height: 400, fontSize: 12, seed: expect.any(Number) as number });
    expect(group).toEqual({ kind: 'group', x: 0, y: 0, nodes: layoutChart({ ...pie, ...box! }).nodes });
  });

  // Inside the padding of 8 units that every chart and map keeps at its edges.
  it('starts and ends where the plots of its row do', () => {
    const panels = [tea, bars];
    const layout = figureWith(panels, { tea: drawnAs(pie) });
    const [{ top, bottom }] = plotsAfterFirst(layout) as [ReturnType<typeof plotsOf>[number]];
    const [group] = groupsOf(layout);

    expect(group!.y + 8).toBeCloseTo(top, 1);
    expect(group!.y + askedOf(panels, ['tea'])[0]!.height - 8).toBeCloseTo(bottom, 1);
    // The labels under the bars take room that the drawing keeps free too.
    expect(bottom).toBeLessThan(370);
  });

  it('starts and ends where the plots of its column do', () => {
    const panels = [tea, { ...bars, column: 0, row: 1 }];
    const layout = figureWith(panels, { tea: drawnAs(pie) });
    const [{ left, right }] = plotsAfterFirst(layout) as [ReturnType<typeof plotsOf>[number]];
    const [group] = groupsOf(layout);

    expect(group!.x + 8).toBeCloseTo(left, 1);
    expect(group!.x + askedOf(panels, ['tea'])[0]!.width - 8).toBeCloseTo(right, 1);
    expect(left).toBeGreaterThan(40);
  });

  it('has its title over its middle, beside those of other panels', () => {
    const layout = figureWith([{ ...tea, title: 'Share' }, { ...bars, title: 'Bars' }], { tea: drawnAs(pie) });
    const [group] = groupsOf(layout);
    const [title] = placedAs(layout, 'Share');
    const [box] = askedOf([{ ...tea, title: 'Share' }, { ...bars, title: 'Bars' }], ['tea']);

    expect(title!.at[1]).toBe(placedAs(layout, 'Bars')[0]!.at[1]);
    expect(title!.at[0]).toBeCloseTo(group!.x + box!.width / 2, 1);
  });

  it('has its title cut short to its width', () => {
    const layout = figureWith([{ ...tea, title: 'Tea and milk, as shares of all the cups that were ever drunk here' }, { column: 1, ...linePanel('A') }, { column: 2, ...linePanel('B') }], { tea: drawnAs(pie) });

    expect(texts(layout)).toContainEqual(expect.stringMatching(/^Tea and milk.*…$/));
  });

  it('gives the figure its labels and the characters that its font lacks, so that the fonts of an SVG hold them', () => {
    const layout = figureWith([tea, { column: 1, ...linePanel('A') }], { tea: drawnAs({ ...pie, title: 'Tea ☃' }) });

    expect(layout.labels).toContain('Tea ☃');
    expect(layout.missing).toEqual(['☃']);
  });

  it('gets the font size of the figure, and strokes of its own in every place', () => {
    const [first, second] = askedOf([tea, milk], ['tea', 'milk'], { fontSize: 15 });
    const [other] = askedOf([tea], ['tea'], { seed: 2 });

    expect([first!.fontSize, second!.fontSize]).toEqual([15, 15]);
    expect(new Set([first!.seed, second!.seed, other!.seed]).size).toBe(3);
  });

  // A seed that is made longer by the place of a panel would be past what a chart takes.
  it('gets a seed that a chart takes, however long that of the figure is', () => {
    expect(() => figureWith([tea, milk], { tea: drawnAs(pie), milk: drawnAs(pie) }, { seed: 's'.repeat(100) })).not.toThrow();
  });

  it('is asked for once, whatever the rounds that the grid takes', () => {
    expect(askedOf([tea, bars, { row: 1, columnSpan: 2, ...linePanel('A') }], ['tea'])).toHaveLength(1);
  });

  it('takes no colour from the charts beside it, and is not in their legend', () => {
    const [, first, second] = strokesOf(figureWith([tea, { column: 1, ...linePanel('A') }, { column: 2, ...linePanel('B') }], { tea: drawnAs(pie) }));
    const [alone, other] = strokesOf(figureWith([linePanel('A'), { column: 1, ...linePanel('B') }], {}));
    const layout = figureWith([tea, { column: 1, ...linePanel('A') }], { tea: drawnAs(pie) }, { legend: 'top' });

    expect([first, second]).toEqual([alone, other]);
    expect(texts({ ...layout, nodes: layout.nodes.filter(({ kind }) => kind !== 'group') })).toEqual(['A']);
  });

  it('stands between panels that share an axis', () => {
    const layout = figureWith([linePanel('A'), { ...tea, row: 1 }, { row: 2, ...linePanel('B') }], { tea: drawnAs(pie) }, { share: { x: 'all' } });
    const [first, , last] = groupsOf(layout);

    expect(plotsOf({ ...layout, nodes: [last!] })[0]!.xs).toEqual(plotsOf({ ...layout, nodes: [first!] })[0]!.xs);
  });

  it('can be a figure of several charts itself', () => {
    const inner: PanelDrawing = (box) => layoutPanels({ ...box, panels: [linePanel('A'), { column: 1, ...linePanel('B') }] });

    expect(toSvgChart(figureWith([tea, bars], { tea: inner }))).toContain('<svg');
  });
});

const wrongAxis = drawnAs({ axes: { x: linear({ step: -1 }), y: linear() }, series: [{ type: 'xyLine', name: 'A', data: [[0, 0], [1, 1]] }] });
const labelledAxes = drawnAs({ axes: { x: linear(), y: linear({ title: 'Height' }) }, series: [{ type: 'xyLine', name: 'A', data: [[0, 0], [1, 1]] }] });

const mistakes: { what: string; panels: unknown[]; drawings?: Record<string, PanelDrawing>; path: string; problem: string }[] = [
  { what: 'a name that the caller does not have', panels: [{ drawing: 'coffee' }], drawings: { tea: drawnAs(pie) }, path: 'panels[0].drawing', problem: 'is "coffee", which is not in the drawings that layoutPanels was given' },
  { what: 'a name when the caller has no drawings', panels: [tea], path: 'panels[0].drawing', problem: 'is "tea", which is not in the drawings that layoutPanels was given' },
  { what: 'a drawing in two places', panels: [tea, { ...tea, column: 1 }], drawings: { tea: drawnAs(pie) }, path: 'panels[1].drawing', problem: 'is "tea", as panels[0].drawing is: each drawing stands in one place' },
  { what: 'a name that is no text', panels: [{ drawing: 7 }], path: 'panels[0].drawing', problem: 'must be a string of at most 100 characters, got 7' },
  { what: 'series beside a drawing', panels: [{ ...tea, ...pie }], drawings: { tea: drawnAs(pie) }, path: 'panels[0].series', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a legend beside a drawing', panels: [{ ...tea, legend: 'none' }], drawings: { tea: drawnAs(pie) }, path: 'panels[0].legend', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a style beside a drawing', panels: [{ ...tea, style: {} }], drawings: { tea: drawnAs(pie) }, path: 'panels[0].style', problem: 'is not allowed beside drawing: a finished drawing brings its own' },
  { what: 'a mistake in the spec of the drawing', panels: [linePanel('A'), { ...tea, column: 1 }], drawings: { tea: wrongAxis }, path: 'panels[1].drawing', problem: 'is "tea", which cannot be drawn: axes.x.step must be a number above 0 and at most 1e15, got -1' },
];

describe('an error of a finished drawing', () => {
  it.each(mistakes)('names the place in the figure for $what', ({ panels, drawings, path, problem }) => {
    expect(layingWith(panels, drawings)).toThrow(new InvalidChartError(path, problem));
  });

  it('says of a drawing without room which size it was asked for', () => {
    expect(layingWith([tea], { tea: labelledAxes }, { width: 50, height: 50 })).toThrow(
      new InvalidChartError('panels[0].drawing', 'is "tea", which cannot be drawn: a 50 × 50 chart leaves no room for the plot after its title, legend and labels'));
  });

  it('is a plain one for a layout of another size, which cannot be scaled', () => {
    expect(layingWith([tea], { tea: () => layoutChart({ width: 300, height: 400, ...pie }) })).toThrow(new Error('The drawing "tea" must be 600 × 400 units, as it is asked for, got 300 × 400'));
    expect(layingWith([tea], { tea: () => layoutChart({ width: 600, height: 200, ...pie }) })).toThrow(new Error('The drawing "tea" must be 600 × 400 units, as it is asked for, got 600 × 200'));
  });

  it('is a plain one for a layout in another font', () => {
    expect(layingWith([tea], { tea: (box) => layoutChart({ ...pie, ...box }, { font: handFont }) })).toThrow(/^The drawing "tea" must be in the font of the figure, "Excalifont", got "/);
  });

  it('is that of the caller where the caller fails', () => {
    expect(layingWith([tea], { tea: () => { throw new RangeError('no map today'); } })).toThrow(new RangeError('no map today'));
  });

  it('comes from the spec before any drawing is asked for', () => {
    expect(layingWith([tea, { column: 1, ...barPanel('A', ['a'], [1], { step: -1 }) }], { tea: () => { throw new Error('asked'); } })).toThrow(/^Invalid chart: panels\[1\]\.axes\.y\.step/);
  });
});
