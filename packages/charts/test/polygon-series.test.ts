import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartLayout, type ChartPolygon, type ChartSpec, type PolygonSeries } from '@borrowdale/charts';
import { legendEntries } from '../src/layout.js';
import { polygonContains } from '../src/polygon.js';
import { checkChart } from '../src/validate.js';
import { boundsOf, firstPath, laying, paintsOf, pathCounts, titles } from './support/layout.js';

// Every chart here is 400 by 300, drawn without roughness, on axes of 0 to 10 across and up.
const TEN = { type: 'linear', min: 0, max: 10 };
const chart = (data: unknown, options: object = {}): ChartSpec => ({
  width: 400, height: 300, legend: 'none', style: { roughness: 0 }, axes: { x: TEN, y: TEN }, series: [{ type: 'polygon', name: 'S', data }], ...options,
}) as unknown as ChartSpec;
const SQUARE = [[1, 1], [9, 1], [9, 9], [1, 9]] as const;
const HOLE = [[3, 3], [7, 3], [7, 7], [3, 7]] as const;
// Typed by the public names, so the typecheck of the tests fails without their exports.
const WITH_HOLE: ChartPolygon = { name: 'Ring', points: SQUARE, holes: [HOLE] };
const SERIES: PolygonSeries = { type: 'polygon', name: 'S', data: [WITH_HOLE] };
/** A ring that throws an error of its own where a corner is read. */
const UNREAD = Object.defineProperty([...HOLE], 0, { get: () => { throw new Error('A corner was read'); } });
/** The hachure lines of the first mark, the first of its paths: where each starts and ends. */
const hachureOf = (layout: ChartLayout) =>
  [...firstPath(layout, titles(layout)[0]!).matchAll(/M(-?[\d.]+)[ ,](-?[\d.]+)[^M]*?(-?[\d.]+)[ ,](-?[\d.]+)(?=\s*(?:M|$))/g)].map((line) => line.slice(1).map(Number));
/** How many of the hachure lines run through the middle of the hole, each looked at in a hundred places along it. */
const throughTheHole = (data: unknown) => {
  const [left, top, right, bottom] = boundsOf(layoutChart(chart([{ points: HOLE }])), 'S');
  const inner = [[left! + 5, top! + 5], [right! - 5, top! + 5], [right! - 5, bottom! - 5], [left! + 5, bottom! - 5]] as const;
  return hachureOf(layoutChart(chart(data))).filter(([x1, y1, x2, y2]) => Array.from({ length: 101 }, (_, k) => k / 100)
    .some((share) => polygonContains(inner, [x1! + (x2! - x1!) * share, y1! + (y2! - y1!) * share]))).length;
};
const at = (points: unknown, axes?: object) => boundsOf(layoutChart(chart([{ points }], axes && { axes })), 'S').map((side) => expect.closeTo(side, 1));

describe('polygons', () => {
  it('fill and outline each, named in its tooltip by the series, and by its own name where it has one', () => {
    const layout = layoutChart(chart([{ name: 'Lawn', points: SQUARE }, { points: HOLE }]));

    expect([titles(layout), pathCounts(layout, 'S: Lawn'), pathCounts(layout, 'S')]).toEqual([['S: Lawn', 'S'], [2], [2]]);
  });

  it.each([['one way round', HOLE], ['the other', [...HOLE].reverse()]])('leave a hole open that runs %s', (_, hole) => {
    expect([throughTheHole([{ points: SQUARE, holes: [hole] }]), throughTheHole([{ points: SQUARE }]) > 10]).toEqual([0, true]);
  });

  it('fill what lies inside three outlines, by the even-odd rule', () => {
    const inner = [[4, 4], [6, 4], [6, 6], [4, 6]];

    expect(throughTheHole([{ points: SQUARE, holes: [HOLE, inner] }])).toBeGreaterThan(0);
  });

  it('draw alike whether or not the last corner repeats the first', () => {
    const closed = [{ points: [...SQUARE, SQUARE[0]], holes: [[...HOLE, HOLE[0]]] }];

    expect(layoutChart(chart(closed)).nodes).toEqual(layoutChart(chart([{ points: SQUARE, holes: [HOLE] }])).nodes);
  });

  it('keep a last corner that shares only its height with the first', () => {
    const open = [[9, 1], [9, 9], [5, 9], [1, 1]];

    expect(layoutChart(chart([{ points: open }])).nodes).toEqual(layoutChart(chart([{ points: [...open, open[0]] }])).nodes);
  });

  it('draw alike with no holes listed as with none given', () => {
    expect(layoutChart(chart([{ points: SQUARE, holes: [] }])).nodes).toEqual(layoutChart(chart([{ points: SQUARE }])).nodes);
  });

  it('are placed by their axes, a log and a time axis included', () => {
    const axes = { x: { type: 'log', min: 1, max: 100 }, y: { type: 'time', min: '2026-01-01', max: '2026-01-11' } };
    const linear = { x: { type: 'linear', min: 0, max: 2, hidden: true }, y: { ...TEN, hidden: true } };
    const hidden = { x: { ...axes.x, hidden: true }, y: { ...axes.y, hidden: true } };

    expect(boundsOf(layoutChart(chart([{ points: [[1, '2026-01-02'], [10, '2026-01-02'], [100, '2026-01-06']] }], { axes: hidden })), 'S'))
      .toEqual(at([[0, 1], [1, 1], [2, 5]], linear));
  });

  it('widen free axes to all their corners, those of a hole outside its polygon too', () => {
    const free = { axes: { x: { type: 'linear' }, y: { type: 'linear' } } };
    const labels = layoutChart(chart([{ points: HOLE, holes: [[[20, 3], [21, 3], [20, 4]]] }], free)).labels;

    expect(labels).toContain('20');
  });

  it('take the style of the series, and nothing is drawn for no data', () => {
    const styled = chart([{ points: SQUARE }], { series: [{ type: 'polygon', name: 'S', data: [{ points: SQUARE }], style: { stroke: '#123456', fill: '#654321', fillStyle: 'solid' } }] });

    expect([paintsOf(layoutChart(styled), 'S'), titles(layoutChart(chart([])))]).toEqual([[['none', '#654321'], ['#123456', 'none']], []]);
  });

  it('show a box in the legend', () => {
    expect(legendEntries(checkChart(chart(SERIES.data)))[0]!.line).toBe(false);
  });
});

describe('polygon validation', () => {
  it.each([
    ['two corners', [{ points: SQUARE.slice(0, 2) }], 'series[0].data[0].points', 'must have 3 to 100000 entries, got 2'],
    ['three, the last of which repeats the first', [{ points: [[1, 1], [2, 2], [1, 1]] }], 'series[0].data[0].points', 'has 2 corners once its last, which repeats the first, is left out: an outline needs at least 3'],
    ['a hole of two', [{ points: SQUARE, holes: [HOLE, HOLE.slice(0, 2)] }], 'series[0].data[0].holes[1]', 'must have 3'],
    ['a corner off the axis', [{ points: [[1, 1], [2, 2], ['x', 1]] }], 'series[0].data[0].points[2][0]', 'must be a number'],
    ['a corner in a hole off the axis', [{ points: SQUARE, holes: [[[1, 1], [2, '2026-01-01'], [3, 1]]] }], 'series[0].data[0].holes[0][1][1]', 'must be a number'],
    ['a list of corners alone', [SQUARE], 'series[0].data[0]', 'must be an object'],
    ['an unknown key', [{ points: SQUARE, color: 'red' }], 'series[0].data[0]', 'has an unknown key, "color"'],
    ['a long name', [{ name: 'x'.repeat(101), points: SQUARE }], 'series[0].data[0].name', 'must be a string of at most 100 characters'],
  ])('refuses %s', (_, data, path, message) => {
    expect(laying(chart(data))).toThrow(expect.objectContaining({ path, message: expect.stringContaining(message) }));
  });

  it('counts every corner as a data point before reading it', () => {
    expect(laying(chart([{ points: Array(99_998).fill([1, 1]), holes: [UNREAD] }]))).toThrow(expect.objectContaining({ path: 'series' }));
  });
});
