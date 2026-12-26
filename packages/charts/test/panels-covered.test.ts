import { describe, expect, it } from 'vitest';
import type { Annotation, InsetSpec, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { InvalidChartError, layoutChart } from '@borrowdale/charts';
import { visibleIn } from '../src/covered.js';
import { Steps } from '../src/drawing.js';
import type { ChartNode } from '../src/types.js';
import { drawnAs, layingPanels, linear, pie, type Drawings } from './support/panels.js';

const ten = { min: 0, max: 10 };
const axes = { x: linear(ten), y: linear(ten) };
/** Points in a plot from 0 to 10 both ways. */
const points = (...data: [number, number][]): PanelSpec => ({ axes, series: [{ type: 'scatter', name: 'A', data }] });
/** A quarter of the plot, from 5 to 10 along x and along y. */
const topRight = { left: 0.5, right: 0, top: 0, bottom: 0.5 };
/** A point far from the inset, and these annotations. */
const annotated = (...annotations: Annotation[]): PanelSpec => ({ ...points([1, 1]), annotations });

/** One inset over that quarter. */
const quarter: InsetSpec[] = [{ ...topRight, ...pie }];
/** Lays out one panel, 400 by 400, with these insets. */
const laying = (panel: PanelsSpec['panels'][number], insets = quarter, drawings: Drawings = {}) =>
  layingPanels([{ ...panel, insets }], { width: 400, height: 400, legend: 'none' }, drawings);
/** These insets, each free to hide what it covers. */
const hiding = (insets: InsetSpec[]) => insets.map((inset): InsetSpec => ({ ...inset, covered: 'hide' }));

/** Bars, a line and an area that reach under an inset, though none of their values lies there. */
const tall: PanelSpec = { axes: { x: { type: 'band', categories: ['a', 'b'] }, y: linear(ten) }, series: [{ type: 'bar', name: 'B', data: [1, 9] }] };
const crossing: PanelSpec = { axes, series: [{ type: 'xyLine', name: 'L', data: [[0, 8], [10, 8]] }] };
const under: PanelSpec = { axes, series: [{ type: 'xyArea', name: 'F', style: { fillStyle: 'solid', stroke: 'none' }, data: [[0, 0, 10], [10, 0, 10]] }] };
/** A point under the inset's corner, so that its data label alone can reach the inset. */
const labelled = (dataLabels: boolean): PanelSpec => ({ axes, series: [{ type: 'scatter', name: 'A', dataLabels, data: [[4.9, 4.8]] }] });
/** One cell as a solid circle: with its usual wobble it is filled from two outlines, one in the other. */
const circle: PanelSpec = { axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'band', categories: ['b'] } }, series: [{ type: 'heatmap', display: 'circle', name: 'H', data: [['a', 'b', 1]] }] };
/** An upright line just beside the inset. */
const upright = (strokeWidth: number): PanelSpec => ({ axes, series: [{ type: 'xyLine', name: 'L', data: [[4.9, 0], [4.9, 10]], style: { strokeWidth } }] });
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
  { what: 'a data label', panel: labelled(true), problem: 'covers the mark "A: 4.9, 4.8" of panels[0]' },
  { what: 'a line that has no point there', panel: crossing, problem: 'covers the mark "L" of panels[0]' },
  { what: 'a bar that ends there', panel: tall, problem: 'covers the mark "B, b: 9" of panels[0]' },
  { what: 'a fill whose edges are all elsewhere', panel: under, insets: [{ left: 0.4, right: 0.4, top: 0.4, bottom: 0.4, ...pie }], problem: 'covers the mark "F" of panels[0]' },
  { what: 'an arrow', panel: annotated({ type: 'arrow', from: [1, 1], to: [7, 7] }), problem: 'covers annotations[0] of panels[0]' },
  { what: 'the head of an arrow, beside its line', panel: annotated({ type: 'arrow', from: [4.95, 1], to: [4.95, 8] }), problem: 'covers annotations[0] of panels[0]' },
  { what: 'a region', panel: annotated({ type: 'label', at: [2, 2], text: 'Low' }, { type: 'region', from: [1, 1], to: [6, 6] }), problem: 'covers annotations[1] of panels[0]' },
  { what: 'an annotation that is text', panel: annotated({ type: 'label', at: [7, 7], text: 'Peak' }), problem: 'covers the label "Peak" of panels[0]' },
  { what: 'the label of a line across the plot', panel: annotated({ type: 'line', axis: 'y', value: 8, label: 'Target' }), problem: 'covers the label "Target" of panels[0]' },
  { what: 'a link of a tree', panel: tree, insets: [{ left: 0.45, right: 0.45, top: 0, bottom: 0, ...pie }], problem: 'covers the link to "low" of panels[0]' },
  { what: 'a band of a gauge', panel: dial, insets: [{ left: 0.674, right: 0.182, top: 0.161, bottom: 0.719, ...pie }], problem: 'covers axes.angle.bands[0] of panels[0]' },
  { what: 'the lines from a slice to its parts', panel: brokenOut, insets: [{ left: 0.62, right: 0.32, top: 0.25, bottom: 0.25, ...pie }], problem: 'covers the lines to the parts of "y" of panels[0]' },
  { what: 'the title of an inset before it', panel: points([9.5, 0.5]), insets: [{ left: 0, right: 0.4, top: 0.1, bottom: 0.4, title: 'Since 2010', ...pie }, { left: 0, right: 0.3, top: 0, bottom: 0.82, ...pie }], problem: 'covers the label "Since 2010" of panels[0].insets[0]' },
  { what: 'a mark of an inset before it', panel: points([1, 1]), insets: [{ ...topRight, ...pie }, { left: 0.6, right: 0.1, top: 0.1, bottom: 0.6, ...pie }], problem: 'covers 2 marks of panels[0].insets[0], such as "Tea: 3 (75.0%)"' },
];

const pies: Drawings = { pie: drawnAs(pie) };
/** A chart over the middle of what it stands on. */
const over: InsetSpec = { left: 0.3, right: 0.3, top: 0.3, bottom: 0.3, ...points([1, 1]) };

const HINT = ': move it, or allow it with covered: "hide"';

describe('an inset', () => {
  // Of several, the last is the one that covers it.
  it.each(missed)('may not cover $what unasked', ({ panel, insets = quarter, problem }) => {
    expect(laying(panel, insets)).toThrow(new InvalidChartError(`panels[0].insets[${insets.length - 1}]`, `${problem}${HINT}`));
  });

  it.each(missed)('may cover $what where the spec says so', ({ panel, insets = quarter }) => {
    expect(laying(panel, hiding(insets))).not.toThrow();
  });

  it.each([
    { what: 'gridlines and axes', panel: points([1, 1]) },
    { what: 'a line across the plot', panel: annotated({ type: 'line', axis: 'y', value: 8 }) },
    { what: 'a band across the plot', panel: annotated({ type: 'band', axis: 'x', from: 6, to: 8 }) },
    { what: 'an annotation without any text', panel: annotated({ type: 'label', at: [7, 7], text: '' }) },
    { what: 'an empty corner beside a mark without a data label', panel: labelled(false) },
    { what: 'an empty corner beside marks that end at its edges', panel: points([4, 9], [9, 4]) },
  ])('may cover $what', ({ panel }) => {
    expect(laying(panel)).not.toThrow();
  });

  it('names itself, and the panel that it stands on', () => {
    const insets = [{ left: 0, right: 0.6, top: 0, bottom: 0.6, ...pie }, ...quarter];

    expect(layingPanels([points([1, 1]), { column: 1, ...points([1, 1], [7, 7]), insets }], { width: 800 })).toThrow(
      new InvalidChartError('panels[1].insets[1]', `covers the mark "A: 7, 7" of panels[1]${HINT}`));
  });

  it('may cover a finished drawing that is an inset too', () => {
    expect(laying(points([1, 1]), [{ ...topRight, drawing: 'pie' }, { left: 0.6, right: 0.1, top: 0.1, bottom: 0.6, ...pie }], pies)).not.toThrow();
  });

  // The strokes of the first reach far past its plate, where they are cut off.
  it('may stand beside another inset, whatever the strokes of that', () => {
    const wide: InsetSpec = { left: 0.6, right: 0, top: 0, bottom: 0.6, ...pie, style: { strokeWidth: 100 } };

    expect(laying(points([1, 1]), [wide, { left: 0.2, right: 0.42, top: 0, bottom: 0.6, ...pie }])).not.toThrow();
    expect(laying(points([1, 1]), [wide, { left: 0.2, right: 0.38, top: 0, bottom: 0.6, ...pie }])).toThrow(`covers 2 marks of panels[0].insets[0], such as "Tea: 3 (75.0%)"${HINT}`);
  });

  it('covers a mark by the width of its stroke alone', () => {
    expect(laying(upright(1))).not.toThrow();
    expect(laying(upright(30))).toThrow(`covers the mark "L" of panels[0]${HINT}`);
  });

  it('covers a solid circle from its inside, whether that is drawn with a wobble or not', () => {
    const panel = { ...circle, insets: [{ left: 0.45, right: 0.45, top: 0.45, bottom: 0.45, ...pie }] };
    const covering = new InvalidChartError('panels[0].insets[0]', `covers the mark "H, a, b: 1" of panels[0]${HINT}`);

    expect(layingPanels([panel], { style: {} })).toThrow(covering);
    expect(layingPanels([panel])).toThrow(covering);
  });

  it('covers nothing that a mark leaves out', () => {
    expect(laying({ ...points([1, 1]), series: [{ type: 'xyLine', name: 'L', data: [[1, 1], [1, 9], [4, 9]] }] })).not.toThrow();
  });

  // Every region of a map is a mark, those without a value too, and a figure cannot tell which of them matter.
  it('may cover a finished drawing, unless the spec refuses it', () => {
    expect(laying({ drawing: 'pie' }, [over], pies)).not.toThrow();
    expect(laying({ drawing: 'pie' }, [{ ...over, covered: 'refuse' }], pies)).toThrow(`covers 2 marks of panels[0], such as "Tea: 3 (75.0%)"${HINT}`);
  });

  it('may not cover a chart that stands on a finished drawing', () => {
    expect(laying({ drawing: 'pie' }, [{ ...topRight, ...points([1, 1]) }, ...quarter], pies)).toThrow(`covers the mark "A: 1, 1" of panels[0].insets[0]${HINT}`);
  });

  it('has a setting that is one of two', () => {
    expect(laying(points([1, 1]), [{ ...topRight, ...pie, covered: true } as unknown as InsetSpec])).toThrow(new InvalidChartError('panels[0].insets[0].covered', 'must be one of refuse, hide, got true'));
  });
});

const box = (left: number, top: number, right: number, bottom: number) => ({ left, top, right, bottom });
/** A path with a stroke 2 units wide, unless these options say otherwise. */
const path = (d: string, options: object = {}): ChartNode => ({ kind: 'sketch', sketch: { paths: [{ d, stroke: '#000', strokeWidth: 2, fill: 'none', ...options }] } } as unknown as ChartNode);
const mark = (...nodes: ChartNode[]): ChartNode => ({ kind: 'mark', title: 'M', nodes });
const ARCH = 'M0 0 C0 80 100 80 100 0';
const filled = { stroke: 'none', fill: '#000' };
const squares = 'M10 10 L90 10 L90 90 L10 90 Z M30 30 L70 30 L70 70 L30 70 Z';
/** A square from 10 to 90 with a hole from 30 to 70. */
const ring = mark(path(squares, { ...filled, fillRule: 'evenodd' }));
/** What lies under the line from (10, 10) to (90, 90). */
const triangle = mark(path('M10 10 L90 90 L10 90 Z', filled));
/** An arch closed by the line under it, filled. */
const hill = mark(path(`${ARCH} Z`, filled));
const image: ChartNode = { kind: 'image', asset: 'logo', x: 10, y: 10, width: 20, height: 20 };
const line = mark(path('M0 50 L100 50'));
/** An arch whose top is at (50, 60), and the same drawn with a stroke of a fifth of a unit. */
const [arch, thinArch] = [mark(path(ARCH)), mark(path(ARCH, { strokeWidth: 0.2 }))];
/** A line of 14,142 units across a square. */
const across = mark(path('M0 0 L10000 10000'));

const label = layoutChart({ width: 100, height: 100, title: 'Title', ...pie }).nodes.find(({ kind }) => kind === 'text')!;
/** What these nodes show, each by its kind and what it is called. */
const namesIn = (nodes: ChartNode[], noted = new Map<ChartNode, string>()) => visibleIn(nodes, noted, new Steps(100, 'steps')).map(({ kind, name }) => [kind, name]);

/** Whether a box touches anything that these nodes show, found in as many steps at most. */
const touched = (nodes: ChartNode[], place: ReturnType<typeof box>, most = 1000) => visibleIn(nodes, new Map(), new Steps(most, 'steps')).some(({ touches }) => touches(place));

describe('what lies under a box', () => {
  it.each([
    { what: 'a line that runs through it', node: line, at: box(40, 40, 60, 60), found: true },
    { what: 'a line whose edge is on its own', node: line, at: box(40, 51, 60, 60), found: false },
    { what: 'the edge of a line beside it', node: line, at: box(40, 50.9, 60, 60), found: true },
    { what: 'a line without any width', node: mark(path('M0 50 L100 50', { strokeWidth: 0 })), at: box(40, 40, 60, 60), found: false },
    { what: 'a line that turns away after running along its edge', node: mark(path('M0 50 L100 50 L100 100')), at: box(40, 51, 60, 60), found: false },
    { what: 'a line that ends before it', node: line, at: box(101, 40, 120, 60), found: false },
    { what: 'a line that would run through it if it went on', node: mark(path('M0 50 L40 50 L100 100')), at: box(60, 40, 80, 60), found: false },
    { what: 'a slanted line whose extent alone reaches it', node: mark(path('M0 0 L100 100')), at: box(60, 10, 90, 40), found: false },
    { what: 'a curve that bulges into it', node: arch, at: box(40, 59, 60, 70), found: true },
    { what: 'a curve beside its bulge, nearer than a line between two places on it', node: arch, at: box(31, 56.5, 33, 58), found: true },
    // A quarter of the way along the arch is (15.625, 45), and three quarters (84.375, 45).
    { what: 'a curve a quarter of its way', node: thinArch, at: box(15.5, 44.9, 15.75, 45.1), found: true },
    { what: 'a curve three quarters of its way', node: thinArch, at: box(84.25, 44.9, 84.5, 45.1), found: true },
    { what: 'a curve that bulges at its start alone', node: mark(path('M0 50 C0 120 90 50 100 50')), at: box(10, 75, 20, 84), found: true },
    { what: 'a curve that bulges at its end alone', node: mark(path('M0 50 C10 50 100 120 100 50')), at: box(80, 75, 90, 84), found: true },
    { what: 'a curve that goes past its end and back', node: mark(path('M0 50 C150 50 150 50 100 50')), at: box(110, 40, 120, 60), found: true },
    { what: 'a curve on its way to the middle', node: arch, at: box(20, 45, 30, 51), found: true },
    { what: 'a curve whose control points alone reach it', node: arch, at: box(40, 61, 60, 80), found: false },
    { what: 'a fill around it', node: ring, at: box(12, 12, 28, 28), found: true },
    { what: 'the hole of a fill', node: ring, at: box(40, 40, 60, 60), found: false },
    { what: 'a fill that is drawn twice, one outline in the other', node: mark(path(squares, filled)), at: box(40, 40, 60, 60), found: true },
    { what: 'the gap between two arms of a fill', node: mark(path('M10 10 L30 10 L30 70 L70 70 L70 10 L90 10 L90 90 L10 90 Z', filled)), at: box(40, 20, 60, 60), found: false },
    { what: 'the edge of a hole', node: ring, at: box(60, 40, 80, 60), found: true },
    { what: 'the side that closes a fill', node: mark(path('M10 10 L90 10 L90 90 L10 90', filled)), at: box(0, 40, 18, 60), found: true },
    { what: 'nothing beside the slanted side that closes a fill', node: mark(path('M10 10 L90 90 L60 90', filled)), at: box(15, 55, 25, 65), found: false },
    { what: 'a fill on the left of its slanted side', node: triangle, at: box(20, 60, 30, 70), found: true },
    { what: 'nothing on the right of it', node: triangle, at: box(70, 30, 80, 40), found: false },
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

  // One step for each outline, and one for each part of a curve that is looked at.
  it.each([
    { what: 'an outline that ends far from it', node: across, at: box(20_000, 0, 20_100, 100), steps: 1 },
    { what: 'a straight line that runs far from it, however long', node: across, at: box(5000, 100, 9900, 2000), steps: 2 },
    { what: 'a straight line that runs just beside it', node: across, at: box(5010, 4000, 6000, 5000), steps: 2 },
    { what: 'an arch over it, halved until no part comes near', node: arch, at: box(45, 30, 55, 40), steps: 8 },
    { what: 'a fill all round it, whose five sides are tried for an edge and then for what they enclose', node: ring, at: box(12, 12, 28, 28), steps: 12 },
    { what: 'a fill round it with a curved side, which is halved only beside it', node: hill, at: box(45, 30, 55, 40), steps: 23 },
  ])('takes $steps steps to try $what', ({ node, at, steps }) => {
    expect(() => touched([node], at, steps)).not.toThrow();
    expect(() => touched([node], at, steps - 1)).toThrow(`Drawing too complex (more than ${steps - 1} steps)`);
  });

  it('is called by its tooltip, its asset or its text', () => {
    expect(namesIn([line, image, label], new Map([[image, 'annotations[0]']]))).toEqual([['mark', 'M'], ['noted', 'annotations[0]'], ['label', 'Title']]);
    expect(namesIn([image])).toEqual([['mark', 'logo']]);
  });
});
