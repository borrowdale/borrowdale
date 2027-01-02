import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartLayout, type ChartSpec, type ContourSeries, type Interpolation, type RasterSeries, type ValueGrid } from '@borrowdale/charts';
import type { XYContext } from '../src/cartesian.js';
import type { Lattice } from '../src/contour-geometry.js';
import { Drawing, Steps } from '../src/drawing.js';
import { drawContour } from '../src/field-marks.js';
import { placeField } from '../src/field.js';
import { LabelRoom } from '../src/label-room.js';
import { legendEntries } from '../src/layout.js';
import { INK } from '../src/palette.js';
import type { ChartNode } from '../src/types.js';
import { checkChart, type SeriesOf } from '../src/validate.js';
import { boundsOf, firstPath, laying, mark, pathCounts, placesOf, pointsOnCurves, shapesOf, texts, titles, unmarkedSketches } from './support/layout.js';

// Every chart here is 400 by 300, drawn without roughness, on axes of 0 to 2 across and up.
const AXES = { x: { type: 'linear', min: 0, max: 2 }, y: { type: 'linear', min: 0, max: 2 } };
const base = { width: 400, height: 300, legend: 'none', style: { roughness: 0 }, axes: AXES };
const chart = (series: object | object[], options: object = {}): ChartSpec =>
  ({ ...base, series: [series].flat().map((entry) => ({ name: 'S', ...entry })), ...options }) as unknown as ChartSpec;
// The grid and series below are typed by the public names, so the typecheck of the tests fails without
// their exports.
/** Rises by 2 a column, and is the same along each: its contour at 1 stands at 0.5 across. */
const SLOPE: ValueGrid = { x: [0, 1, 2], y: [0, 1, 2], values: [[0, 2, 4], [0, 2, 4], [0, 2, 4]] };
const FILLED: ContourSeries = { type: 'contour', name: 'S', data: SLOPE };
const RASTER: RasterSeries = { type: 'raster', name: 'S', data: SLOPE };
const LINES = { type: 'contour', display: 'lines', data: SLOPE };
const INKED = { ...LINES, color: '#222222' };
const INKED_AT_1 = { ...INKED, levels: [1] };
const step = (size: number) => ({ colorAxis: { type: 'linear', step: size } });
/** A line drawn on the same axes, as the contour of one colour at one level should be. */
const line = (data: unknown, axes: object = AXES) => pointsOnCurves(layoutChart(chart({ type: 'xyLine', color: '#222222', data }, { axes })));
const contourAt1 = (data: unknown, axes: object = AXES) => pointsOnCurves(layoutChart(chart({ ...INKED, levels: [1], data }, { axes })));
const middle = ([left, top, right, bottom]: number[]) => [(left! + right!) / 2, (top! + bottom!) / 2] as const;
/** Where the axes place x and y: the middle of a point drawn there. */
const at = (x: number, y: number, axes: object = AXES) => middle(boundsOf(layoutChart(chart({ type: 'scatter', data: [[x, y]] }, { axes })), `S: ${x}, ${y}`));
/** The same place, or bounds, to a tenth of a unit. */
const near = (place: readonly number[]) => place.map((coordinate) => expect.closeTo(coordinate, 1));
/** Where the lines `series` draws have `text` written, on their axes. */
const written = (text: string, series: object | object[], options: object = {}) =>
  placesOf(layoutChart(chart([series].flat().map((entry) => ({ dataLabels: true, ...entry })), options)), text);
const strokes = (layout: ChartLayout, title: string) => shapesOf(layout, title).flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths.map((path) => path.stroke) : []));
/** The fills of what is drawn outside every mark, such as the plates behind levels. */
const plainFills = (layout: ChartLayout) => unmarkedSketches(layout).flatMap((node) => node.sketch.paths.map((path) => path.fill));
/** Whether a chart's one legend entry is a line. */
const legendLine = (series: object) => legendEntries(checkChart(chart(series)))[0]!.line;
const ROUGH = { roughness: 3, fillStyle: 'hachure', stroke: '#222222' };
/** Room round the grid for a raster's outer cells. */
const ROOM = { axes: { x: { type: 'linear', min: -1, max: 3 }, y: { type: 'linear', min: -1, max: 3 } } };
const HIDDEN = { type: 'linear', hidden: true };
const FREE = { axes: { x: { type: 'linear' }, y: { type: 'linear' } } };
const fills = (layout: ChartLayout) => layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) =>
  (node.kind === 'sketch' ? node.sketch.paths.flatMap((path) => (path.fill === undefined || path.fill === 'none' ? [] : [path.fill])) : []));
/** A grid of one value. */
const grid = (columns: number, rows: number, value: unknown = 1) =>
  ({ x: Array.from({ length: columns }, (_, i) => i), y: Array.from({ length: rows }, (_, i) => i), values: Array(rows).fill(Array(columns).fill(value)) });
/** The left, top, right and bottom of every filled path. */
const boundsOfFills = (layout: ChartLayout) => {
  const filled = layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) =>
    (node.kind === 'sketch' ? [{ ...node, sketch: { ...node.sketch, paths: node.sketch.paths.filter((path) => path.fill !== undefined && path.fill !== 'none') } }] : []));
  const points = pointsOnCurves({ ...layout, nodes: filled });
  return [Math.min(...points.map(([x]) => x)), Math.min(...points.map(([, y]) => y)), Math.max(...points.map(([x]) => x)), Math.max(...points.map(([, y]) => y))];
};
/** The titles of marks and the texts written outside them, in drawing order, from the first mark on. */
const everyTitle = (layout: ChartLayout) => layout.nodes.slice(layout.nodes.findIndex((node) => node.kind === 'mark'))
  .flatMap((node) => (node.kind === 'mark' ? [node.title] : node.kind === 'text' ? [node.text.text] : []));
/** Four corners of a square, whose values rise across it, so that every place inside is on the slope. */
const CORNERS = [[0, 0, 0], [2, 0, 4], [0, 2, 0], [2, 2, 4]];
/** The same corners, all of one value: every place between them has it too. */
const FLAT = CORNERS.map(([x, y]) => [x, y, 1]);
/** Forty places in no order, all of one value that is not a sum of halves. */
const LEVEL_GROUND = Array.from({ length: 40 }, (_, i) => [((i * 37) % 41) / 20.5, ((i * 23) % 43) / 21.5, 0.1]);
// Options that validation refuses beside the others, typed as their series: the typecheck of the tests
// fails if the type admits one.
// @ts-expect-error: a filled contour takes its levels from the colour axis.
const filledLevels: ContourSeries = { ...FILLED, levels: [1] };
// @ts-expect-error: lines coloured by value take their levels from the colour axis.
const noColor: ContourSeries = { ...FILLED, display: 'lines', levels: [1] };
// @ts-expect-error: the colour axis writes the levels of a filled contour.
const filledFormat: ContourSeries = { ...FILLED, format: { decimals: 1 } };
// @ts-expect-error: and those of lines coloured by value.
const noColorFormat: ContourSeries = { ...FILLED, display: 'lines', format: { decimals: 1 } };
// @ts-expect-error: a grid gives its own columns.
const gridColumns: RasterSeries = { type: 'raster', name: 'S', data: SLOPE, columns: 20 };
/** Data typed as either kind, as a caller that passes them on has them. */
const passedOn = (data: RasterSeries['data']): RasterSeries => ({ type: 'raster', name: 'S', data });
/** A colour set on a series of any type, as `ChartSpec` lets a caller do. */
const recoloured: ChartSpec['series'][number] = { ...(FILLED as ChartSpec['series'][number]), color: '#222222' };
/** Five by five samples that are 10 up to 2 across and up, and rise by 10 past it in each direction. */
const STAIRS = Array.from({ length: 25 }, (_, i) => [i % 5, Math.floor(i / 5), 10 * (1 + Number(i % 5 > 2) + Number(i > 14))] as const);
/** Readings along a path, each second one a hundredth off it. */
const STRIP = Array.from({ length: 40 }, (_, i) => [i, i + (i % 2) * 0.01, i]);
/** The corners of a triangle that passes between the middles of the cells it is filled in to, 3 columns by 2 rows. */
const THIN = [[0, 0, 1], [2, 0.51, 2], [4, 1, 3]];
/** A tall value in one corner of 20 by 20 samples, which each level goes round close by. */
const PEAK = Array.from({ length: 400 }, (_, i) => [i % 20, Math.floor(i / 20), i === 0 ? 60 : 1]);
/** A hundred levels, from 2 to 51.5. */
const HUNDRED = Array.from({ length: 100 }, (_, k) => 2 + k / 2);
/** Twelve contour series of 100 levels, each asked of 89,401 cells: 107 million in all. */
const MANY_LEVELS = Array.from({ length: 12 }, (_, i) => ({
  ...INKED, name: `S${i}`, interpolate: 'nearest', columns: 300, levels: HUNDRED, data: PEAK,
}));
const MANY_BANDS = MANY_LEVELS.map(({ name, interpolate, columns, data }) => ({ type: 'contour', name, interpolate, columns, data }));
/** So many contour series, each with a strip of the plot of its own, in which all of its hundred levels have room to be written. */
const labelledStrips = (count: number) => Array.from({ length: count }, (_, i) => ({
  ...INKED, name: `S${i}`, dataLabels: true, levels: Array.from({ length: 100 }, (_level, k) => k + 0.5), data: { x: [0, 100], y: [i, i + 1], values: [[0, 100], [0, 100]] },
}));
/** So many labelled points, anywhere. */
const labelledPoints = (count: number) => ({ type: 'scatter', name: 'P', dataLabels: true, data: Array(count).fill([1, 1]) });
/** A chart as large as charts come, with small text. */
const VAST = { width: 10_000, height: 10_000, fontSize: 8, axes: { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 100 } } };
/**
 * One grid of 300 by 300 values above every level but one, with a gap at every other crossing both ways, so that
 * each of its cells is on the edge of the values.
 */
const RIDDLED = { ...INKED, levels: HUNDRED, data: { ...grid(300, 300), values: Array.from({ length: 300 }, (_, row) => Array.from({ length: 300 }, (_, column) => (row % 2 === 0 && column % 2 === 0 ? null : row === 0 && column === 1 ? 0 : 60))) } };
/** A linear axis 40.25 from the edge, `length` to a unit. */
const axisOf = (length: number) => ({ scale: { at: (value: number) => 40.25 + value * length } });
/** The lattice samples are filled in to, on axes of 170 and 121 to a unit: at the middles of cells, or with places along the edges. */
const filledIn = (points: readonly (readonly [number, number, number])[], interpolate: Interpolation, columns: number, drawn: 'at-places' | 'in-cells') =>
  placeField({ kind: 'samples', drawn, points: [...points], interpolate, columns }, 'series[0]', { x: axisOf(170), y: axisOf(121), drawing: { filling: new Steps(Infinity, 'places') } }).lattice;
/** What a contour series holds back to lie over the lines of later ones, on axes of 100 to a unit. */
const heldBack = (series: object) => {
  const checked = checkChart(chart(series));
  const levelLabels: ChartNode[] = [];
  const plot = { left: 0, top: 0, right: 400, bottom: 300 };
  const context = { drawing: new Drawing(checked), plot, x: axisOf(100), y: axisOf(100), color: checked.color, levelRoom: new LabelRoom(20), levelLabels };
  const entry = checked.series[0] as Extract<SeriesOf<'cartesian'>, { type: 'contour' }>;
  drawContour(context as unknown as XYContext, { entry, spans: [] }, { color: '#222222', hachureAngle: 0 });
  return levelLabels;
};
/** The places of a lattice with no value. */
const gapsIn = ({ values }: Lattice) => [...values.keys()].filter((i) => Number.isNaN(values[i]!));
/** The values of a lattice under `least`. */
const under = (least: number, { values }: Lattice) => [...values].filter((value) => value < least);
/** A grid whose values must not be read. */
const unread = (columns: number, rows: number) => ({ ...grid(columns, rows), get values(): never { throw new Error('read'); } });
const samples = (count: number) => Array.from({ length: count }, (_, i) => [i, (i * 7) % 11, i % 5]);

describe('contour series', () => {
  it('draws a band for each range of values between two levels, the lowest first', () => {
    expect(titles(layoutChart(chart(FILLED, step(1))))).toEqual(['S: 0 to 1', 'S: 1 to 2', 'S: 2 to 3', 'S: 3 to 4']);
  });

  it('draws a line for each level', () => {
    expect(titles(layoutChart(chart(LINES, step(1))))).toEqual(['S: 1', 'S: 2', 'S: 3']);
  });

  it('draws about ten round levels when none are set', () => {
    const data = { ...SLOPE, values: [[0, 5, 10], [0, 5, 10], [0, 5, 10]] };
    expect(titles(layoutChart(chart({ ...LINES, data })))).toEqual(['S: 1', 'S: 2', 'S: 3', 'S: 4', 'S: 5', 'S: 6', 'S: 7', 'S: 8', 'S: 9']);
  });

  it.each([
    ['the listed ticks', { type: 'linear', ticks: [0.5, 3] }, ['S: 0.5', 'S: 3']],
    ['the breaks of a classed scale', { type: 'linear', scale: 'threshold', breaks: [1, 2.5] }, ['S: 1', 'S: 2.5']],
  ])('takes its levels from %s of the colour axis', (_, colorAxis, expected) => {
    expect(titles(layoutChart(chart(LINES, { colorAxis })))).toEqual(expected);
  });

  it.each([
    ['a step', { step: 2 }, ['S: 0', 'S: 2', 'S: 4']],
    ['a list', [1, 3], ['S: 1', 'S: 3']],
  ])('gives lines of one colour the levels of %s', (_, levels, expected) => {
    expect(titles(layoutChart(chart({ ...INKED, data: { ...SLOPE, values: [[-1, 2, 5], [-1, 2, 5], [-1, 2, 5]] }, levels })))).toEqual(expected);
  });

  // The values rise to 4 at 1 across, and are 4 from there on.
  it('draws a level that the highest values only just reach', () => {
    const data = { ...SLOPE, values: [[0, 4, 4], [0, 4, 4], [0, 4, 4]] };
    expect(pointsOnCurves(layoutChart(chart({ ...INKED, levels: [4], data })))).toEqual(line([[1, 2], [1, 1], [1, 0]]));
  });

  it('draws a level where the values reach it', () => {
    expect(contourAt1(SLOPE)).toEqual(line([[0.5, 2], [0.5, 1], [0.5, 0]]));
  });

  // A log axis places 1, 10 and 100 where a linear one places 0, 1 and 2.
  it('draws a level straight between two values where the axes place them', () => {
    expect(contourAt1({ ...SLOPE, x: [1, 10, 100] }, { ...AXES, x: { type: 'log', min: 1, max: 100, hidden: true } }))
      .toEqual(contourAt1(SLOPE, { ...AXES, x: { ...AXES.x, hidden: true } }));
  });

  it('draws the same field whichever way its columns and rows run', () => {
    const tilted = { x: [0, 1, 2], y: [0, 1, 2], values: [[0, 2, 4], [1, 3, 5], [2, 4, 6]] };
    const turned = { x: [2, 1, 0], y: [2, 1, 0], values: [[6, 4, 2], [5, 3, 1], [4, 2, 0]] };
    expect(layoutChart(chart({ ...FILLED, data: turned }))).toEqual(layoutChart(chart({ ...FILLED, data: tilted })));
  });

  it('fills every band solid, so that none shows through the one above it', () => {
    const layout = layoutChart(chart(FILLED, { ...step(1), style: { roughness: 0, fillStyle: 'hachure' } }));
    expect(fills(layout)).toHaveLength(4);
  });

  // The values reach 5 only along an edge, which has no area to fill.
  it('draws no band that holds no value', () => {
    const colorAxis = { type: 'linear', min: 0, max: 8, step: 1 };
    const data = { ...SLOPE, values: [[3, 4, 5], [3, 4, 5], [3, 4, 5]] };
    expect(titles(layoutChart(chart({ ...FILLED, data }, { colorAxis })))).toEqual(['S: 3 to 4', 'S: 4 to 5']);
  });

  // Each fill is a path of its own, before the outline drawn by hand over it.
  it('fills no band past the edge of the values, however rough the drawing', () => {
    const layout = layoutChart(chart(FILLED, { ...step(1), style: { roughness: 3 } }));
    const [left, top] = at(0, 2);
    const [right, bottom] = at(2, 0);
    expect(boundsOfFills(layout)).toEqual(near([left, top, right, bottom]));
  });

  // The bands from 0 to 2 and from 2 to 4 have 1 and 3 in the middle.
  it('colours a band as the colour axis colours its middle value', () => {
    const colorAxis = { type: 'linear', min: 0, max: 4, step: 2, stops: ['#000000', '#ffffff'] };
    const cells = { type: 'raster', data: { x: [0, 1], y: [0, 1], values: [[1, 3], [1, 3]] } };
    expect(fills(layoutChart(chart(FILLED, { colorAxis })))).toEqual(fills(layoutChart(chart(cells, { ...ROOM, colorAxis }))).slice(0, 2));
  });

  it('fills the bands of a classed scale in the colours of its classes', () => {
    const layout = layoutChart(chart(FILLED, { colorAxis: { type: 'linear', scale: 'threshold', breaks: [2], stops: ['#000000', '#ffffff'] } }));
    expect(fills(layout)).toEqual(['#000000', '#ffffff']);
  });

  // The classes of 7 between 0 and 100 are labelled in whole numbers, 14.2857 as 14.
  it('states the ends of the outer bands as finely as the levels beside them', () => {
    const data = { ...SLOPE, values: [[14.1, 20, 30], [40, 50, 60], [70, 80, 85.8]] };
    const drawn = titles(layoutChart(chart({ ...FILLED, data }, { colorAxis: { type: 'linear', scale: 'quantize', classes: 7, min: 0, max: 100 } })));
    expect([drawn[0], drawn[1], drawn.at(-1)]).toEqual(['S: 14', 'S: 14 to 29', 'S: 86']);
  });

  // Rounded to a thousandth of their range, 0.06 is 0.1 and 10.0006 is 10, past the levels beside them.
  it.each([
    ['least', { type: 'linear', scale: 'threshold', breaks: [0.07, 1, 10, 100] }, [[0, 0, 0.06], [2, 0, 150], [0, 2, 0.06], [2, 2, 150]], 0, 'S: 0.07'],
    ['greatest', { type: 'linear', ticks: [5, 10.0004] }, [[0, 0, 0], [2, 0, 10.0006], [0, 2, 0], [2, 2, 10.0006]], -1, 'S: 10.0004'],
  ])('never states the %s value of samples past the other end of its band', (_, colorAxis, data, band, title) => {
    expect(titles(layoutChart(chart({ type: 'contour', data }, { colorAxis }))).at(band)).toBe(title);
  });

  it('states the ends of the outer bands in the format of the colour axis', () => {
    const data = { ...SLOPE, values: [[1200, 1900, 2600], [1200, 1900, 2600], [1200, 1900, 2600]] };
    expect(titles(layoutChart(chart({ ...FILLED, data }, { colorAxis: { type: 'linear', step: 1000, format: { suffix: ' m' } } }))))
      .toEqual(['S: 1,200 m to 2,000 m', 'S: 2,000 m to 2,600 m']);
  });

  it('states the least of a band filled in from samples without rounding noise', () => {
    const data = [[0.1, 0, 0.1], [1, 0, 0.7], [0, 1, 1 / 3], [1, 1.1, 0.9]];
    expect(titles(layoutChart(chart({ type: 'contour', data })))[0]).toMatch(/^S: 0\.\d{1,4} to 0\.2$/);
  });

  it('draws each level once where a step is finer than its values can be told apart', () => {
    const data = { x: [0, 1], y: [0, 1], values: [[1e15 - 1, 1e15], [1e15 - 1, 1e15]] };
    expect(titles(layoutChart(chart({ ...INKED, levels: { step: 0.1 }, data })))).toHaveLength(4);
  });

  it('writes a level whose tick has an empty label as its value', () => {
    expect(titles(layoutChart(chart(LINES, { colorAxis: { type: 'linear', ticks: [{ value: 2, label: '' }] } })))).toEqual(['S: 2']);
  });

  it('colours a line as the colour axis colours its level', () => {
    const colorAxis = { type: 'linear', min: 0, max: 4, step: 1, stops: ['#000000', '#ffffff'] };
    expect(strokes(layoutChart(chart(LINES, { colorAxis })), 'S: 1')).toEqual(['#404040']);
  });

  it('leaves the outline of a filled contour beside lines coloured by value', () => {
    const outlined = { ...FILLED, name: 'Filled', style: { stroke: '#ff0000' } };
    expect(strokes(layoutChart(chart([outlined, LINES], step(2))), 'Filled: 0 to 2')).toContain('#ff0000');
  });

  it('fills no part of a line under a chart style with a fill', () => {
    expect(fills(layoutChart(chart(INKED_AT_1, { style: { fill: '#ff0000' } })))).toEqual([]);
  });

  it('leaves a gap open', () => {
    const gapped = { ...SLOPE, values: [[null, 2, 4], [0, 2, 4], [0, 2, 4]] };
    expect(contourAt1(gapped)).toEqual(line([[0.5, 2], [0.5, 1], [0.5, 0.5]]));
  });

  it('draws nothing of a field that is all gaps', () => {
    expect(titles(layoutChart(chart([{ ...FILLED, data: grid(3, 3, null) }, { ...RASTER, name: 'R' }], ROOM)))).not.toContainEqual(expect.stringMatching(/^S:/));
  });

  it('writes each level on its line', () => {
    expect(texts(layoutChart(chart({ ...INKED, levels: [1.5, 2.5], dataLabels: true })))).toEqual(expect.arrayContaining(['1.5', '2.5']));
  });

  // Both lines run up the plot, so the middle of each is halfway up.
  it('writes a level in the middle of its line', () => {
    expect(written('2.5', { ...INKED, levels: [2.5] })).toEqual([near(at(1.25, 1))]);
  });

  it('writes a level on a white plate', () => {
    expect(plainFills(layoutChart(chart(INKED_AT_1)))).not.toContain('#ffffff');
    expect(plainFills(layoutChart(chart({ ...INKED_AT_1, dataLabels: true })))).toContain('#ffffff');
  });

  // The line at 1 runs up the plot at 0.5; another cuts off the corner at 2, 2.
  it('writes a level on the longest of its lines', () => {
    const data = { ...SLOPE, values: [[0, 2, 2], [0, 2, 2], [0, 2, 0]] };
    expect(written('1', { ...INKED_AT_1, data })).toEqual([near(at(0.5, 1))]);
  });

  // A ridge between two lines at 1, as long as each other, at 0.5 and 1.5.
  it('writes a level on the first of two lines as long', () => {
    const data = { ...SLOPE, values: [[0, 2, 0], [0, 2, 0], [0, 2, 0]] };
    expect(written('1', { ...INKED_AT_1, data })).toEqual([near(at(1.5, 1))]);
  });

  // The line at 1 round a peak of 10 starts below it, at 1, 0.1, so half its way round is above it.
  it('writes a level halfway round a closed line', () => {
    const data = { ...SLOPE, values: [[0, 0, 0], [0, 10, 0], [0, 0, 0]] };
    expect(written('1', { ...INKED_AT_1, data })).toEqual([near(at(1, 1.9))]);
  });

  // The lines at 2 and 2.1 stand at 1 and 1.05, under a label apart.
  it.each([
    ['another', { ...INKED, levels: [2, 2.1] }],
    ['one of another series', [{ ...INKED, levels: [2] }, { ...INKED, name: 'T', levels: [2.1] }]],
  ])('writes a level further along its line where %s is written in the middle', (_, series) => {
    expect([written('2', series), written('2.1', series)]).toEqual([[near(at(1, 1))], [near(at(1.05, 1.5))]]);
  });

  it.each([
    ['a listed tick by its own label', { type: 'linear', ticks: [{ value: 2, label: 'Sea level' }] }, 'Sea level'],
    ['a listed tick without one in the axis’ format', { type: 'linear', ticks: [2], format: { suffix: ' m' } }, '2 m'],
    ['a class boundary as the legend does', { type: 'linear', min: 0, max: 4, scale: 'quantize', classes: 3 }, '1.3'],
  ])('writes %s, on the line and in its tooltip', (_, colorAxis, label) => {
    const layout = layoutChart(chart({ ...LINES, dataLabels: true }, { colorAxis }));
    expect(texts(layout)).toContain(label);
    expect(titles(layout)).toContain(`S: ${label}`);
  });

  it('names a band by its levels as they are written', () => {
    const colorAxis = { type: 'linear', ticks: [{ value: 2, label: 'Sea level' }] };
    expect(titles(layoutChart(chart(FILLED, { colorAxis })))).toEqual(['S: 0 to Sea level', 'S: Sea level to 4']);
  });

  it('writes the levels of a filled contour on the lines between its bands', () => {
    expect(written('2', { ...FILLED, dataLabels: true }, step(2))).toEqual([near(at(1, 1))]);
  });

  it('adds no marks to a filled contour for its levels', () => {
    expect(titles(layoutChart(chart({ ...FILLED, dataLabels: true }, step(2))))).toEqual(titles(layoutChart(chart(FILLED, step(2)))));
  });

  // Its line stands 0.02 from the left edge of the plot, where half a label would lie outside it.
  it('leaves a level unwritten where its label would leave the plot', () => {
    expect(texts(layoutChart(chart({ ...INKED, levels: [0.04], dataLabels: true })))).not.toContain('0.04');
  });

  it('writes the levels of every contour over the lines of all of them, and under what comes later', () => {
    const across = { ...SLOPE, values: [[0, 0, 0], [2, 2, 2], [4, 4, 4]] };
    const series = [{ ...INKED, levels: [2], dataLabels: true }, { ...INKED, name: 'T', data: across, levels: [2] }, { type: 'scatter', name: 'U', data: [[1, 1]] }];
    expect(everyTitle(layoutChart(chart(series))).slice(0, 4)).toEqual(['S: 2', 'T: 2', '2', 'U: 1, 1']);
  });

  it('writes the levels of a filled contour over the lines of a later one', () => {
    const series = [{ ...FILLED, dataLabels: true }, { ...INKED_AT_1, name: 'T' }];
    expect(everyTitle(layoutChart(chart(series, step(2)))).slice(0, 4)).toEqual(['S: 0 to 2', 'S: 2 to 4', 'T: 1', '2']);
  });

  // Both lines stand at 0.625, and in the middle of the second its level would lie on that of the first.
  it('keeps a level clear of one written before a fill', () => {
    const labelled = { ...INKED, levels: [1.25], dataLabels: true };
    const layout = layoutChart(chart([labelled, { ...RASTER, name: 'T' }, { ...labelled, name: 'U' }], ROOM));
    expect(placesOf(layout, '1.25')).toEqual([near(at(0.625, 1, ROOM.axes)), near(at(0.625, 1.5, ROOM.axes))]);
  });

  it.each([
    ['a filled contour', { ...FILLED, name: 'T' }],
    ['a raster', { ...RASTER, name: 'T' }],
  ])('covers a level with its line under %s that comes later', (_, over) => {
    const order = everyTitle(layoutChart(chart([{ ...INKED_AT_1, dataLabels: true }, over, { ...INKED_AT_1, name: 'U' }], { ...ROOM, ...step(4) })));
    expect(order.slice(0, 3)).toEqual(['S: 1', '1', expect.stringMatching(/^T: /)]);
  });

  it('writes the levels of a contour before one that draws nothing', () => {
    expect(texts(layoutChart(chart([{ ...INKED, levels: [2.5], dataLabels: true }, { ...INKED_AT_1, name: 'T', data: grid(3, 3, null) }])))).toContain('2.5');
  });

  it('writes a level once, though a raster and another contour come after it', () => {
    const series = [{ ...INKED, levels: [1.25], dataLabels: true }, { ...RASTER, name: 'T' }, { ...INKED_AT_1, name: 'U' }];
    expect(placesOf(layoutChart(chart(series, ROOM)), '1.25')).toHaveLength(1);
  });

  // What is held back stays in memory while later contours are traced, and samples can fill in 90,000 places for each
  // series. No value reaches 9, so that level has no line.
  it('holds back only the plate and the text of each level that has a line', () => {
    expect(heldBack({ ...INKED, levels: [1, 9], dataLabels: true })).toEqual([
      { kind: 'sketch', sketch: expect.any(Object) }, { kind: 'text', text: expect.objectContaining({ text: '1' }), fill: INK },
    ]);
  });

  it('holds back nothing of a series without labels', () => {
    expect(heldBack(INKED_AT_1)).toEqual([]);
  });

  it('leaves a level unwritten where its line is under three times as long as its label', () => {
    const peak = { ...SLOPE, values: [[0, 0, 0], [0, 100.01, 0], [0, 0, 0]] };
    expect(texts(layoutChart(chart({ ...INKED, data: peak, levels: [99.5], dataLabels: true })))).not.toContain('99.5');
  });
});

describe('raster series', () => {
  it('draws neighbours of one colour in a row as one mark that names their range', () => {
    const colorAxis = { type: 'linear', scale: 'threshold', breaks: [2] };
    const data = { x: [0, 1, 2], y: [0, 1], values: [[1, 1.4, 3], [2, 2.5, null]] };
    expect(titles(layoutChart(chart({ type: 'raster', data }, { ...ROOM, colorAxis })))).toEqual(['S: 1 to 1.4', 'S: 3', 'S: 2 to 2.5']);
  });

  it('leaves a gap between two cells of one colour', () => {
    const data = { x: [0, 1, 2], y: [0, 1], values: [[1, null, 1], [1, 1, 1]] };
    expect(titles(layoutChart(chart({ type: 'raster', data }, ROOM)))).toEqual(['S: 1', 'S: 1', 'S: 1']);
  });

  it('states a given value as it is given', () => {
    const [grid, nearest] = [{ x: [0, 1], y: [0, 1], values: [[1.23456789, 1000], [1000, 1000]] }, [[0, 0, 1.23456789], [2, 2, 1000]]];
    expect(titles(layoutChart(chart({ type: 'raster', data: grid }, ROOM)))).toContain('S: 1.23456789');
    expect(titles(layoutChart(chart({ type: 'raster', columns: 2, interpolate: 'nearest', data: nearest })))).toContain('S: 1.23456789');
  });

  // The cell of 2 reaches halfway to its neighbours at 0 and 6, and half a unit more to cover the seams.
  it('draws each cell from halfway to its neighbours', () => {
    const axes = { x: { type: 'linear', min: -1, max: 9 }, y: { type: 'linear', min: -1, max: 3 } };
    const layout = layoutChart(chart({ type: 'raster', data: { x: [0, 2, 6], y: [0, 2], values: [[1, 5, 9], [1, 1, 1]] } }, { axes }));
    const [from, to] = [at(1, 1, axes), at(4, -1, axes)];
    expect(boundsOf(layout, 'S: 5')).toEqual(near([from[0] - 0.5, from[1] - 0.5, to[0] + 0.5, to[1] + 0.5]));
  });

  // A log axis places 1, 10 and 100 where a linear one places 0, 1 and 2, and a square-root axis 0, 1 and
  // 4, or -1, 0 and 1 where a linear one places -1, 0 and 1. Their ends lie half a step past the first and last.
  it.each([
    ['log', { type: 'log', min: 1 / Math.sqrt(10), max: 100 * Math.sqrt(10) }, [1, 10, 100]],
    ['square-root', { type: 'sqrt', min: -0.25, max: 6.25 }, [0, 1, 4]],
    ['square-root', { type: 'sqrt', min: -2.25, max: 2.25 }, [-1, 0, 1]],
  ])('draws cells that meet halfway on the plot on a %s axis', (_, x, places) => {
    const drawn = layoutChart(chart({ ...RASTER, data: { ...SLOPE, x: places } }, { axes: { ...ROOM.axes, x: { ...x, hidden: true } } }));
    const twin = layoutChart(chart(RASTER, { axes: { ...ROOM.axes, x: { type: 'linear', min: -0.5, max: 2.5, hidden: true } } }));
    expect([boundsOf(drawn, 'S: 0'), boundsOf(drawn, 'S: 2'), boundsOf(drawn, 'S: 4')])
      .toEqual([near(boundsOf(twin, 'S: 0')), near(boundsOf(twin, 'S: 2')), near(boundsOf(twin, 'S: 4'))]);
  });

  // Cells round 1 and 100 reach from 1 / √10 to 100 √10, and cells round 0 and 4 from -0.25 to 6.25: the axes
  // run on to the next ticks.
  it.each([
    ['log', [1, 10, 100], ['0.1', '1,000']],
    ['sqrt', [0, 1, 4], ['-1', '7']],
  ])('reaches a free %s axis past the outer cells', (type, x, ends) => {
    expect(texts(layoutChart(chart({ ...RASTER, data: { ...SLOPE, x } }, { axes: { x: { type }, y: HIDDEN } })))).toEqual(expect.arrayContaining(ends));
  });

  it.each([
    ['contour', 'x', { x: { type: 'linear' }, y: HIDDEN }],
    ['contour', 'y', { x: HIDDEN, y: { type: 'linear' } }],
    ['raster', 'x', { x: { type: 'linear' }, y: HIDDEN }],
    ['raster', 'y', { x: HIDDEN, y: { type: 'linear' } }],
  ])('fits the free axis of a %s on %s to its places', (type, key, axes) => {
    const shown = texts(layoutChart(chart({ type, data: { ...SLOPE, [key]: [50, 60, 70] } }, { axes })));
    expect(shown).toContain('70');
    expect(shown).not.toContain('0');
  });

  // By rounding alone, the edge of the first cell would lie below the axis' end or that of the last above it.
  it.each([
    ['decimal', { type: 'linear', min: 0.1, max: 0.4 }, [0.15, 0.25, 0.35]],
    ['decimal', { type: 'linear', min: 0, max: 0.36 }, [0.09, 0.27]],
    ['far-off', { type: 'linear', min: 2000.05, max: 2000.35 }, [2000.1, 2000.2, 2000.3]],
    ['third', { type: 'linear', min: 1 / 3, max: 5 / 3 }, [2 / 3, 4 / 3]],
    ['log', { type: 'log', min: 0.1, max: 8.1 }, [0.3, 2.7]],
    ['log', { type: 'log', max: 1e5 }, [1e-10, 1]],
    ['square-root', { type: 'sqrt', min: 0, max: 0.32 }, [0.02, 0.18]],
  ])('fits an axis fixed at its outer cells’ edges, on a %s axis', (_, x, places) => {
    const values = [places, places];
    expect(laying(chart({ type: 'raster', data: { x: places, y: [0, 1], values } }, { axes: { ...FREE.axes, x } }))).not.toThrow();
  });

  it('takes cells narrower than any decimal writes', () => {
    const data = { x: [0, 1e-110], y: [0, 1], values: [[1, 2], [1, 2]] };
    expect(laying(chart({ type: 'raster', data }, { axes: { ...FREE.axes, x: { type: 'linear', min: -1, max: 1 } } }))).not.toThrow();
  });

  it('ends a free axis at its outer cells’ edges where they are ticks', () => {
    const data = { x: [0.05, 0.15, 0.25, 0.35, 0.45, 0.55], y: [0, 1], values: [[0, 0, 0, 0, 0, 0], [0, 0, 0, 0, 0, 0]] };
    const written = texts(layoutChart(chart({ type: 'raster', data }, { axes: { x: { type: 'linear' }, y: { type: 'linear', hidden: true } } })));
    expect(written).toContain('0.6');
    expect(written).not.toContain('0.7');
  });

  it.each([
    ['x', { x: { type: 'linear' }, y: HIDDEN }],
    ['y', { x: HIDDEN, y: { type: 'linear' } }],
  ])('reaches its %s axis past the outer cells', (_, axes) => {
    expect(texts(layoutChart(chart(RASTER, { axes })))).toEqual(expect.arrayContaining(['-0.5', '2.5']));
  });

  it.each([
    ['the chart', {}, { style: ROUGH }],
    ['the series', { style: ROUGH }, {}],
  ])('draws its cells crisp and filled, whatever the style of %s', (_, series, options) => {
    const rough = layoutChart(chart({ ...RASTER, ...series }, { ...ROOM, ...options }));
    expect([firstPath(rough, 'S: 2'), pathCounts(rough, 'S: 2')]).toEqual([firstPath(layoutChart(chart(RASTER, ROOM)), 'S: 2'), [1]]);
  });

  it('shares the colour axis with contour lines', () => {
    const layout = layoutChart(chart([{ ...RASTER, name: 'R' }, { ...LINES, data: { ...SLOPE, values: [[4, 6, 8], [4, 6, 8], [4, 6, 8]] } }], { ...ROOM, ...step(2) }));
    expect(titles(layout)).toEqual(['R: 0', 'R: 2', 'R: 4', 'R: 0', 'R: 2', 'R: 4', 'R: 0', 'R: 2', 'R: 4', 'S: 6']);
  });
});

describe('fields filled in from samples', () => {
  it('draws the contour of the plane through its samples', () => {
    const layout = layoutChart(chart({ ...INKED, data: CORNERS, levels: [1] }));
    const [left, , right] = boundsOf(layout, 'S: 1');
    const [x] = at(0.5, 0);
    expect([left, right]).toEqual([expect.closeTo(x, 1), expect.closeTo(x, 1)]);
  });

  // Two columns, whose middles are a quarter and three quarters of the way across the samples.
  it.each([
    ['linear', ['S: 1', 'S: 3']],
    ['nearest', ['S: 0', 'S: 4']],
  ])('fills in a raster by the %s rule', (interpolate, expected) => {
    expect([...new Set(titles(layoutChart(chart({ type: 'raster', columns: 2, interpolate, data: CORNERS }))))]).toEqual(expected);
  });

  // The middle of the bottom left cell is as near to the sample left of it as to the one right of it.
  it.each([
    ['left', [[0, 0, 1], [1, 0, 3], [2, 2, 5]], 'S: 1'],
    ['right', [[1, 0, 3], [0, 0, 1], [2, 2, 5]], 'S: 3'],
  ])('takes the first of two samples as near, the %s one', (_, data, expected) => {
    expect(titles(layoutChart(chart({ type: 'raster', columns: 2, interpolate: 'nearest', data })))).toContain(expected);
  });

  // The plot is about 1.4 times as wide as it is high; a row of one value is one mark.
  it('fills in as many rows as make its cells nearly square', () => {
    expect(titles(layoutChart(chart({ type: 'raster', columns: 4, data: FLAT })))).toEqual(['S: 1', 'S: 1', 'S: 1']);
  });

  it('fills in at most 300 rows', () => {
    expect(filledIn([[0, 0, 1], [0.01, 5, 2]], 'nearest', 60, 'in-cells').rows).toBe(300);
  });

  // Four columns by three rows: the first place of the middle row, the fifth, lies halfway between the first two.
  it('takes the first of two samples one above another as near', () => {
    expect(filledIn([[0, 0, 1], [0, 2, 2], [2, 1, 3]], 'nearest', 4, 'at-places').values[4]).toBe(1);
    expect(filledIn([[0, 2, 2], [0, 0, 1], [2, 1, 3]], 'nearest', 4, 'at-places').values[4]).toBe(2);
  });

  // By rounding alone, a cell on the side two of these triangles share would lie in neither.
  it('fills in every cell between the samples', () => {
    expect(gapsIn(filledIn([[0, 0, 1], [2, 0, 1], [0, 2, 1], [2, 2, 1], [0.75, 0.5, 1], [1.25, 1, 1]], 'linear', 8, 'in-cells'))).toEqual([]);
  });

  it('fills in the places along the edges of the samples', () => {
    expect(gapsIn(filledIn([[0, 0, 1], [2, 0, 1], [0, 2, 1], [2, 2, 1]], 'linear', 8, 'at-places'))).toEqual([]);
  });

  // By rounding alone, some places at 2 across or up would lie a hair under 10, and draw a sliver below it.
  it('fills in the edge of a flat stretch as its value, so that nothing crosses a level there', () => {
    const colorAxis = { type: 'linear', min: 0, max: 40, step: 10 };
    expect(titles(layoutChart(chart({ type: 'contour', columns: 70, data: STAIRS }, { ...FREE, colorAxis })))).toEqual(['S: 10 to 20', 'S: 20 to 30', 'S: 30']);
    expect(titles(layoutChart(chart({ ...INKED, columns: 70, levels: [10], data: STAIRS }, FREE)))).toEqual([]);
  });

  // Each triangle has two corners of its least value, or its only one, at a place that the arithmetic alone
  // would fill in a hair under it.
  it.each([
    ['the side to the third corner', 10, 19, [[0, 0, 10], [2, 1, 10], [2, 0, 30]]],
    ['the side from the third corner', 10, 7, [[0, 2, 10], [1, 0, 10], [1, 2, 30]]],
    ['a side a hair outside it', 10, 17, [[0, 1, 10], [0, 2, 10], [1, 0, 30]]],
    ['its first corner', 0.1, 9, [[0.5, 0, 0.1], [0.5, 1, 0.1], [1, 0, 0.7]]],
    ['its second corner', 0.1, 6, [[2, 1, 0.7], [0, 1, 0.1], [1.5, 0, 0.7]]],
    ['its third corner', 0.1, 7, [[2.6, 2.5, 0.7], [2.3, 2.5, 0.1], [2.7, 2.1, 0.7], [2.7, 2.7, 0.1]]],
  ] as const)('fills in %s of a triangle as the value there', (_, least, columns, points) => {
    expect(under(least, filledIn(points, 'linear', columns, 'at-places'))).toEqual([]);
  });

  it('fills in samples of one value as that value, so that nothing crosses a level there', () => {
    expect(titles(layoutChart(chart({ ...INKED, data: LEVEL_GROUND, levels: [0.1] })))).toEqual([]);
  });

  // Between two samples one above the other, the nearer to each row; past them, the one to the right.
  it('fills in the nearest of samples one above another', () => {
    const data = [[0, 0, 1], [0, 2, 2], [2, 1, 3]];
    expect(titles(layoutChart(chart({ type: 'raster', columns: 2, interpolate: 'nearest', data })))).toEqual(['S: 2', 'S: 3', 'S: 1', 'S: 3']);
  });

  // Of two cells in each of two rows over the box round a right triangle, the one beyond its long side is
  // empty; the two on that side count as inside.
  it('fills in nothing outside the samples by the linear rule', () => {
    const corner = [[0, 0, 1], [2, 0, 1], [0, 2, 1]];
    const layout = layoutChart(chart({ type: 'raster', columns: 2, data: corner }));
    expect(titles(layout)).toEqual(['S: 1', 'S: 1']);
  });

  // The middle of the middle cell is 1.5, but the arithmetic gives 1.5000000000000004.
  it('states a filled-in value without the rounding of its arithmetic', () => {
    const across = [[0, 0, 0], [3, 0, 3], [0, 3, 0], [3, 3, 3]];
    const axes = { x: { type: 'linear' }, y: { type: 'linear' } };
    expect([...new Set(titles(layoutChart(chart({ type: 'raster', columns: 3, data: across }, { axes }))))]).toEqual(['S: 0.5', 'S: 1.5', 'S: 2.5']);
  });

  // Four columns by three rows, the first row nearest to y = 0. The seven samples along y = 2 are far from it,
  // where only those at either end of y = 0 are near.
  it('fills in the nearest of samples whose reach along a row changes from row to row', () => {
    const data = [[0, 0, 1], [0.4, 2, 2], [0.6, 2, 3], [0.8, 2, 4], [1, 2, 5], [1.2, 2, 6], [1.4, 2, 7], [1.6, 2, 8], [2, 0, 9]] as const;
    expect([...filledIn(data, 'nearest', 4, 'in-cells').values]).toEqual([1, 1, 9, 9, 2, 4, 6, 8, 2, 4, 6, 8]);
  });

  it('states a filled-in value to a thousandth of its samples’ range, or finer', () => {
    const thirds = [[0, 0, 0], [2, 0, 1 / 3], [0, 2, 0], [2, 2, 1 / 3]];
    expect([...new Set(titles(layoutChart(chart({ type: 'raster', columns: 2, data: thirds }))))]).toEqual(['S: 0.0833', 'S: 0.25']);
  });
});

describe('the legend of a field', () => {
  it('shows contour lines as a line, and a filled contour as a box', () => {
    expect([legendLine(INKED_AT_1), legendLine(FILLED)]).toEqual([true, false]);
  });

  it('names lines of one colour', () => {
    expect(texts(layoutChart(chart({ ...INKED, levels: [1] }, { legend: 'top' })))).toContain('S');
  });

  it.each(['contour', 'raster'])('adds no swatch for a gap in a %s', (type) => {
    const data = { ...SLOPE, values: [[null, 2, 4], [0, 2, 4], [0, 2, 4]] };
    const shown = texts(layoutChart(chart({ type, data }, { ...ROOM, legend: 'top', colorAxis: { type: 'linear', title: 'Metres' } })));
    expect(shown).toContain('Metres');
    expect(shown).not.toContain('no value');
  });

  it.each([['a filled contour', FILLED], ['contour lines', LINES], ['a raster', RASTER]])('leaves %s to the ramp of the colour axis', (_, series) => {
    const shown = texts(layoutChart(chart(series, { ...ROOM, legend: 'top', colorAxis: { type: 'linear', title: 'Metres' } })));
    expect(shown).toContain('Metres');
    expect(shown).not.toContain('S');
  });
});

describe('the format of the levels of one colour', () => {
  const PRESSURE = { ...INKED, dataLabels: true, data: { x: [0, 2], y: [0, 2], values: [[1000, 1010], [1000, 1010]] } };

  it('writes labels and tooltips', () => {
    const layout = layoutChart(chart({ ...PRESSURE, levels: [1005.5], format: { thousandsSeparator: '.', decimalSeparator: ',', suffix: ' hPa' } }));

    expect([titles(layout), placesOf(layout, '1.005,5 hPa').length]).toEqual([['S: 1.005,5 hPa'], 1]);
  });

  it.each([
    ['a listed level', { levels: [1002, 1005.5], format: { decimals: 0 } }, 'series[0].levels[1]', 'is 1005.5, which series[0].format.decimals 0 writes as 1,006'],
    ['a step', { levels: { step: 2.5 }, format: { decimals: 0 } }, 'series[0].levels.step', 'is 2.5, which series[0].format.decimals 0 writes as 3'],
    ['a level finer than any label', { levels: [1e-21, 1005] }, 'series[0].levels[0]', 'must have at most 20 decimals'],
    ['an unknown key', { levels: [1005], format: { places: 1 } }, 'series[0].format', 'has an unknown key, "places"'],
  ])('refuses a level it cannot write exactly, and what no format has: %s', (_, options, path, message) => {
    expect(laying(chart({ ...PRESSURE, ...options }))).toThrow(expect.objectContaining({ path, message: expect.stringContaining(message) }));
  });

  it('takes decimals that write every level', () => {
    expect(titles(layoutChart(chart({ ...PRESSURE, levels: { step: 2.5 }, format: { decimals: 1 } })))).toEqual(['S: 1,002.5', 'S: 1,005.0', 'S: 1,007.5']);
  });
});

describe('field validation', () => {
  it.each([
    ['columns for a grid', gridColumns, {}, 'series[0].columns is for samples: a grid gives its own columns, and a value at each'],
    ['an interpolation for a grid', { ...RASTER, interpolate: 'nearest' }, {}, 'series[0].interpolate is for samples: a grid gives its own columns, and a value at each'],
    ['levels for a filled contour', filledLevels, {}, 'series[0].levels is for lines of one colour: set the levels on colorAxis, by its step, ticks or a classed scale'],
    ['a format for a filled contour', filledFormat, {}, 'series[0].format is for lines of one colour: set how the levels are written on colorAxis.format'],
    ['a format for lines without a color', noColorFormat, {}, 'series[0].format is for lines of one colour: set how the levels are written on colorAxis.format'],
    ['levels for lines without a color', noColor, {}, 'series[0].levels is for lines of one colour: give the series a color, or set the levels on colorAxis, by its step, ticks or a classed scale'],
    ['a color for a filled contour', recoloured, {}, 'series[0].color is not allowed'],
    ['lines of one colour without levels', INKED, {}, 'series[0].levels is missing: lines with a color of their own are off the colour axis, so they give their own levels'],
    ['levels out of order', { ...INKED, levels: [1, 3, 3] }, {}, 'series[0].levels[2] must be greater than the level before it (3), got 3'],
    ['a step of too many levels', { ...INKED, levels: { step: 0.01 } }, {}, 'series[0].levels.step gives 401 levels from 0 to 4, more than 100'],
    ['a step of no size', { ...INKED, levels: { step: 0 } }, {}, 'series[0].levels.step must be a number above 0'],
    ['a colour axis of too many levels', LINES, step(0.01), 'colorAxis.step gives 399 contour levels, more than 100'],
    ['columns that turn back', { ...FILLED, data: { ...SLOPE, x: [0, 2, 1] } }, {}, 'series[0].data.x[2] must keep increasing or keep decreasing, but 1 follows 2'],
    ['two rows at one place', { ...FILLED, data: { ...SLOPE, y: [2, 1, 1] } }, {}, 'series[0].data.y[2] must keep increasing or keep decreasing, but 1 follows 1'],
    ['a grid of one column', { ...FILLED, data: { x: [0], y: [0, 1], values: [[1], [1]] } }, {}, 'series[0].data.x must have 2 to 100000 entries, got 1'],
    ['a row short of a value', { ...FILLED, data: { ...SLOPE, values: [[1, 1, 1], [1, 1], [1, 1, 1]] } }, {}, 'series[0].data.values[1] must have 3 entries, got 2'],
    ['a gap that is not null', { ...RASTER, data: { ...SLOPE, values: [[NaN, 2, 4], [0, 2, 4], [0, 2, 4]] } }, ROOM, 'series[0].data.values[0][0] must be a number from -1e15 to 1e15 or null for a gap, got NaN'],
    ['a row too few', { ...RASTER, data: { ...SLOPE, values: [[1, 1, 1], [1, 1, 1]] } }, {}, 'series[0].data.values must have 3 entries, got 2'],
    ['two samples at one spot', { ...RASTER, data: [[0, 0, 1], [1, 1, 2], [0, 0, 3]] }, {}, 'series[0].data[2] is drawn at the same spot as data[0]: a field needs its samples apart'],
    ['samples along one axis', { ...RASTER, data: [[0, 1, 1], [1, 1, 2], [2, 1, 3]] }, {}, 'series[0].data needs samples spread along both axes'],
    ['samples whose triangles are too thin to fill in a cell', { ...FILLED, data: STRIP }, FREE, "series[0].data has samples whose triangles cover no cell at 60 columns: give more columns, or interpolate 'nearest'"],
    ['samples whose triangles are too thin to fill in a place', { ...RASTER, data: THIN, columns: 3 }, FREE, "series[0].data has samples whose triangles cover no cell at 3 columns: give more columns, or interpolate 'nearest'"],
    ['an end that cuts the outer cells of a raster', RASTER, { axes: { ...ROOM.axes, x: { type: 'linear', min: 0 } } }, 'axes.x.min is 0, but the data reach -0.5'],
    ['samples on one line, for triangles', { ...RASTER, data: [[0, 0, 1], [1, 1, 2], [2, 2, 3]] }, {}, 'series[0].data needs at least 3 samples that are not all on one line, to join them in triangles'],
    ['too many samples', { ...RASTER, data: samples(2001) }, {}, 'series[0].data must have 2 to 2000 entries, got 2001'],
    ['a lone sample', { ...RASTER, data: [[0, 0, 1]] }, {}, 'series[0].data must have 2 to 2000 entries, got 1'],
    ['too many columns', { ...RASTER, data: CORNERS, columns: 301 }, {}, 'series[0].columns must be an integer from 2 to 300, got 301'],
    ['data that are neither a grid nor samples', { ...RASTER, data: 3 }, {}, 'series[0].data must be a grid { x, y, values } or a list of [x, y, value] samples, got 3'],
    ['levels that are neither a step nor a list', { ...INKED, levels: 3 }, {}, 'series[0].levels must be { step } or a list of levels, got 3'],
    ['a cell past the most a linear axis shows', { ...RASTER, data: { ...SLOPE, x: [-1e15, 0, 1] } }, FREE, 'series[0].data.x has a cell round an outer place that reaches past what axes.x can show'],
    ['a cell past the last year', { ...RASTER, data: { ...SLOPE, y: ['9997-01-01', '9998-01-01', '9999-12-01'] } }, { axes: { ...FREE.axes, y: { type: 'time' } } }, 'series[0].data.y has a cell round an outer place that reaches past what axes.y can show'],
    ['a cell before the first year', { ...RASTER, data: { ...SLOPE, y: ['0000-01-02', '0001-01-01', '0002-01-01'] } }, { axes: { ...FREE.axes, y: { type: 'time' } } }, 'series[0].data.y has a cell round an outer place that reaches past what axes.y can show'],
    ['dates that turn back', { ...FILLED, data: { ...SLOPE, x: ['2026-01-02', '2026-01-03', '2026-01-01'] } }, { axes: { ...FREE.axes, x: { type: 'time' } } }, 'series[0].data.x[2] must keep increasing or keep decreasing, but 2026-01-01 follows 2026-01-03'],
    ['an end that cuts a contour', FILLED, { axes: { ...FREE.axes, x: { type: 'linear', max: 1 } } }, 'axes.x.max is 1, but the data reach 2'],
    ['a cell below the least a log axis shows', { ...RASTER, data: { ...SLOPE, x: [1e-20, 1, 2] } }, { axes: { ...FREE.axes, x: { type: 'log' } } }, 'series[0].data.x has a cell round an outer place that reaches past what axes.x can show'],
    ['a stroke over lines coloured by value', { ...LINES, style: { stroke: '#ff0000' } }, {}, 'series[0].style.stroke is not allowed: the colour axis colours it by value'],
    ['a chart stroke over lines coloured by value', LINES, { style: { stroke: '#ff0000' } }, 'style.stroke is not allowed: the lines of series[0] are coloured by value, through the colour axis'],
    ['a chart stroke over lines coloured by value beside a filled contour', [FILLED, { ...LINES, name: 'Lines' }], { style: { stroke: '#ff0000' } }, 'style.stroke is not allowed: the lines of series[1] are coloured by value, through the colour axis'],
    ['a colour axis with only lines of one colour', INKED_AT_1, step(1), 'colorAxis needs a series coloured by value: heatmap, polarHeatmap, calendar, horizon, contour without a color, raster'],
  ])('rejects %s', (_, series, options, message) => {
    expect(laying(chart(series, options))).toThrow(`Invalid chart: ${message}`);
  });

  it.each([
    ['lines', MANY_LEVELS, {}],
    ['bands', MANY_BANDS, { colorAxis: { type: 'linear', min: 0, max: 60, ticks: HUNDRED } }],
    ['lines beside gaps', RIDDLED, {}],
  ])('stops a chart whose %s would be traced through too many cells', { timeout: 30_000 }, (_, series, options) => {
    expect(laying(chart(series, { ...FREE, width: 1000, height: 1000, ...options }))).toThrow('Drawing too complex (more than 100000000 cells traced for contours)');
  });

  // 99 series write 9,900 levels.
  it('counts each level it writes once toward the most labels a chart can have', { timeout: 30_000 }, () => {
    expect(laying(chart([...labelledStrips(99), labelledPoints(100)], VAST))).not.toThrow();
    expect(laying(chart([...labelledStrips(99), labelledPoints(101)], VAST))).toThrow('Drawing too complex (more than 10000 data labels, text marks and images)');
  });

  it('draws samples along a path by the nearest', () => {
    expect(titles(layoutChart(chart({ ...FILLED, interpolate: 'nearest', data: STRIP }, FREE)))).not.toEqual([]);
  });

  it('counts every crossing of a grid before reading its values', () => {
    expect(laying(chart({ ...RASTER, data: unread(400, 251) }))).toThrow(expect.objectContaining({ path: 'series' }));
  });

  it('draws the edges between bands in the style of the series', () => {
    expect(strokes(layoutChart(chart({ ...FILLED, style: { stroke: '#aa0000' } }, step(2))), 'S: 0 to 2')).toEqual(['none', '#aa0000']);
  });

  it('takes a stroke for the edges between the bands of a filled contour', () => {
    expect(strokes(layoutChart(chart(FILLED, { ...step(1), style: { roughness: 0, stroke: '#ff0000' } })), 'S: 0 to 1')).toContain('#ff0000');
  });

  it('takes data typed as a grid or samples', () => {
    expect(titles(layoutChart(chart(passedOn(SLOPE), ROOM)))).toHaveLength(9);
  });

  it('takes a raster of a grid on a time axis', () => {
    const data = { ...SLOPE, x: ['2026-01-01', '2026-01-02', '2026-01-03'] };
    expect(titles(layoutChart(chart({ ...RASTER, data }, { axes: { ...ROOM.axes, x: { type: 'time' } } })))).toHaveLength(9);
  });

  it('takes a raster of samples on two time axes', () => {
    const data = [['2026-01-01', '2026-02-01', 1], ['2026-01-02', '2026-02-02', 2], ['2026-01-03', '2026-02-01', 3]];
    const axes = { x: { type: 'time' }, y: { type: 'time' } };
    expect(titles(layoutChart(chart({ type: 'raster', columns: 3, interpolate: 'nearest', data }, { axes })))).toContain('S: 2');
  });

  it('takes a raster of samples on a log axis', () => {
    const data = [[1, 0, 1], [10, 2, 2], [100, 0, 3]];
    expect(mark(layoutChart(chart({ type: 'raster', columns: 3, interpolate: 'nearest', data }, { axes: { ...AXES, x: { type: 'log' } } })), 'S: 2')).toBeDefined();
  });
});
