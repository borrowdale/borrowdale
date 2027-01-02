import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartLayout, type ChartSpec, type FieldSamples, type PanelSpec, type PanelsSpec, type SpaceAxes, type SpaceFloorAxis, type SpaceView, type SurfaceSeries } from '@borrowdale/charts';
import { legendEntries } from '../src/layout.js';
import type { ChartNode } from '../src/types.js';
import { checkChart } from '../src/validate.js';
import { grid } from './support/fields.js';
import { boundsOf, laying, paintsOf, pathCounts, pointsOnCurves, shapesOf, texts, titles } from './support/layout.js';
import { figure, layingPanels, linear, panelsOf, pie } from './support/panels.js';

const AXES: SpaceAxes = { x: { type: 'linear' }, y: { type: 'linear' } };
const chart = (series: object, options: object = {}): ChartSpec =>
  ({ width: 600, height: 500, legend: 'none', style: { roughness: 0 }, axes: AXES, series: [{ type: 'surface', name: 'S', ...series }], ...options }) as unknown as ChartSpec;
const drawn = (series: object, options: object = {}) => layoutChart(chart(series, options));
/** Nine values, 1 to 9, on a floor of 2 by 2: each of its four cells has a range of its own. */
const NINE = { x: [0, 1, 2], y: [0, 1, 2], values: [[1, 2, 3], [4, 5, 6], [7, 8, 9]] };
/** Typed by its public name, so that the typecheck of the tests fails without it. */
const SURFACE: SurfaceSeries = { type: 'surface', name: 'S', data: NINE };
/** Typed as a panel with a view of its own, so that the typecheck of the tests fails where a panel takes none. */
const TURNED: PanelSpec = { axes: AXES, view: { azimuth: 210 }, series: [SURFACE] };
// @ts-expect-error: an axis of the floor has no baseline, as no bar stands on it.
const ON_A_BASELINE: SpaceFloorAxis = { type: 'linear', baseline: 1 };
/** The cells of NINE, by where each is. */
const [HERE, EAST, NORTH, NORTH_EAST] = ['S: 1 to 5, x 0 to 1, y 0 to 1', 'S: 2 to 6, x 1 to 2, y 0 to 1', 'S: 4 to 8, x 0 to 1, y 1 to 2', 'S: 5 to 9, x 1 to 2, y 1 to 2'];
/** Samples on a regular grid of three by three, where four samples lie on one circle. */
const REGULAR: FieldSamples = Array.from({ length: 9 }, (_, i) => [i % 3, Math.floor(i / 3), i + 1] as const);
/** One cell with a ridge along its diagonal, high enough that one side of it is seen from below when the viewer stands across it. */
const RIDGE = { x: [0, 1], y: [0, 1], values: [[10, 0], [0, 10]] };
const STEEP = { elevation: 10, boxHeight: 2 };
const isLine = (node: ChartNode) => node.kind === 'sketch' && node.sketch.paths.every((path) => path.fill === 'none');
/** What a mark is drawn with, in order: its cell, or the halves of that, and the lines on its sides. */
const partsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).map((node) => (isLine(node) ? 'line' : 'cell'));
const countLines = (nodes: readonly ChartNode[]) => nodes.filter(isLine).length;
const sides = (layout: ChartLayout, cells: readonly string[]) => cells.map((title) => countLines(shapesOf(layout, title)));
/** How far down the page each shape of a mark reaches. */
const depths = (layout: ChartLayout, title: string) => shapesOf(layout, title).map((node) => Math.max(...pointsOnCurves({ ...layout, nodes: [node] }).map(([, y]) => y)));
/** The sides drawn of every cell: two can have the same tooltip. */
const allSides = (layout: ChartLayout) => layout.nodes.reduce((sum, node) => sum + (node.kind === 'mark' ? countLines(node.nodes) : 0), 0);
const everyFill = (layout: ChartLayout) => fills(layout, titles(layout)).flat();
const fills = (layout: ChartLayout, cells: readonly string[]) => cells.map((cell) => paintsOf(layout, cell).flatMap(([, fill]) => (fill === 'none' ? [] : [fill])));
/** The levels drawn on the floor: unlike a cell, a level is named without a place. */
const levels = (layout: ChartLayout) => titles(layout).filter((title) => !title.includes(','));
/** Where the line of a level lies, to a tenth of a unit. */
const nearBounds = (layout: ChartLayout, level: string) => boundsOf(layout, level).map((side) => expect.closeTo(side, 1));
/** How wide and how high a mark is on the page. */
const sizeOf = (layout: ChartLayout, title: string) => {
  const [left, top, right, bottom] = boundsOf(layout, title);
  return [right! - left!, bottom! - top!];
};
/** The same to half a unit. */
const nearly = (sizes: readonly number[]) => sizes.map((size) => expect.closeTo(size, 0));
/** The legend's entry of a chart with one surface. */
const legendEntry = (series: object) => legendEntries(checkChart(chart(series)))[0]!;
/** Two classes, dark and light, on either side of a break. */
const breaksAt = (at: number) => ({ scale: 'threshold', breaks: [at], stops: ['#111111', '#eeeeee'] });
const CLASSES = { colorAxis: { type: 'linear', ...breaksAt(4) } };
const HIDDEN = { type: 'linear', hidden: true };
const METRES: Pick<ChartSpec, 'colorAxis'> = { colorAxis: { type: 'linear', title: 'Height', format: { suffix: ' m' } } };
const panel = (series: PanelSpec['series'][number], options: Partial<PanelSpec> = {}): PanelSpec => ({ axes: { x: linear(), y: linear() }, series: [series], ...options });
const beside = (options: Partial<PanelSpec> = {}): PanelSpec[] => [{ column: 0, ...panel({ type: 'contour', name: 'S', data: NINE }, options) }, { column: 1, ...panel(SURFACE) }];
/** Fifty surfaces on one colour axis: of its 97 levels each reaches one. They are narrow, so that their samples are filled in to many rows. */
const FIFTY = Array.from({ length: 50 }, (_, i): PanelSpec => ({
  column: i % 10, row: Math.floor(i / 10), axes: { x: linear({ min: 0, max: 100 }), y: linear() }, colorAxis: { type: 'linear', min: -1000, max: 1000, step: 20.5 },
  series: [{ type: 'surface', name: `S${i}`, data: [[0, 0, 0.1], [1, 0, 0.9], [0, 1, 0.5], [1, 1, 30]], floor: 'contours' }],
}));
const ON_ONE_SCALE: Partial<PanelsSpec> = { width: 4000, height: 4000, legend: 'none', share: { color: 'all' } };
/** The tooltips in each panel of a figure. */
const panelTitles = (layout: ChartLayout) => panelsOf(layout).map(titles);
const view = (azimuth: number, options: SpaceView = {}): { view: SpaceView } => ({ view: { azimuth, ...options } });
/** Where each cell is on the floor, in drawing order: `x 0 to 1, y 0 to 1`. */
const places = (layout: ChartLayout) => titles(layout).map((title) => title.slice(title.indexOf(', ') + 2));
/** The values of each mark of `S`, in drawing order. */
const ranges = (layout: ChartLayout) => titles(layout).map((title) => title.slice('S: '.length, title.indexOf(',')));

describe('the order of a surface', () => {
  // The cell farthest from the viewer comes first, and the nearest last.
  it.each([
    [30, [NORTH_EAST, NORTH, EAST, HERE]],
    [120, [EAST, NORTH_EAST, HERE, NORTH]],
    [210, [HERE, EAST, NORTH, NORTH_EAST]],
    [-60, [NORTH, HERE, NORTH_EAST, EAST]],
  ])('draws the cells of a grid far to near at %i°', (azimuth, order) => {
    expect(titles(drawn({ data: NINE }, view(azimuth)))).toEqual(order);
  });

  // A cell grows over its neighbours, so one that is farther by the axis that leads away more must not come after a nearer one.
  it.each([
    ['row by row where y leads away more', 30, ['x 2 to 3, y 1 to 2', 'x 1 to 2, y 1 to 2', 'x 0 to 1, y 1 to 2', 'x 2 to 3, y 0 to 1', 'x 1 to 2, y 0 to 1', 'x 0 to 1, y 0 to 1']],
    ['column by column where x does', 60, ['x 2 to 3, y 1 to 2', 'x 2 to 3, y 0 to 1', 'x 1 to 2, y 1 to 2', 'x 1 to 2, y 0 to 1', 'x 0 to 1, y 1 to 2', 'x 0 to 1, y 0 to 1']],
  ])('goes %s', (_, azimuth, order) => {
    expect(places(drawn({ data: grid(4, 3) }, view(azimuth)))).toEqual(order);
  });

  it('draws the cells of a grid in the same order, whichever way its columns and rows run', () => {
    const turned = { x: [2, 1, 0], y: [2, 1, 0], values: [[9, 8, 7], [6, 5, 4], [3, 2, 1]] };
    expect(titles(drawn({ data: turned }))).toEqual(titles(drawn({ data: NINE })));
  });

  // At 45° the corner with 9 is the farthest and the one with 1 the nearest. Of two triangles beside the line of sight
  // neither hides the other.
  it.each([
    [45, ['6 to 9', '5 to 8', '3 to 6', '2 to 5', '5 to 8', '4 to 7', '1 to 5', '1 to 5']],
    [225, ['1 to 5', '1 to 5', '2 to 5', '3 to 6', '4 to 7', '5 to 8', '5 to 8', '6 to 9']],
    [135, ['3 to 6', '2 to 5', '1 to 5', '1 to 5', '6 to 9', '5 to 8', '5 to 8', '4 to 7']],
    [-45, ['5 to 8', '4 to 7', '1 to 5', '1 to 5', '6 to 9', '5 to 8', '3 to 6', '2 to 5']],
  ])('draws the triangles between samples on a regular grid far to near at %i°', (azimuth, order) => {
    expect(ranges(drawn({ data: REGULAR }, view(azimuth)))).toEqual(order);
  });

  it.each([
    ['folded over its diagonal as two halves', -45, 2],
    ['seen from one side whole', 45, 1],
  ])('draws a cell %s', (_, azimuth, count) => {
    expect(shapesOf(drawn({ data: RIDGE, meshLines: 0 }, view(azimuth, STEEP)), 'S: 0 to 10, x 0 to 1, y 0 to 1')).toHaveLength(count);
  });

  // The half in front reaches down to the near corner of the floor.
  it('draws the half of a folded cell that is behind first', () => {
    const [behind, inFront] = depths(drawn({ data: RIDGE, meshLines: 0 }, view(-45, STEEP)), 'S: 0 to 10, x 0 to 1, y 0 to 1');
    expect(inFront! - behind!).toBeGreaterThan(10);
  });

  // Its near half hides the lines of its far half too.
  it('draws the lines of each half of a folded cell with that half', () => {
    expect(partsOf(drawn({ data: RIDGE }, view(-45, STEEP)), 'S: 0 to 10, x 0 to 1, y 0 to 1')).toEqual(['cell', 'line', 'line', 'cell', 'line', 'line']);
  });
});

describe('the cells and lines of a surface', () => {
  it('colours a cell by the mean of its values', () => {
    // 3 and 4 on either side of the break, and 6 and 7 above it.
    expect(fills(drawn({ data: NINE }, CLASSES), [HERE, EAST, NORTH, NORTH_EAST])).toEqual([['#111111'], ['#eeeeee'], ['#eeeeee'], ['#eeeeee']]);
  });

  // The middle of the range of 1, 1, 1 and 9 is above the break, and their mean is not.
  it.each([
    ['three values', [[null, 3], [3, 9]], '#eeeeee'],
    ['four values', [[1, 1], [1, 9]], '#111111'],
  ])('colours a cell by the mean of %s', (_, values, color) => {
    expect(everyFill(drawn({ data: { x: [0, 1], y: [0, 1], values } }, CLASSES))).toEqual([color]);
  });

  // Added as doubles, each of these means is a little less than it is, or its boundary a little more.
  it.each([
    ['a decimal', [[-5, 3.6], [8.7, 8.7]], breaksAt(4)],
    ['a decimal below zero', [[-8.9, -8.8], [-6.4, 7.7]], breaksAt(-4.1)],
    ['a decimal far below the greatest value', [[-5.9, -1.9], [0.1, -2.3]], breaksAt(-2.5)],
    ['the value of all its corners', [[null, 0.7], [0.7, 0.7]], breaksAt(0.7)],
    ['a decimal among values that cancel', [[1000000.1, -1000000], [0.2, 0.1]], breaksAt(0.1)],
    ['a third', [[null, 1], [2, 7]], { scale: 'quantize', classes: 3, min: 0, max: 10, stops: ['#111111', '#eeeeee', '#eeeeee'] }],
    ['a third below zero', [[null, -2], [-9, -9]], { scale: 'quantize', classes: 3, min: -10, max: 0, stops: ['#111111', '#eeeeee', '#eeeeee'] }],
  ])('takes a cell into the class above where its mean is just the boundary, %s', (_, values, options) => {
    expect(everyFill(drawn({ data: { x: [0, 1], y: [0, 1], values } }, { colorAxis: { type: 'linear', ...options } }))).toEqual(['#eeeeee']);
  });

  it.each([
    ['a mean just below it', [[3.999999999996, 4], [4, 4]], 4],
    ['all corners just below it, near the most a value can be', [[999999999999999, 999999999999999], [999999999999999, 999999999999999]], 1e15],
  ])('leaves a cell in the class below a boundary with %s', (_, values, at) => {
    expect(everyFill(drawn({ data: { x: [0, 1], y: [0, 1], values } }, { colorAxis: { type: 'linear', ...breaksAt(at) } }))).toEqual(['#111111']);
  });

  it('draws each side of a cell once, with the later of the two that share it', () => {
    // The farthest has only its two outer sides, and the nearest also the two it shares.
    expect(sides(drawn({ data: NINE }), [NORTH_EAST, NORTH, EAST, HERE])).toEqual([2, 3, 3, 4]);
  });

  // A surface of 21 by 21 places has 20 sides along each of its four edges, and along each line between them.
  it.each([
    ['none at 0', 0, 0],
    ['the edges and one line each way at 1', 1, 20 * (4 + 2)],
    ['the edges and no more than asked each way', 7, 20 * (4 + 2 * 6)],
    ['every line by default', undefined, 20 * (4 + 2 * 19)],
  ])('draws %s', (_, meshLines, expected) => {
    expect(allSides(drawn({ data: grid(21, 21), meshLines }))).toBe(expected);
  });

  // 20 lines at most: of the 22 columns every inner one has a line, and of the 23 rows every second.
  it('counts the lines each way by themselves', () => {
    expect(allSides(drawn({ data: grid(22, 23) }))).toBe(21 * (2 + 10) + 22 * 22);
  });

  it('draws every side of the triangles between samples, or none at 0', () => {
    expect([allSides(drawn({ data: REGULAR })), allSides(drawn({ data: REGULAR, meshLines: 1 })), allSides(drawn({ data: REGULAR, meshLines: 0 }))]).toEqual([16, 16, 0]);
  });

  it('leaves a gap open, and draws a cell with three values as their triangle', () => {
    const gap = { ...NINE, values: [[null, 2, 3], [4, 5, 6], [7, 8, null]] };
    expect(ranges(drawn({ data: gap }))).toEqual(['5 to 8', '4 to 8', '2 to 6', '2 to 5']);
  });

  // A gap has no logarithm and no root. Three cells have a corner missing here, and the last has one corner alone.
  it.each(['linear', 'log', 'sqrt'] as const)('leaves gaps open on a %s axis of heights', (type) => {
    const gaps = { ...NINE, values: [[null, 2, 3], [4, 5, null], [7, null, null]] };
    expect(ranges(drawn({ data: gaps }, { axes: { ...AXES, z: { type } } }))).toEqual(['4 to 7', '2 to 5', '2 to 5']);
  });

  // The middle of each axis is its middle value there, so both cells are as wide and as high. On a linear axis they would not be.
  it.each([
    ['log', [1, 100, 10_000]],
    ['sqrt', [0, 2500, 10_000]],
  ] as const)('places the floor and the heights on %s axes', (type, ticks) => {
    const axis = { type, ticks };
    const layout = drawn({ data: { x: ticks, y: [ticks[0], ticks[2]], values: [ticks, ticks] }, meshLines: 0 }, { ...view(0), axes: { x: axis, y: axis, z: axis } });
    const [east, west] = titles(layout);
    expect(sizeOf(layout, west!)).toEqual(nearly(sizeOf(layout, east!)));
  });

  it('leaves out a cell with two values, and outlines the hole', () => {
    const hole = { ...NINE, values: [[null, null, 3], [4, 5, 6], [7, 8, 9]] };
    const layout = drawn({ data: hole });
    // Two cells and a triangle have 11 sides, and share two of them.
    expect([ranges(layout), allSides(layout)]).toEqual([['5 to 9', '4 to 8', '3 to 6'], 9]);
  });

  // Its lines run along the sides of the cell, which at 0° has one at the bottom that runs straight across.
  it('reaches half a unit over the sides of a cell, against hairlines', () => {
    const [cell, ...lines] = depths(drawn({ data: grid(2, 2) }, view(0)), 'S: 1, x 0 to 1, y 0 to 1');
    expect(cell! - Math.max(...lines)).toBeCloseTo(0.5, 2);
  });

  it.each(['linear', 'log'] as const)('draws the box alone where every value is a gap, with a %s axis of heights', (type) => {
    expect(titles(drawn({ data: { ...NINE, values: Array(3).fill([null, null, null]) }, floor: 'contours' }, { axes: { ...AXES, z: { type } } }))).toEqual([]);
  });

  it('draws a surface with a color white, with its lines in that colour', () => {
    const layout = drawn({ data: NINE, color: '#cc0000' });
    expect([fills(layout, [HERE]), paintsOf(layout, HERE).slice(1)]).toEqual([[['#ffffff']], Array(4).fill(['#cc0000', 'none'])]);
  });

  it('takes no fill from the style of a surface with a color', () => {
    expect(everyFill(drawn({ data: NINE, color: '#cc0000', style: { fill: '#00aa00' } }))).toEqual(Array(4).fill('#ffffff'));
  });

  it('adds no swatch to the legend for a gap', () => {
    expect(texts(drawn({ data: { ...NINE, values: [[null, 2, 3], [4, 5, 6], [7, 8, 9]] } }, { legend: 'top' }))).not.toContain('no value');
  });

  it('lists a surface with a color in the legend as a line, and leaves any other to the ramp', () => {
    expect([legendEntry({ data: NINE, color: '#cc0000' }), legendEntry({ data: NINE })]).toEqual([expect.objectContaining({ line: true, symbol: undefined, byValue: false }), expect.objectContaining({ byValue: true })]);
  });

  it('draws the lines in the style of the series, and keeps the cells solid', () => {
    const layout = drawn({ data: NINE, style: { stroke: '#00aa00', fillStyle: 'hachure' } });
    expect([pathCounts(layout, HERE)[0], paintsOf(layout, HERE).at(-1)]).toEqual([1, ['#00aa00', 'none']]);
  });
});

describe('the tooltips of a surface', () => {
  it('name a value and a place by the titles and formats of their axes', () => {
    const axes = { x: { type: 'time', title: 'Day' }, y: { type: 'log', title: 'Depth', format: { suffix: ' m' } }, z: { type: 'linear', format: { suffix: ' °C' } } };
    const data = { x: ['2026-05-01', '2026-05-02'], y: [1, 10], values: [[8, 9], [6, 7.5]] };
    expect(titles(drawn({ data }, { axes }))).toEqual(['S: 6 °C to 9 °C, Day 2026-05-01 to 2026-05-02, Depth 1 m to 10 m']);
  });

  it('write a level cell as one value', () => {
    expect(titles(drawn({ data: grid(2, 2) }))).toEqual(['S: 1, x 0 to 1, y 0 to 1']);
  });

  it('write heights as the colour axis does where the spec gives no z axis', () => {
    expect(ranges(drawn({ data: NINE }, METRES))[0]).toBe('5 m to 9 m');
  });

  it('write heights as the colour axis that a figure shares', () => {
    expect(panelTitles(figure(beside(METRES) as never, { share: { color: 'all' } }))[1]![0]).toBe('S: 5 m to 9 m, x 1 to 2, y 1 to 2');
  });
});

describe('the axis of heights', () => {
  it('takes its title from the colour axis where the spec gives none', () => {
    expect(texts(drawn({ data: NINE }, METRES))).toEqual(expect.arrayContaining(['Height', '6 m']));
  });

  // Ticks at 5.2 and 5.4 are written 5 then.
  it('takes the fixed decimals of the colour axis too', () => {
    const options = { axes: { x: HIDDEN, y: HIDDEN }, colorAxis: { type: 'linear', format: { decimals: 0 } } };
    expect(new Set(texts(drawn({ data: { x: [0, 1], y: [0, 1], values: [[5, 6], [5, 6]] } }, options)))).toEqual(new Set(['5', '6']));
  });

  it('keeps its own title and format', () => {
    const axes = { ...AXES, z: { type: 'linear', title: 'Up' } };
    expect(texts(drawn({ data: NINE }, { ...METRES, axes }))).toEqual(expect.arrayContaining(['Up', '6']));
  });
});

describe('the floor under a surface', () => {
  it('has the contours of the colour axis, drawn before the surface', () => {
    expect(titles(drawn({ data: NINE, floor: 'contours' }, { colorAxis: { type: 'linear', step: 3 } })).slice(0, 4)).toEqual(['S: 3', 'S: 6', NORTH_EAST, NORTH]);
  });

  it('has contours at the ticks of z under a surface with a color, in that colour', () => {
    const axes = { ...AXES, z: { type: 'linear', ticks: [2, { value: 5, label: 'Middle' }, 8] } };
    const layout = drawn({ data: NINE, floor: 'contours', color: '#cc0000' }, { axes });
    expect([titles(layout).slice(0, 3), paintsOf(layout, 'S: Middle')]).toEqual([['S: 2', 'S: Middle', 'S: 8'], [['#cc0000', 'none']]]);
  });

  // Of 999 ticks, 101 lie between the values: a line has values on either side of it.
  it.each([
    ['a step', { step: 1, max: 999 }, 'axes.z.step'],
    ['listed ticks', { ticks: Array.from({ length: 999 }, (_, i) => i + 1) }, 'axes.z.ticks'],
  ])('draws no more than 100 levels of %s', (_, options, path) => {
    const spec = chart({ data: { ...NINE, values: [[0, 10, 20], [30, 40, 50], [60, 70, 101]] }, floor: 'contours', color: 'red' }, { axes: { ...AXES, z: { type: 'linear', ...options } } });
    expect(laying(spec)).toThrow(`Invalid chart: ${path} gives 101 contour levels on the floor, more than 100`);
  });

  // With an axis this long, its own ticks are more than 100 too.
  it('names the axis where no option makes the levels too many', () => {
    const spec = chart({ data: { ...NINE, values: [[1, 2, 3], [4, 5, 6], [7, 8, 1000]] }, floor: 'contours', color: 'red' }, { width: 10000, height: 10000, view: { elevation: 10, boxHeight: 2 } });
    expect(laying(spec)).toThrow('Invalid chart: axes.z gives 200 contour levels on the floor, more than 100: list its ticks');
  });

  it('takes 100 levels, however many ticks z has beyond the values', () => {
    const layout = drawn({ data: { ...NINE, values: [[0, 10, 20], [30, 40, 50], [60, 70, 100.5]] }, floor: 'contours', color: 'red' }, { axes: { ...AXES, z: { type: 'linear', step: 1, max: 999 } } });
    expect(levels(layout)).toHaveLength(100);
  });

  it('names a level by its value where its tick has an empty label', () => {
    const axes = { ...AXES, z: { type: 'linear', ticks: [{ value: 5, label: '' }] } };
    expect(titles(drawn({ data: NINE, floor: 'contours', color: 'red' }, { axes }))[0]).toBe('S: 5');
  });

  // The samples lie on one plane, as the values of the grid do: filled in straight between them, they have the same lines.
  it('has the contours of samples where those of a grid of the same values are', () => {
    const [samples, same] = [drawn({ data: REGULAR, floor: 'contours' }, { colorAxis: { type: 'linear', step: 3 } }), drawn({ data: NINE, floor: 'contours' }, { colorAxis: { type: 'linear', step: 3 } })];
    expect([levels(samples), boundsOf(samples, 'S: 3')]).toEqual([['S: 3', 'S: 6'], nearBounds(same, 'S: 3')]);
  });

  // On a log axis 100 is in the middle of 1 and 10,000, where the two cells meet. Seen from the front, their near side is the
  // front of the floor.
  it('lies where its places are on the axes of the floor', () => {
    const data = { x: [1, 100, 10_000], y: [0, 1], values: [[0, 5, 10], [0, 5, 10]] };
    const layout = drawn({ data, floor: 'contours' }, { ...view(0), axes: { x: { type: 'log' }, y: { type: 'linear' } }, colorAxis: { type: 'linear', step: 5 } });
    const [, , right, bottom] = boundsOf(layout, 'S: 0 to 5, x 1 to 100, y 0 to 1');
    expect(boundsOf(layout, 'S: 5')).toEqual([expect.closeTo(right!, -0.5), expect.any(Number), expect.closeTo(right!, -0.5), expect.closeTo(bottom!, -0.5)]);
  });

  it('has the contours of values that only fall', () => {
    expect(levels(drawn({ data: { x: [0, 1], y: [0, 1], values: [[4, 3], [2, 1]] }, floor: 'contours' }, { colorAxis: { type: 'linear', step: 2 } }))).toEqual(['S: 2']);
  });

  // Traced at every level, these would look at more cells than a figure may.
  it('looks for no level that its values do not reach', () => {
    expect(levels(panelsOf(figure(FIFTY, ON_ONE_SCALE))[49]!)).toEqual(['S49: 20.5']);
  });

  it('is bare by default', () => {
    expect(titles(drawn({ data: NINE }))).toHaveLength(4);
  });
});

describe('a surface in a figure', () => {
  it('stands beside a flat chart', () => {
    expect(panelTitles(figure(beside(), { share: { color: 'all' } }))[1]).toEqual([NORTH_EAST, NORTH, EAST, HERE]);
  });

  it('is turned by the view of its panel', () => {
    expect(panelTitles(figure([TURNED]))[0]).toEqual([HERE, EAST, NORTH, NORTH_EAST]);
  });

  it.each([
    ['x', { x: 'all' }, 'panels[1] is a chart in space, whose x axis cannot be shared with panels[0], as share.x asks'],
    ['y', { y: 'row' }, 'panels[1] is a chart in space, whose y axis cannot be shared with panels[0], as share.y asks'],
  ])('shares no %s axis', (_, share, message) => {
    expect(layingPanels(beside(), { share: { ...share, color: 'all' } })).toThrow(`Invalid chart: ${message}`);
  });

  // As everywhere in a spec, only an object's own fields count, so this one has no type.
  it('is not taken for a surface by a type that it inherits', () => {
    const inherited = Object.assign(Object.create({ type: 'surface' }), { name: 'S', data: NINE });
    expect(layingPanels([beside()[0], { column: 1, ...panel(SURFACE), series: [inherited] }], { share: { x: 'all' } })).toThrow('Invalid chart: panels[1].series[0].type is missing');
  });

  it('shares no axis with another surface', () => {
    expect(layingPanels([{ column: 0, ...panel(SURFACE) }, { column: 1, ...panel(SURFACE) }], { share: { x: 'all' } })).toThrow('Invalid chart: panels[0] is a chart in space, whose x axis cannot be shared with panels[1], as share.x asks');
  });

  it('stands in a column of its own where the columns share x', () => {
    expect(panelTitles(figure(beside(), { share: { x: 'column', color: 'all' } }))[1]).toHaveLength(4);
  });

  // z is titled by the colour axis, which another panel gives.
  it('names the title of its heights where the figure gives it', () => {
    expect(layingPanels(beside(METRES), { width: 215, height: 300, legend: 'none', share: { color: 'all' } }))
      .toThrow(/^Invalid chart: panels\[0\]\.colorAxis\.title does not fit even cut short: .*, in panels\[1\]$/);
  });

  it('is not covered by an inset unasked', () => {
    const inset = { left: 0.3, top: 0.3, right: 0.3, bottom: 0.3, ...pie };
    expect(layingPanels([panel(SURFACE, { insets: [inset] })])).toThrow('panels[0].insets[0] covers');
  });
});

describe('the validation of a surface', () => {
  it.each([
    ['too many columns', { data: grid(101, 2) }, {}, 'series[0].data.x must have 2 to 100 entries, got 101'],
    ['too many rows', { data: grid(2, 101) }, {}, 'series[0].data.y must have 2 to 100 entries, got 101'],
    ['too many lines', { data: NINE, meshLines: 101 }, {}, 'series[0].meshLines must be an integer from 0 to 100, got 101'],
    ['no lines on a white surface', { data: NINE, meshLines: 0, color: 'red' }, {}, 'series[0].meshLines must be above 0 on a surface with a color, which is white with lines in that colour'],
    ['another floor', { data: NINE, floor: 'grid' }, {}, 'series[0].floor must be one of contours, got "grid"'],
    ['columns to fill samples in to', { data: REGULAR, columns: 20 }, {}, 'series[0] has an unknown key, "columns"'],
    ['two samples', { data: REGULAR.slice(0, 2) }, {}, 'series[0].data must have 3 to 2000 entries, got 2'],
    ['samples on one line', { data: [[0, 0, 1], [1, 1, 2], [2, 2, 3]] }, {}, 'series[0].data needs at least 3 samples that are not all on one line, to join them in triangles'],
    ['two samples at one spot', { data: [...REGULAR, [0, 0, 5]] }, {}, 'series[0].data[9] is drawn at the same spot as data[0]: a field needs its samples apart'],
    ['two samples at one spot, over a floor', { data: [...REGULAR, [0, 0, 5]], floor: 'contours' }, {}, 'series[0].data[9] is drawn at the same spot as data[0]: a field needs its samples apart'],
    ['a floor under samples too thin for it', { data: Array.from({ length: 40 }, (_, i) => [i, i + (i % 2) * 0.01, i]), floor: 'contours' }, {}, 'series[0].floor has no contours to draw: the triangles of the samples are too thin to trace them through'],
    ['a height that a log axis cannot show', { data: { ...NINE, x: [2, 1, 0], values: [[1, 2, 3], [4, 5, 0], [7, 8, 9]] } }, { axes: { ...AXES, z: { type: 'log' } } }, 'series[0].data.values[1][2] must be a number from 1e-20 to 1e15 on a log axis, got 0'],
    ['a sample that a log axis cannot show', { data: [[0, 0, 1], [1, 0, -1], [0, 1, 1]] }, { axes: { ...AXES, z: { type: 'log' } } }, 'series[0].data[1][2] must be a number from 1e-20 to 1e15 on a log axis, got -1'],
    ['a fill over colours by value', { data: NINE, style: { fill: 'red' } }, {}, 'series[0].style.fill is not allowed: the colour axis colours it by value'],
    ['a stroke over contours coloured by value', { data: NINE, floor: 'contours', style: { stroke: 'red' } }, {}, 'series[0].style.stroke is not allowed: the colour axis colours it by value'],
    ["the chart's stroke over them", { data: NINE, floor: 'contours' }, { style: { stroke: 'red' } }, 'style.stroke is not allowed: the lines of series[0] are coloured by value, through the colour axis'],
    ['a baseline', { data: NINE }, { axes: { ...AXES, x: ON_A_BASELINE } }, 'axes.x has an unknown key, "baseline"'],
  ])('rejects %s', (_, series, options, message) => {
    expect(laying(chart(series, options))).toThrow(`Invalid chart: ${message}`);
  });

  it('rejects a second surface', () => {
    expect(laying({ ...chart(SURFACE), series: [SURFACE, { ...SURFACE, name: 'T' }] })).toThrow('Invalid chart: series[1] is a second surface, which could cut through series[0]: a chart draws one');
  });

  it('rejects a flat series beside it', () => {
    expect(laying({ ...chart(SURFACE), series: [SURFACE, { type: 'contour', name: 'T', data: NINE }] })).toThrow('Invalid chart: series[1] is a contour series, which cannot share a chart with series[0], a surface series');
  });

  // 99 sides along each of its 100 lines each way.
  it('takes the most columns and rows, with every line', () => {
    const layout = drawn({ data: grid(100, 100), meshLines: 100 });
    expect([titles(layout).length, allSides(layout)]).toEqual([99 * 99, 2 * 99 * 100]);
  });
});
