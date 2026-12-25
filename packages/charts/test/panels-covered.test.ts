import { describe, expect, it } from 'vitest';
import type { Annotation, ChartLayout, InsetSpec, LayoutPanelsOptions, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart, layoutPanels } from '@borrowdale/charts';
import { visibleIn } from '../src/covered.js';
import type { ChartNode } from '../src/types.js';
import { charts } from './support/cases.js';
import { EXACT, linear } from './support/panels.js';

const ten = { min: 0, max: 10 };
const axes = { x: linear(ten), y: linear(ten) };
/** Points in a plot from 0 to 10 both ways. */
const points = (...data: [number, number][]): PanelSpec => ({ axes, series: [{ type: 'scatter', name: 'A', data }] });
/** A quarter of the plot, from 5 to 10 along x and along y. */
const topRight = { left: 0.5, right: 0, top: 0, bottom: 0.5 };
const pie: Pick<PanelSpec, 'series' | 'legend'> = { legend: 'none', series: [{ type: 'pie', name: 'P', data: [{ name: 'a', value: 1 }] }] };
/** A point far from the inset, and these annotations. */
const annotated = (...annotations: Annotation[]): PanelSpec => ({ ...points([1, 1]), annotations });

/** Lays out one panel, 400 by 400, with these insets. */
const laying = (panel: PanelsSpec['panels'][number], insets: InsetSpec[] = [{ ...topRight, ...pie }], options: LayoutPanelsOptions = {}) => (): ChartLayout =>
  layoutPanels({ width: 400, height: 400, style: EXACT, legend: 'none', panels: [{ ...panel, insets }] }, options);

/** Bars and a line whose drawn parts are what lies under an inset, not their values. */
const tall: PanelSpec = { axes: { x: { type: 'band', categories: ['a', 'b'] }, y: linear(ten) }, series: [{ type: 'bar', name: 'B', data: [1, 9] }] };
const crossing: PanelSpec = { axes, series: [{ type: 'xyLine', name: 'L', data: [[0, 8], [10, 8]] }] };
const under: PanelSpec = { axes, series: [{ type: 'xyArea', name: 'F', style: { fillStyle: 'solid', stroke: 'none' }, data: [[0, 0, 10], [10, 0, 10]] }] };
const labelled: PanelSpec = { axes, series: [{ type: 'scatter', name: 'A', dataLabels: true, data: [[4.9, 4.5]] }] } as unknown as PanelSpec;
/** A tree whose links and leaves run across the plot. */
const tree: PanelSpec = { series: [{ type: 'hierarchy', display: 'tree', name: 'T', data: { name: 'root', children: [{ name: 'low', value: 1 }, { name: 'high', value: 1 }] } }] };
/** A dial whose labels are hidden, with one band on its rim. */
const dial: PanelSpec = { axes: { angle: { type: 'linear', min: 0, max: 100, hidden: true, bands: [{ from: 60, to: 66, color: '#e03131' }] } }, series: [{ type: 'gauge', name: 'G', value: 10 }] };
/** A pie with a slice broken out into its parts, on its right. */
const brokenOut: PanelSpec = { series: [{ type: 'pie', name: 'Q', data: [{ name: 'x', value: 5 }, { name: 'y', value: 3 }], breakout: { slice: 'y', data: [{ name: 'p', value: 1 }, { name: 'q', value: 2 }] } }] };

const missed: { what: string; panel: PanelSpec; insets?: InsetSpec[]; problem: string }[] = [
  { what: 'one mark', panel: points([1, 1], [7, 7]), problem: 'covers the mark "A: 7, 7" of panels[0]' },
  { what: 'two marks', panel: points([6, 7], [1, 1], [7, 7]), problem: 'covers 2 marks of panels[0], such as "A: 6, 7"' },
  { what: 'several marks', panel: points([6, 7], [1, 1], [7, 7], [9, 6]), problem: 'covers 3 marks of panels[0], such as "A: 6, 7"' },
  { what: 'a line that has no point there', panel: crossing, problem: 'covers the mark "L" of panels[0]' },
  { what: 'a bar that ends there', panel: tall, problem: 'covers the mark "B, b: 9" of panels[0]' },
  { what: 'a fill whose edges are all elsewhere', panel: under, insets: [{ left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, ...pie }], problem: 'covers the mark "F" of panels[0]' },
  { what: 'an arrow', panel: annotated({ type: 'arrow', from: [1, 1], to: [7, 7] }), problem: 'covers annotations[0] of panels[0]' },
  { what: 'a region', panel: annotated({ type: 'label', at: [2, 2], text: 'Low' }, { type: 'region', from: [1, 1], to: [6, 6] }), problem: 'covers annotations[1] of panels[0]' },
  { what: 'an annotation that is text', panel: annotated({ type: 'label', at: [7, 7], text: 'Peak' }), problem: 'covers the label "Peak" of panels[0]' },
  { what: 'the label of a line across the plot', panel: annotated({ type: 'line', axis: 'y', value: 8, label: 'Target' }), problem: 'covers the label "Target" of panels[0]' },
  { what: 'a link of a tree', panel: tree, insets: [{ left: 0.45, right: 0.45, top: 0, bottom: 0, ...pie }], problem: 'covers the link to "low" of panels[0]' },
  { what: 'a band of a gauge', panel: dial, insets: [{ left: 0.674, right: 0.182, top: 0.161, bottom: 0.719, ...pie }], problem: 'covers axes.angle.bands[0] of panels[0]' },
  { what: 'the lines from a slice to its parts', panel: brokenOut, insets: [{ left: 0.62, right: 0.32, top: 0.25, bottom: 0.25, ...pie }], problem: 'covers the lines to the parts of "y" of panels[0]' },
  { what: 'the title of an inset before it', panel: points([9.5, 0.5]), insets: [{ left: 0, right: 0.4, top: 0.1, bottom: 0.4, title: 'Since 2010', ...pie }, { left: 0, right: 0.3, top: 0, bottom: 0.82, ...pie }], problem: 'covers the label "Since 2010" of panels[0].insets[0]' },
  { what: 'a mark of an inset before it', panel: points([1, 1]), insets: [{ ...topRight, ...pie }, { left: 0.6, right: 0.1, top: 0.1, bottom: 0.6, ...pie }], problem: 'covers the mark "a: 1 (100.0%)" of panels[0].insets[0]' },
];

const PLACE = /^Invalid chart: (panels\[0\]\.insets\[\d\]) /;
const HINT = ': move it, or allow it with covered: "hide"';

describe('an inset', () => {
  it.each(missed)('may not cover $what unasked', ({ panel, insets, problem }) => {
    expect(laying(panel, insets)).toThrow(PLACE);
    expect(laying(panel, insets)).toThrow(`${problem}${HINT}`);
  });

  it.each(missed)('may cover $what where the spec says so', ({ panel, insets = [{ ...topRight, ...pie }] }) => {
    expect(laying(panel, insets.map((inset): InsetSpec => ({ ...inset, covered: 'hide' })))).not.toThrow();
  });

  it.each([
    { what: 'gridlines and axes', panel: points([1, 1]) },
    { what: 'a line across the plot', panel: annotated({ type: 'line', axis: 'y', value: 8 }) },
    { what: 'a band across the plot', panel: annotated({ type: 'band', axis: 'x', from: 6, to: 8 }) },
    { what: 'an empty corner beside marks that end at its edges', panel: points([4, 9], [9, 4]) },
  ])('may cover $what', ({ panel }) => {
    expect(laying(panel)).not.toThrow();
  });

  it('names itself, and the panel that it stands on', () => {
    expect(() => layoutPanels({ width: 800, height: 400, style: EXACT, panels: [points([1, 1]), { column: 1, ...points([1, 1], [7, 7]), insets: [{ left: 0, right: 0.6, top: 0, bottom: 0.6, ...pie }, { ...topRight, ...pie }] }] })).toThrow(
      new InvalidChartError('panels[1].insets[1]', `covers the mark "A: 7, 7" of panels[1]${HINT}`));
  });

  it('covers a mark by the width of its stroke alone', () => {
    const beside = (strokeWidth: number): PanelSpec => ({ axes, series: [{ type: 'xyLine', name: 'L', data: [[4.9, 0], [4.9, 10]], style: { strokeWidth } }] });

    expect(laying(beside(1))).not.toThrow();
    expect(laying(beside(30))).toThrow(`covers the mark "L" of panels[0]${HINT}`);
  });

  it('covers nothing that a mark leaves out', () => {
    expect(laying({ ...points([1, 1]), series: [{ type: 'xyLine', name: 'L', data: [[1, 1], [1, 9], [4, 9]] }] })).not.toThrow();
  });

  // Every region of a map is a mark, those without a value too, and a figure cannot tell which of them matter.
  it('may cover a finished drawing, unless the spec refuses it', () => {
    const drawings = new Map([['pie', (box: object) => layoutChart({ ...pie, width: 0, height: 0, ...box })]]);
    const whole = { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, ...points([1, 1]) };

    expect(laying({ drawing: 'pie' }, [whole], { drawings })).not.toThrow();
    expect(laying({ drawing: 'pie' }, [{ ...whole, covered: 'refuse' }], { drawings })).toThrow(`covers the mark "a: 1 (100.0%)" of panels[0]${HINT}`);
  });

  it('may not cover a chart that stands on a finished drawing', () => {
    const drawings = new Map([['pie', (box: object) => layoutChart({ ...pie, width: 0, height: 0, ...box })]]);

    expect(laying({ drawing: 'pie' }, [{ ...topRight, ...points([1, 1]) }, { ...topRight, ...pie }], { drawings })).toThrow(`covers the mark "A: 1, 1" of panels[0].insets[0]${HINT}`);
  });

  it('has a setting that is one of two', () => {
    expect(laying(points([1, 1]), [{ ...topRight, ...pie, covered: true } as unknown as InsetSpec])).toThrow(new InvalidChartError('panels[0].insets[0].covered', 'must be one of refuse, hide, got true'));
  });
});

const flat = { left: 0, right: 0, top: 0, bottom: 0 };
/** A figure of this chart alone, with an inset over the whole of its plot. */
const layingOver = ({ spec: { width, height, seed, fontSize, legend: _legend, title: _title, ...panel } }: (typeof charts)[number]) => () =>
  layoutPanels({ width, height, seed, fontSize, legend: 'none', panels: [{ ...panel, insets: [{ ...flat, ...pie }] }] });

describe('an inset over the whole plot', () => {
  it.each(charts)('is refused on $name', (chart) => {
    expect(layingOver(chart)).toThrow(/^Invalid chart: panels\[0\]\.insets\[0\] covers /);
  });
});

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
const path = (d: string, options: object = {}): ChartNode => ({ kind: 'sketch', sketch: { paths: [{ d, stroke: '#000', strokeWidth: 0, fill: 'none', ...options }] } } as unknown as ChartNode);
const mark = (...nodes: ChartNode[]): ChartNode => ({ kind: 'mark', title: 'M', nodes });
const filled = { stroke: 'none', fill: '#000' };
/** A square from 10 to 90 with a hole from 30 to 70. */
const ring = mark(path('M10 10 L90 10 L90 90 L10 90 Z M30 30 L70 30 L70 70 L30 70 Z', filled));
const image: ChartNode = { kind: 'image', asset: 'logo', x: 10, y: 10, width: 20, height: 20 };
const line = mark(path('M0 50 L100 50'));

/** Whether a box touches anything that these nodes show. */
const touched = (nodes: ChartNode[], place: ReturnType<typeof box>) => visibleIn(nodes, new Map()).some(({ touches }) => touches(place));

describe('what lies under a box', () => {
  it.each([
    { what: 'a line that runs through it', node: line, at: box(40, 40, 60, 60), found: true },
    { what: 'a line beside it', node: line, at: box(40, 51, 60, 60), found: false },
    { what: 'a line along its edge', node: line, at: box(40, 50, 60, 60), found: false },
    { what: 'a line that ends before it', node: line, at: box(101, 40, 120, 60), found: false },
    { what: 'a line that would run through it if it went on', node: mark(path('M0 50 L40 50 L100 100')), at: box(60, 40, 80, 60), found: false },
    { what: 'a slanted line whose extent alone reaches it', node: mark(path('M0 0 L100 100')), at: box(60, 10, 90, 40), found: false },
    { what: 'a curve that bulges into it', node: mark(path('M0 0 C0 80 100 80 100 0')), at: box(40, 59, 60, 70), found: true },
    { what: 'a curve on its way to the middle', node: mark(path('M0 0 C0 80 100 80 100 0')), at: box(20, 45, 30, 51), found: true },
    { what: 'a curve whose control points alone reach it', node: mark(path('M0 0 C0 80 100 80 100 0')), at: box(40, 61, 60, 80), found: false },
    { what: 'a fill around it', node: ring, at: box(12, 12, 28, 28), found: true },
    { what: 'the hole of a fill', node: ring, at: box(40, 40, 60, 60), found: false },
    { what: 'the edge of a hole', node: ring, at: box(60, 40, 80, 60), found: true },
    { what: 'the side that closes a fill', node: mark(path('M10 10 L90 10 L90 90 L10 90', filled)), at: box(0, 40, 18, 60), found: true },
    { what: 'an outline that leaves its last side open', node: mark(path('M10 10 L90 10 L90 90 L10 90')), at: box(0, 40, 18, 60), found: false },
    { what: 'a path that draws nothing', node: mark(path('M0 50 L100 50', { stroke: 'none' })), at: box(40, 40, 60, 60), found: false },
    { what: 'an image', node: image, at: box(25, 25, 50, 50), found: true },
    { what: 'an image beside it', node: image, at: box(30, 10, 50, 50), found: false },
    { what: 'a line outside a mark', node: path('M0 50 L100 50'), at: box(40, 40, 60, 60), found: false },
    { what: 'a mark that is moved into it', node: { kind: 'group', x: 100, y: 200, nodes: [line] } as ChartNode, at: box(140, 240, 160, 260), found: true },
    { what: 'a mark that is moved out of it', node: { kind: 'group', x: 100, y: 200, nodes: [line] } as ChartNode, at: box(40, 40, 60, 60), found: false },
    { what: 'the part of a mark that shows through a clip', node: { kind: 'clip', box: { x: 0, y: 0, width: 50, height: 100 }, nodes: [line] } as ChartNode, at: box(40, 40, 60, 60), found: true },
    { what: 'the part of a mark that a clip cuts away', node: { kind: 'clip', box: { x: 0, y: 0, width: 50, height: 100 }, nodes: [line] } as ChartNode, at: box(50, 40, 60, 60), found: false },
    { what: 'what a clip inside a mark cuts away', node: mark({ kind: 'clip', box: { x: 0, y: 0, width: 50, height: 100 }, nodes: [path('M0 50 L100 50')] }), at: box(60, 40, 80, 60), found: false },
  ])('finds $what: $found', ({ node, at, found }) => {
    expect(touched([node], at)).toBe(found);
  });

  it('is called by its tooltip, its asset or its text', () => {
    const label = layoutChart({ width: 100, height: 100, title: 'Title', ...pie }).nodes.find(({ kind }) => kind === 'text')!;

    expect(visibleIn([line, image, label], new Map([[image, 'annotations[0]']])).map(({ kind, name }) => [kind, name])).toEqual([['mark', 'M'], ['noted', 'annotations[0]'], ['label', 'Title']]);
    expect(visibleIn([image], new Map()).map(({ kind, name }) => [kind, name])).toEqual([['mark', 'logo']]);
  });
});
