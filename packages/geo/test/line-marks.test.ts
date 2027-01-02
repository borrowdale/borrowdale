import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it, vi } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { besides, BLACK_TO_WHITE, GREY, GROUND, legendShapes, legendWords, lines, near, platesOf, reach, shapesOf, strokedIn, titles, wordsBeside } from './support/layout.js';
import { Drawing } from '@borrowdale/charts/internal';
import { cos, sin } from '@borrowdale/core/math';
import { excalifont } from '@borrowdale/text';
import { Added } from '../src/added.js';
import { paintedLines, placeLines } from '../src/line-marks.js';
import { checkMap } from '../src/map-spec.js';
import { TAU } from '../src/math.js';
import { placePlan } from '../src/plan.js';
import { paintedMap } from '../src/region-paint.js';
import { mapOf, square } from './support/squares.js';

const RED = '#c92a2a';
// Red, a fifth of it on white.
const PALE_RED = '#f4d4d4';
const WHITE = '#ffffff';
// A square of 30° on a drawing where a degree takes 10 units: from 20 to 320 across, and from 320 up to 20. What is in view
// ends 10 units further out.
const SQUARE = { width: 340, height: 340, map: mapOf(square('s', 'Square', [0, 0, 30, 30])), projection: { type: 'equirectangular' }, fit: { west: -1, south: -1, east: 31, north: 31 } };
const PLAIN = { roughness: 0 };
const draw = (series: object[], extra: object = {}) =>
  layoutMap({ ...SQUARE, sphere: false, graticule: false, borders: 'none', legend: 'none', style: PLAIN, series, ...extra } as unknown as MapSpec);
const drawing = (series: object[], extra?: object) => () => draw(series, extra);
const at = (longitude: number, latitude: number, extra: object = {}) => ({ longitude, latitude, ...extra });
// Along the equator and along a meridian, whose great circles are straight on this map.
const ACROSS = { from: at(5, 0), to: at(25, 0), name: 'Across' };
const BACK = { from: at(25, 0), to: at(5, 0), name: 'Back' };
const UP = { from: at(15, 5), to: at(15, 25), name: 'Up' };
const DOWN = { from: at(15, 25), to: at(15, 5), name: 'Down' };
const route = (data: object[], extra: object = {}) => ({ type: 'route', name: 'Routes', color: RED, data, ...extra });
const flow = (data: object[], extra: object = {}) => ({ type: 'flow', name: 'Flows', color: RED, data, ...extra });
const points = (data: object[], extra: object = {}) => ({ type: 'points', name: 'Points', data, ...extra });
/** A flow without a bend or a head. */
const bar = (data: object[], extra: object = {}) => flow(data, { bend: 0, links: 'line', ...extra });

const reachOf = (layout: ChartLayout, title: string) => reach(shapesOf(layout, title));
/** How wide the first shape is of a line that runs up: the ground of a band, or all of a narrow one. */
const acrossOf = (layout: ChartLayout, title: string) => { const [left, , right] = reach(shapesOf(layout, title).slice(0, 1)); return right - left; };
/** What is drawn before the regions: the legend, on a map without borders. */
const legendIn = ({ nodes }: ChartLayout) => nodes.slice(0, nodes.findIndex(({ kind }) => kind === 'mark')).flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : []));
const colorsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).map(({ paths }) => paths.map(({ fill, stroke }) => (fill === 'none' ? stroke : fill)));
const outlineWidthOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).at(-1)!.paths.at(-1)!.strokeWidth;
const widthsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).map(({ paths }) => paths[0]!.strokeWidth);
/** What the legend says of some series, where it stands by default. */
const legendOf = (series: object[], extra: object = {}) => legendWords(draw(series, { legend: undefined, ...extra }));
/** The middle of each text beside the marks, by what it says. */
const middleOf = (layout: ChartLayout, text: string) => besides(layout).filter((one) => one.text === text).map(({ x, y, width, height }) => [x + width / 2, y + height / 2])[0]!;
const boxOf = (layout: ChartLayout, text: string) => besides(layout).filter((one) => one.text === text).map(({ x, y, width, height }) => ({ left: x, top: y, right: x + width, bottom: y + height }))[0]!;
/** On which side of a place so far across the drawing a text stands, or `over` it. */
const sideOf = ({ left, right }: ReturnType<typeof boxOf>, across: number) => (left > across ? 'right' : right < across ? 'left' : 'over');
const sizesIn = (drawn: ReturnType<typeof legendIn>) => drawn.map((shape) => reach([shape])).map(([left, top, right, bottom]) => [right - left, bottom - top]);
const strokeWidthsIn = (drawn: ReturnType<typeof legendIn>) => drawn.map(({ paths }) => paths[0]!.strokeWidth);
/** The corners of the first shape of a mark. */
const pointsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title)[0]!.paths[0]!.d.split(/[ML]/).slice(1).map((point) => point.trim().split(/[ ,]+/).map(Number));
/** How far down the corners of the first shape of a mark lie that are so far across. */
const downAt = (layout: ChartLayout, title: string, across: number) => pointsOf(layout, title).filter(([x]) => Math.abs(x! - across) < 0.1).map(([, y]) => y!);
/** The numbers of the last shape of a mark, each from the first of its kind: its strokes, wherever it stands. */
const strokesFromStart = (layout: ChartLayout, title: string) => { const all = pathsOf(layout, title).at(-1)!.match(/-?[\d.]+/g)!.map(Number); return all.map((value, i) => value - all[i % 2]!); };
/** The lines of a series, wherever the map has them, and what their strokes are seeded from. */
const linesIn = (series: object) => { const map = checkMap({ ...SQUARE, series: [series] } as unknown as MapSpec, excalifont, new Added()); return paintedLines(map, paintedMap(map).paintOf).lines; };
const keysOf = (series: object) => linesIn(series).map(({ key }) => key);
const spread = (numbers: readonly number[]) => Math.max(...numbers) - Math.min(...numbers);
const FRAME = { left: 0, top: 0, right: 100, bottom: 100 };
const pathsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).flatMap(({ paths }) => paths.map(({ d }) => d));

const SHORT = { from: at(15, 13), to: at(15, 17), name: 'Short' };
// Its one ring runs out and back: it has no middle.
const WITH_A_LINE = { map: mapOf(square('s', 'Square', [0, 0, 30, 30]), { type: 'Feature', id: 'line', properties: { name: 'Line' }, geometry: { type: 'Polygon', coordinates: [[[2, 2], [5, 5], [2, 2], [2, 2]]] } }) };
const WORLD = { width: 620, height: 350, projection: undefined, fit: undefined };
const OVER_180 = { from: at(139.69, 35.69), to: at(-122.42, 37.77), name: 'Over', size: 1 };
/** How far across a place lies on a map of the world. */
const middleAcross = (place: object) => { const [left, , right] = reach(shapesOf(draw([points([{ ...place, name: 'There' }])], { ...WORLD, legend: 'none' }), 'There')); return (left + right) / 2; };
const ON_A_RING = Array.from({ length: 40 }, (_, i) => at(15 + 10 * cos(i * TAU / 40), 15 + 10 * sin(i * TAU / 40)));
const BACK_AND_FORTH = Array.from({ length: 1000 }, (_, i) => at(i % 2 ? 10 : 20, 0));

describe('a route', () => {
  it('is a line in its colour, without a head', () => {
    const layout = draw([route([ACROSS])]);

    expect(colorsOf(layout, 'Across')).toEqual([[RED]]);
    expect(widthsOf(layout, 'Across')).toEqual([1.8]);
    expect(reachOf(layout, 'Across')).toEqual(near([70, 320, 270, 320], 1));
  });

  it('is as wide as its style says', () => {
    expect(widthsOf(draw([route([ACROSS], { style: { strokeWidth: 4 } })]), 'Across')).toEqual([4]);
  });

  // The head is 8 long and as wide.
  it('ends in an open head where that is asked for', () => {
    const layout = draw([route([UP], { links: 'arrow' })]);

    expect(colorsOf(layout, 'Up')).toEqual([[RED], [RED]]);
    expect(reach(shapesOf(layout, 'Up').slice(1))).toEqual(near([166, 70, 174, 78], 1));
  });

  // By way of Frankfurt to London it comes from the east, though New York lies in the west.
  it('has a head that points west where its last step goes west', () => {
    const last = { from: at(-74.01, 40.71), via: [at(8.68, 50.11)], to: at(-0.13, 51.51), name: 'Last' };
    const [tip, , end] = reach(shapesOf(draw([route([last], { links: 'arrow' })], { ...WORLD, legend: 'none' }), 'Last').slice(1));

    expect(end - tip).toBeGreaterThan(6);
    expect(tip).toBeCloseTo(middleAcross(at(-0.13, 51.51)), 0);
  });

  // It turns up 3 units before its end, and so does its head.
  it('has a head that points as its last step goes, however short that is', () => {
    const layout = draw([route([{ from: at(5, 0), via: [at(25, 0)], to: at(25, 0.3), name: 'Late' }], { links: 'arrow' })]);

    expect(reach(shapesOf(layout, 'Late').slice(1))).toEqual(near([266, 317, 274, 325], 0));
  });

  it('has no head where its end is out of view', () => {
    expect(shapesOf(draw([route([{ ...ACROSS, to: at(60, 0) }], { links: 'arrow' })]), 'Across')).toHaveLength(1);
  });

  // 40 units long: as wide as its style says, it would be pushed by an eighth of that at most.
  it('is bent as a line 1.8 units wide, however wide its style has it', () => {
    expect(pathsOf(draw([route([SHORT], { bend: 0.5, style: { strokeWidth: 40 } })]), 'Short')).toEqual(pathsOf(draw([route([SHORT], { bend: 0.5 })]), 'Short'));
  });

  it('is as wide as the style of the map says', () => {
    expect(widthsOf(draw([route([ACROSS])], { style: { ...PLAIN, strokeWidth: 5 } }), 'Across')).toEqual([5]);
  });

  it.each<[turn: number, stretches: number]>([[0, 2], [180, 1]])('is cut where a globe turned by %d degrees has its edge', (turn, stretches) => {
    expect(shapesOf(draw([route([{ ...OVER_180, size: undefined }])], { ...WORLD, projection: { type: 'equalEarth', rotate: [turn, 0] } }), 'Over')).toHaveLength(stretches);
  });

  it('is left out where it starts in a region without a middle', () => {
    expect(titles(draw([route([{ from: { id: 'line' }, to: at(20, 20), name: 'Gone' }, ACROSS])], WITH_A_LINE))).toEqual(['Square', 'Across']);
  });

  // Its end is on the left edge of the view, and it comes there from outside.
  it('has no head where it leaves the view on its way to an end on the edge', () => {
    expect(shapesOf(draw([route([{ from: at(5, 5), via: [at(-10, 10)], to: at(-1, 20), name: 'Round' }], { links: 'arrow' })]), 'Round')).toHaveLength(1);
  });

  // 5 units there and 5 back, once or twice: the head points the way back, and is half as long as the line, at most 8.
  it.each<[what: string, via: object[], long: number]>([['once', [at(15.5, 15)], 5], ['twice', [at(15.5, 15), at(15, 15), at(15.5, 15)], 8]])('has a head on a short way there and back, %s', (_, via, long) => {
    expect(reach(shapesOf(draw([route([{ from: at(15, 15), via, to: at(15, 15), name: 'Round' }], { links: 'arrow' })]), 'Round').slice(1))).toEqual(near([170, 170 - long / 2, 170 + long, 170 + long / 2], 0));
  });

  it('is left out where none of it is in view', () => {
    expect(titles(draw([route([{ ...ACROSS, from: at(40, 0), to: at(60, 0) }])]))).toEqual(['Square']);
  });

  it('is drawn where it crosses the view, though neither end is in it', () => {
    expect(reachOf(draw([route([{ ...ACROSS, from: at(-20, 0), to: at(60, 0) }])]), 'Across')).toEqual(near([10, 320, 330, 320], 1));
  });

  // 20° long, its middle is pushed by 4°, which are 41.4 units here at 15° north: to the right on the way up.
  it('is pushed to its right by its bend', () => {
    const layout = draw([route([UP, DOWN], { bend: 0.2 })]);

    expect(reachOf(layout, 'Up')).toEqual(near([170, 70, 211.4, 270], 0));
    expect(reachOf(layout, 'Down')).toEqual(near([128.6, 70, 170, 270], 0));
  });

  it('keeps the corner at a stop', () => {
    expect(pathsOf(draw([route([{ from: at(5, 0), via: [at(15, 0)], to: at(15, 20), name: 'Bent' }])]), 'Bent')[0]).toContain('170 320');
    // 4 units from where the line starts, nearer than the points of a smooth line are kept.
    expect(pathsOf(draw([route([{ from: at(5, 0), via: [at(5.4, 0)], to: at(5.4, 20), name: 'Bent' }])]), 'Bent')[0]).toContain('74 320');
  });

  it('keeps its strokes as others come and go', () => {
    const rough = { style: {} };

    expect(pathsOf(draw([route([UP, ACROSS])], rough), 'Across')).toEqual(pathsOf(draw([route([ACROSS])], rough), 'Across'));
  });

  // Each stretch in view is seeded from it: one that grew with the stops would take seconds on a line of a thousand.
  it('is seeded from as much with many stops as with none', () => {
    const [none, many] = keysOf(route([ACROSS, { ...ACROSS, via: BACK_AND_FORTH }]));

    expect(many).toHaveLength(none!.length);
  });

  it('has strokes of its own in each series', () => {
    const layout = draw([route([{ ...ACROSS, name: 'One' }]), route([{ ...ACROSS, name: 'Other' }], { name: 'More' })], { style: {} });

    expect(pathsOf(layout, 'One')).not.toEqual(pathsOf(layout, 'Other'));
  });

  // Each look would add its places to those of the map.
  it('is projected once, however often it is looked at', () => {
    const [line] = placeLines(linesIn(route([ACROSS])), placePlan([{ id: 's', name: 'Square', path: 'map', areas: [[[[0, 0], [30, 0], [30, 30]]]] }], FRAME, FRAME, new Added()));

    expect(line!.stretches()).toBe(line!.stretches());
  });

  // On the higher drawing all of the line is in view, 50 units further down, and on the other its stop is not.
  it('has the same head wherever the map cuts it', () => {
    const round = route([{ from: at(5, 5), via: [at(12, 33)], to: at(20, 20), name: 'Round' }], { links: 'arrow' });
    const [cut, whole] = [draw([round], { style: {} }), draw([round], { style: {}, height: 440 })];

    expect([shapesOf(cut, 'Round').length, shapesOf(whole, 'Round').length]).toEqual([3, 2]);
    expect(strokesFromStart(cut, 'Round')).toEqual(strokesFromStart(whole, 'Round').map((value) => expect.closeTo(value, 1) as number));
  });

  // The two stops are so near to each other that only the strokes can tell the lines apart.
  it('has strokes of its own beside one with the same ends and another stop', () => {
    const rough = { style: {} };
    const other = { ...ACROSS, via: [at(15.0000001, 0)] };

    expect(pathsOf(draw([route([other])], rough), 'Across')).not.toEqual(pathsOf(draw([route([{ ...ACROSS, via: [at(15, 0)] }])], rough), 'Across'));
  });
});

describe('a flow', () => {
  // The widest is a 25th of the drawing's shorter side, 13.6 units, and the thinnest 1.
  it('is as wide as its size asks for, the thinnest still to be seen', () => {
    const layout = draw([bar([{ ...UP, size: 100 }, { ...UP, name: 'Half', size: 50 }, { ...UP, name: 'Least', size: 1 }])]);

    expect([acrossOf(layout, 'Up: 100'), acrossOf(layout, 'Half: 50'), acrossOf(layout, 'Least: 1')]).toEqual(near([13.6, 6.8, 1], 1));
  });

  it.each<[what: string, extra: object, width: number]>([
    ['16 units on a large drawing', { width: 600, height: 600 }, 16],
    ['as the size axis says', { sizeAxis: { largest: 40 } }, 40],
  ])('is at most %s', (_, extra, width) => {
    expect(acrossOf(draw([bar([{ ...UP, size: 3 }])], extra), 'Up: 3')).toBeCloseTo(width, 1);
  });

  it('is hatched on a pale ground, and filled where it is too narrow for that', () => {
    const layout = draw([bar([{ ...ACROSS, size: 100 }, { ...UP, size: 20 }])]);

    expect(colorsOf(layout, 'Across: 100')).toEqual([[PALE_RED], [RED, RED]]);
    expect(colorsOf(layout, 'Up: 20')).toEqual([[RED, RED]]);
  });

  // The largest is 8 units wide, so that one of half its size is 4.
  it.each<[size: number, colors: string[][]]>([[50, [[PALE_RED], [RED, RED]]], [49, [[RED, RED]]]])('is hatched from 4 units of width on: of a size of %d', (size, colors) => {
    expect(colorsOf(draw([bar([{ ...ACROSS, size: 100 }, { ...UP, size }])], { sizeAxis: { largest: 8 } }), `Up: ${size}`)).toEqual(colors);
  });

  it('is filled without a ground in a solid style of the map', () => {
    expect(colorsOf(draw([bar([{ ...ACROSS, size: 100 }])], { style: { ...PLAIN, fillStyle: 'solid' } }), 'Across: 100')).toEqual([[RED, RED]]);
  });

  it('is filled without a ground in a solid style', () => {
    expect(colorsOf(draw([bar([{ ...ACROSS, size: 100 }], { style: { fillStyle: 'solid' } })]), 'Across: 100')).toEqual([[RED, RED]]);
  });

  // Its head is as wide as the band and 3 units more on either side, and ends where the flow does.
  it('ends in a head', () => {
    expect(reach(shapesOf(draw([flow([{ ...UP, size: 100 }], { bend: 0 })]), 'Up: 100').slice(0, 1))).toEqual(near([160.2, 70, 179.8, 270], 1));
  });

  it('is cut by the edge of the drawing where its end is out of view, without a head', () => {
    expect(reach(shapesOf(draw([flow([{ ...UP, to: at(15, 60), size: 100 }], { bend: 0 })]), 'Up: 100').slice(0, 1))).toEqual(near([163.2, 10, 176.8, 270], 1));
  });

  // It leaves the drawing on a slant, or comes in on one: cut square to its way, a corner would be missing.
  it('runs up to the edge of the drawing in all its width', () => {
    const along = downAt(draw([bar([{ from: at(15, 10), to: at(50, 45), name: 'Slant', size: 1 }])]), 'Slant: 1', 330);

    expect(spread(along)).toBeGreaterThan(16);
    expect(spread(downAt(draw([bar([{ from: at(50, 45), to: at(15, 10), name: 'Slant', size: 1 }])]), 'Slant: 1', 330))).toBeGreaterThan(16);
  });

  // 20 degrees long, its middle is pushed by 3, which are 31.1 units at 15 degrees north. It is 4 wide.
  it('is bent by 0.15 of its length by default', () => {
    expect(reachOf(draw([flow([{ ...UP, size: 1 }], { links: 'line' })], { sizeAxis: { largest: 4 } }), 'Up: 1')[2]).toBeCloseTo(203.1, 0);
  });

  // Its middle is pushed 10 units over the upper edge of the view, at 10 down, and its band is 30 wide.
  it('is one band where only its middle leaves the view', () => {
    const over = draw([bar([{ from: at(5, 29), to: at(25, 29), name: 'Over', size: 1 }], { bend: -0.15 })], { sizeAxis: { largest: 30 } });
    const [left, top, right] = reachOf(over, 'Over: 1');

    expect(shapesOf(over, 'Over: 1')).toHaveLength(2);
    expect([top, left > 60, right < 280]).toEqual([10, true, true]);
  });

  // 13.6 wide, and 5 or 20 units above the view: its name would stand in its middle.
  it.each<[latitude: number, seen: string[]]>([[31.5, ['Square', 'Beside: 1']], [33, ['Square']]])('is drawn as far as it reaches into the view from beside it, without its name: at %d degrees north', (latitude, seen) => {
    const layout = draw([bar([{ from: at(5, latitude), to: at(25, latitude), name: 'Beside', size: 1 }], { labels: 'name' })]);

    expect(titles(layout)).toEqual(seen);
    expect(wordsBeside(layout)).toEqual([]);
  });

  // Its middle passes the upper right corner of the view at 8.5 units, and half its width is 6.8.
  it('is not drawn where it passes a corner of the view', () => {
    expect(titles(draw([bar([{ from: at(29.6, 33.6), to: at(33.6, 29.6), name: 'Past', size: 1 }])]))).toEqual(['Square']);
  });

  // Its middle is pushed 10 units over the upper edge, where nothing of its band is in view: 13.6 wide, it reaches 6.8.
  it('is two bands where all of it leaves the view and comes back', () => {
    const shapes = shapesOf(draw([bar([{ from: at(5, 29), to: at(25, 29), name: 'Over', size: 1 }], { bend: -0.15 })]), 'Over: 1');

    expect(shapes).toHaveLength(4);
    expect(reach(shapes.slice(0, 1))[2]).toBeLessThan(reach(shapes.slice(2, 3))[0]);
  });

  // It comes from the left, 5 units before its end: there its head, 15 units long and 19.6 wide, is a third as wide.
  // It begins 5 units before the edge, and ends far beyond it.
  it('is drawn where only its start is in view', () => {
    expect(reachOf(draw([flow([{ from: at(30.5, 15), to: at(60, 15), name: 'Off', size: 1 }], { bend: 0 })]), 'Off: 1')).toEqual(near([325, 163.2, 330, 176.8], 0));
  });

  // It leaves the view at the top, and comes back near its end: there it is drawn for twice its head, 30 units.
  it('is not drawn again from its start where it comes back to its end', () => {
    const shapes = shapesOf(draw([flow([{ from: at(5, 25), via: [at(15, 34)], to: at(18, 30), name: 'Back', size: 1 }], { bend: 0 })]), 'Back: 1');

    expect(shapes).toHaveLength(4);
    expect(reach(shapes.slice(2, 3))[0]).toBeGreaterThan(150);
  });

  it('has all of its head where only the tip of that is in view', () => {
    const into = draw([flow([{ from: at(-30, 0), to: at(-0.5, 0), name: 'Into', size: 1 }], { bend: 0 })]);

    expect(spread(downAt(into, 'Into: 1', 10))).toBeCloseTo(19.6 / 3, 0);
  });

  // From Oslo to Tokyo over the pole, which is as wide as the map and stands for 0 degrees here: in the middle of its upper edge.
  it('is folded at a pole, and does not run on along the edge', () => {
    const over = { from: at(10.75, 59.91), via: [at(0, 90)], to: at(139.69, 35.69), name: 'Over', size: 1 };

    expect(reachOf(draw([bar([over])], { ...WORLD, projection: { type: 'equirectangular' } }), 'Over: 1')[0]).toBeGreaterThan(308);
  });

  // There to the right, and back a little higher: each way has a band of its own, as wide as its size, and the last a head.
  it.each<[where: string, across: number]>([['in view', 25], ['on the edge of the view', 31]])('is folded where it turns sharply, %s', (_, across) => {
    const shapes = shapesOf(draw([bar([{ from: at(5, 0), via: [at(across, 0)], to: at(5, 3), name: 'Fold', size: 1 }], { links: 'arrow' })]), 'Fold: 1');
    const [, top, right, bottom] = reach(shapes.slice(0, 1));

    expect(shapes).toHaveLength(4);
    expect([bottom - top, right]).toEqual(near([13.6, 20 + 10 * across], 0));
  });

  // Its head is 15 long and 19.6 wide. From 7.5 units on the last step has room for half of that, and is a head alone.
  it.each<[how: string, to: object, shapes: number, last: number[]]>([
    ['with all of it where that is near', at(24.7, 0), 2, [70, 310.2, 267, 329.8]],
    ['with what it has room for where that is further', at(24, 0), 4, [260, 310.2, 270, 329.8]],
  ])('has a head at a last stop a little back from the one before, %s', (_, to, shapes, last) => {
    const drawn = shapesOf(draw([flow([{ from: at(5, 0), via: [at(25, 0)], to, name: 'Near', size: 1 }], { bend: 0 })]), 'Near: 1');

    expect(drawn).toHaveLength(shapes);
    expect(reach(drawn.slice(-2, -1))).toEqual(near(last, 0));
  });

  // Its first step is 1.5 units long, and its leg on from there as good as level.
  it('begins in all its width where its first step is short', () => {
    const layout = draw([bar([{ from: { x: 10, y: 50 }, via: [{ x: 10, y: 49.5 }], to: { x: 90, y: 50 }, name: 'Step', size: 1 }])], ON_PLAN);

    expect(spread(downAt(layout, 'Step: 1', 49.7))).toBeCloseTo(13.6, 1);
  });

  // At a right angle it needs 3.4 units, and its first step is 3 long.
  it('passes by a stop that all its width has no room to turn at', () => {
    const layout = draw([bar([{ from: { x: 10, y: 50 }, via: [{ x: 10, y: 49 }], to: { x: 90, y: 50 }, name: 'Step', size: 1 }])], ON_PLAN);

    expect(pointsOf(layout, 'Step: 1')).toHaveLength(4);
  });

  // It turns 6 units beyond the view, and is cut there at 6.8: the last of its steps must not look too short to turn for that.
  it('runs up to the edge of the view as it does where more is in view', () => {
    const layout = draw([bar([{ from: at(5, 0), via: [at(31.6, 0)], to: at(33.6, 3.46), name: 'Out', size: 1 }])]);

    expect(downAt(layout, 'Out: 1', 330)).toEqual(near([326.8, 313.2], 1));
  });

  // The stop is 5 units away, and the flow 13.6 wide: too near to turn there, were it not all the way that it goes.
  it('is drawn where it goes to a stop near by and back', () => {
    const shapes = shapesOf(draw([flow([{ from: at(15, 15), via: [at(15.5, 15)], to: at(15, 15), name: 'Round', size: 1 }])]), 'Round: 1');

    expect(shapes).toHaveLength(4);
    expect(reach(shapes.slice(-2, -1))).toEqual(near([170, 160.2, 175, 179.8], 0));
  });

  // 40 stops on a circle of 10 degrees, or 100 units, round the middle of the view, at 170 units. Its band is 13.6 wide.
  it('goes all the way round where its stops lie on a ring', () => {
    const layout = draw([bar([{ from: ON_A_RING[0]!, via: ON_A_RING.slice(1), to: ON_A_RING[0]!, name: 'Ring', size: 1 }])]);

    expect(reach(shapesOf(layout, 'Ring: 1').slice(0, 1))).toEqual(near([63.2, 63.2, 276.8, 276.8], 0));
  });

  it('is one band where two stops between its ends are near to each other', () => {
    expect(shapesOf(draw([bar([{ from: at(5, 0), via: [at(15, 0), at(14.8, 0)], to: at(25, 0), name: 'Twice', size: 1 }])]), 'Twice: 1')).toHaveLength(2);
  });

  it('parts from the way back', () => {
    const layout = draw([flow([{ ...UP, size: 20 }, { ...DOWN, size: 100 }])]);

    expect(reachOf(layout, 'Up: 20')[2]).toBeGreaterThan(200);
    expect(reachOf(layout, 'Down: 100')[0]).toBeLessThan(140);
  });

  // 40 long and 40 wide, it is pushed by an eighth of its length at most, and not by half of it: that would be 20 units.
  it('is bent less where it is as wide as it is long', () => {
    const [left, , right] = reachOf(draw([bar([{ from: at(15, 13), to: at(15, 17), name: 'Short', size: 1 }], { bend: 0.5 })], { sizeAxis: { largest: 40 } }), 'Short: 1');

    expect(right - left).toBeLessThan(50);
  });
});

const CONE = { width: 620, height: 350, map: mapOf(square('s', 'Square', [0, 0, 30, 30])), projection: { type: 'conicEqualArea' }, fit: 'sphere' };
const GLOBE = { projection: { type: 'orthographic' }, fit: undefined };

describe('a flow at the edge of the globe', () => {
  it('is cut along it', () => {
    const layout = draw([flow([OVER_180])], { ...WORLD, sphere: true });
    const [left, , right] = reachOf(layout, 'Over: 1');
    const [edgeLeft, , edgeRight] = reach(strokedIn(layout, '#333').slice(-1));

    expect(left).toBeGreaterThan(edgeLeft);
    expect(right).toBeLessThan(edgeRight);
    expect(shapesOf(layout, 'Over: 1')).toHaveLength(4);
  });

  // The way turns along the horizon as it gets there, and a band that ran on so would be 12 units longer. It is 6 wide.
  it.each<[which: string, ends: object]>([
    ['end', { from: at(0, 50), to: at(120, -20) }],
    ['start', { from: at(120, -20), to: at(0, 50) }],
  ])('stops at the horizon that hides its %s', (_, ends) => {
    const [band, way] = [draw([bar([{ ...ends, name: 'Over', size: 1 }])], { ...GLOBE, sizeAxis: { largest: 6 } }), draw([route([{ ...ends, name: 'Over' }])], GLOBE)];

    expect(reachOf(band, 'Over: 1')).toEqual(near(reachOf(way, 'Over'), -1));
  });

  // It is 14 wide: cut square to its way, a corner would be missing on either side.
  it.each<[angle: number, from: object, to: object, high: number]>([[46.5, at(160, -18), at(-160, 18), 19.3], [25.5, at(170, -20), at(-170, 20), 32.5]])('runs up to 180° in all its width, at %d degrees', (_, from, to, high) => {
    const over = draw([bar([{ from, to, name: 'Over', size: 1 }])], { ...WORLD, projection: { type: 'equirectangular' } });

    expect(spread(downAt(over, 'Over: 1', 610))).toBeCloseTo(high, 0);
  });

  // The two sides of the map are alike, turned half round.
  it('comes in at 180° in all its width, as it leaves there', () => {
    const shapes = shapesOf(draw([bar([{ from: at(160, -18), to: at(-160, 18), name: 'Over', size: 1 }])], { ...WORLD, projection: { type: 'equirectangular' } }), 'Over: 1');
    const [left, top, right, bottom] = reach(shapes.slice(0, 1));

    expect(reach(shapes.slice(2, 3))).toEqual(near([620 - right, 350 - bottom, 620 - left, 350 - top], 0));
  });

  // From Auckland to Suva, 19 degrees or 32 units up: the bend takes it over 180 degrees and back at a flat angle.
  it('stays beside its way where that runs along it', () => {
    const along = flow([{ from: at(174.76, -36.85), to: at(178.44, -18.14), name: 'Along', size: 1 }]);
    const [, top, , bottom] = reachOf(draw([along], { ...WORLD, projection: { type: 'equirectangular' } }), 'Along: 1');

    expect(bottom - top).toBeLessThan(80);
  });

  // The edge of a cone runs to its point above, which bends inwards: a band that ran on past it would stick out.
  it('ends there on a cone', () => {
    expect(reachOf(draw([flow([OVER_180], { bend: 0 })], CONE), 'Over: 1')[1]).toBeGreaterThan(reachOf(draw([route([{ ...OVER_180, size: undefined }])], CONE), 'Over')[1] - 4);
  });
});

// The eastern end of a cone, where it is cut open along 180°: what lies past that is drawn at its other end, out of view.
const END_OF_CONE = { ...CONE, fit: { west: 120, south: 20, east: 180, north: 60 } };

describe('a flow that a cone is cut open across', () => {
  it('has no head there, as it does not end there', () => {
    const past = { from: at(150, 40), to: at(-150, 40), name: 'Past', size: 1 };
    const short = { ...past, to: at(175, 40) };

    expect(pathsOf(draw([flow([past])], END_OF_CONE), 'Past: 1')).toEqual(pathsOf(draw([flow([past], { links: 'line' })], END_OF_CONE), 'Past: 1'));
    expect(pathsOf(draw([flow([short])], END_OF_CONE), 'Past: 1')).not.toEqual(pathsOf(draw([flow([short], { links: 'line' })], END_OF_CONE), 'Past: 1'));
  });
});

/** What a layout draws, in order: each mark by its tooltip, each text by what it says, and each other shape by its colour. */
const layersOf = ({ nodes }: ChartLayout) => nodes.flatMap((node) => {
  if (node.kind === 'mark') return [node.title];
  if (node.kind === 'text') return [`the name ${node.text.text}`];
  return node.kind === 'sketch' ? [node.sketch.paths[0]!.fill === 'none' ? node.sketch.paths[0]!.stroke : node.sketch.paths[0]!.fill] : [];
});

describe('the lines of a map', () => {
  // Each name stands on its white plate.
  it('lie between the borders and the names, over what is counted', () => {
    const layout = draw([
      { type: 'hexbin', name: 'Hexagons', data: [at(5, 5)] }, route([{ from: at(2, 20), to: at(28, 20), name: 'Route' }], { labels: 'name' }),
      flow([{ from: at(2, 10), to: at(28, 10), name: 'Flow', size: 1 }]), points([at(25, 5, { name: 'Dot' })], { labels: 'name' }),
    ], { borders: 'all', labels: 'name', projection: { type: 'equalEarth' } });

    expect(layersOf(layout)).toEqual(['Square', '1 place', '#333', 'Flow: 1', 'Route', WHITE, 'the name Square', 'Dot', WHITE, 'the name Dot', WHITE, 'the name Route']);
  });

  it('lie over the borders', () => {
    expect(layersOf(draw([route([ACROSS])], { borders: 'all' }))).toEqual(['Square', '#333', 'Across']);
  });

  it('lie under the marks of places, routes over flows, and narrow flows over wide ones', () => {
    const layout = draw([
      points([at(5, 0, { name: 'Dot' })]), route([ACROSS]), flow([{ ...UP, size: 1 }, { ...BACK, size: 3 }]), flow([{ ...UP, name: 'More', size: 2 }], { name: 'More flows' }),
    ]);

    expect(titles(layout)).toEqual(['Square', 'Back: 3', 'More: 2', 'Up: 1', 'Across', 'Dot']);
  });

  it('take the colours of the palette in the order of the series, after the groups', () => {
    const layout = draw([points([at(5, 0, { name: 'Dot' })]), route([ACROSS], { color: undefined }), { type: 'regions', name: 'Group', data: ['s'] }, flow([{ ...UP, size: 1 }], { color: undefined })]);

    expect(colorsOf(layout, 'Dot')).toEqual([['#56b4e9']]);
    expect(colorsOf(layout, 'Across')).toEqual([['#009e73']]);
    expect(colorsOf(layout, 'Up: 1').at(-1)).toEqual(['#0072b2', '#0072b2']);
  });

  it('take the colours of their values, and grey for none', () => {
    const colorAxis = BLACK_TO_WHITE;
    const routes = draw([route([{ ...ACROSS, value: 10 }, { ...UP, value: null }], { color: undefined })], { colorAxis });
    const flows = draw([bar([{ ...ACROSS, size: 1, value: 10 }, { ...UP, size: 1, value: null }], { color: undefined })], { colorAxis, sizeAxis: { title: 'Size' } });

    expect(colorsOf(routes, 'Across: 10')).toEqual([[WHITE]]);
    expect(colorsOf(routes, 'Up: no value')).toEqual([[GREY]]);
    expect(colorsOf(flows, 'Across: Size 1, 10').at(-1)).toEqual([WHITE, WHITE]);
    expect(colorsOf(flows, 'Up: Size 1, no value').at(-1)).toEqual([GREY, GREY]);
  });
});

// 11 metres, which are less than a thousandth of a unit here. Two places that near can still be told apart.
const TINY = { from: at(15, 15), to: at(15, 15.0001), name: 'Tiny', size: 1 };
const HALL = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V100H0Z' }] };
const ON_PLAN = { map: HALL, projection: undefined, fit: undefined, sphere: undefined, graticule: undefined, labels: 'none' };
const LARGE_DOT = points([{ x: 100, y: 0, name: 'Large' }], { symbolSize: 60 });
const SLANT = { from: { x: 50, y: 90 }, to: { x: 150, y: -10 }, name: 'Slant', size: 1 };
const OUT = { from: { x: 50, y: 50 }, to: { x: 150, y: 50 }, name: 'Out' };
const TINY_ON_PLAN = { ...TINY, from: { x: 50, y: 50 }, to: { x: 50.0003, y: 50 } };

describe('a line too short to be seen', () => {
  it.each<[what: string, row: object, extra: object, region: string]>([['a globe', TINY, WORLD, 'Square'], ['a plan', TINY_ON_PLAN, ON_PLAN, 'Hall']])('is not drawn on %s, as a flow or as a route', (_, row, extra, region) => {
    expect(titles(draw([flow([row], { labels: 'name' })], extra))).toEqual([region]);
    expect(titles(draw([route([{ ...row, size: undefined }], { labels: 'name' })], extra))).toEqual([region]);
  });
});

describe('lines on a map that is drawn smaller for a mark', () => {
  // The bubble at the top right corner, 100 wide, takes the map down to 0.85 of its size.
  const BESIDE = { type: 'bubble', name: 'Bubble', data: [at(31, 31, { name: 'Large', size: 1 })] };
  const SMALLER = { sizeAxis: { largest: 100 } };

  it('are drawn smaller with it, as wide as they were', () => {
    const layout = draw([route([UP]), BESIDE], SMALLER);
    const [, top, , bottom] = reachOf(layout, 'Up');

    expect(bottom - top).toBeLessThan(180);
    expect(widthsOf(layout, 'Up')).toEqual([1.8]);
  });

  // Its middle is near the right edge of the map, beside which there is room for the bubble.
  it('have names in all the room there is', () => {
    expect(wordsBeside(draw([route([{ from: at(30, 2), to: at(30, 12), name: 'Near the edge' }], { labels: 'name' }), BESIDE], SMALLER))).toEqual(['Near the edge']);
  });

  // A dot 60 wide in the corner of the hall has the plan drawn smaller, and its edge with it.
  it('run up to the edge of a plan in all their width', () => {
    const edge = reachOf(draw([route([OUT]), LARGE_DOT], ON_PLAN), 'Out')[2];

    expect(edge).toBeLessThan(320);
    expect(spread(downAt(draw([bar([SLANT]), LARGE_DOT], ON_PLAN), 'Slant: 1', edge))).toBeGreaterThan(16);
  });

  // The hall moves to the right for the bubble on its left. The line ends half a hall beyond its right wall.
  it('stay on the drawing beside a plan', () => {
    const plan = { ...ON_PLAN, width: 600, height: 300, sizeAxis: { largest: 200 } };
    const layout = draw([route([{ from: { x: 50, y: 50 }, to: { x: 150, y: 50 }, name: 'Out' }]), { ...BESIDE, data: [{ x: -45, y: 50, name: 'Large', size: 1 }] }], plan);

    expect(reachOf(layout, 'Out')[2]).toBeLessThan(592);
  });
});

describe('the style of lines', () => {
  it.each<[what: string, series: object, extra: object, title: string, colors: string[][]]>([
    ['the stroke of the map colours routes', route([ACROSS]), { style: { ...PLAIN, stroke: '#0000ff' } }, 'Across', [['#0000ff']]],
    ['that of the series comes over it', route([ACROSS], { style: { stroke: '#00ff00' } }), { style: { ...PLAIN, stroke: '#0000ff' } }, 'Across', [['#00ff00']]],
    ['the fill of the map colours flows, and the ground under them', bar([{ ...ACROSS, size: 1 }]), { style: { ...PLAIN, fill: '#0000ff' } }, 'Across: 1', [['#ccccff'], ['#0000ff', RED]]],
    ['a colour that is no hex code has a white ground', bar([{ ...ACROSS, size: 1 }], { color: 'teal' }), {}, 'Across: 1', [[WHITE], ['teal', 'teal']]],
  ])('%s', (_, series, extra, title, colors) => {
    expect(colorsOf(draw([series], extra), title)).toEqual(colors);
  });

  it.each<[what: string, series: object, extra: object, problem: string]>([
    ['a stroke of the map', route([{ ...ACROSS, value: 1 }], { color: undefined }), { style: { stroke: RED } }, 'style.stroke is not allowed: the lines of series[0] are coloured by value'],
    ['a fill of the map', flow([{ ...ACROSS, size: 1, value: 1 }], { color: undefined }), { style: { fill: RED }, sizeAxis: { title: 'Size' } }, 'style.fill is not allowed: series[0] is coloured by value'],
  ])('refuses %s over the colours of values', (_, series, extra, problem) => {
    expect(drawing([series], extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each<[whose: string, flowStyle: object, width: number]>([['the map', {}, 0.5], ['the series', { strokeWidth: 2 }, 2]])('gives the outline of narrow flows the width that is theirs, whatever that of %s', (_, style, width) => {
    expect(outlineWidthOf(draw([bar([{ ...ACROSS, size: 1 }, { ...UP, size: 100 }], { style })], { style: { roughness: 0, strokeWidth: 3 } }), 'Across: 1')).toBe(width);
  });

  // With all of the wobble a band so narrow would reach some 3 units further.
  it('leaves narrow flows most of their shape', () => {
    const [left, , right] = reachOf(draw([bar([{ ...UP, size: 1 }, { ...ACROSS, size: 100 }])], { style: {} }), 'Up: 1');

    expect(right - left).toBeLessThan(4);
  });
});

// More places than the million that a map adds at most: some 840 a line on a map this magnified, which bends it in many steps.
const FAR_AWAY = Array.from({ length: 1300 }, () => ({ from: at(-60, 0), to: at(70, 1) }));

describe('the limits of a map', () => {
  // U+0958 is laid out as two characters, a letter and the dot under it.
  it.each<[what: string, name: string]>([['as they are', 'n'.repeat(600)], ['as they are laid out', '\u0958'.repeat(300)]])('leave out a label of two names that are too long together %s, and keep its tooltip', (_, name) => {
    const layout = draw([route([{ from: at(5, 15, { name }), to: at(25, 15, { name }) }], { labels: 'name' })]);

    expect(wordsBeside(layout)).toEqual([]);
    expect(titles(layout)).toEqual(['Square', `${name} to ${name}`]);
  });

  it('hold for the places added along lines', () => {
    expect(drawing([route(FAR_AWAY)], { fit: { west: 15, south: 15, east: 15.001, north: 15.001 } })).toThrow('Drawing too complex (more than 1000000 places along its edges)');
  });
});

describe('the legend of lines', () => {
  it.each<[what: string, series: object[], extra: object, words: string[]]>([
    ['says nothing of routes alone', [route([ACROSS])], {}, []],
    ['names routes alone where it is asked for', [route([ACROSS])], { legend: 'top' }, ['Routes']],
    ['names routes beside others', [route([ACROSS]), points([at(5, 0)])], {}, ['Points', 'Routes']],
    ['shows the sizes of flows alone', [flow([{ ...ACROSS, size: 74 }])], {}, ['50', '20', '10']],
    ['shows them under their title', [flow([{ ...ACROSS, size: 74 }])], { sizeAxis: { title: 'Trains' } }, ['Trains', '50', '20', '10']],
    ['names flows beside others', [flow([{ ...ACROSS, size: 3 }]), route([UP])], {}, ['Flows', 'Routes', '2', '1', '0.5']],
    ['leaves the names of lines by value to the colour axis', [route([{ ...ACROSS, value: 2 }, { ...UP, value: 4 }], { color: undefined })], { colorAxis: { type: 'linear', min: 0, max: 5 } }, ['0', '5']],
    ['shows how one without a value is drawn', [route([{ ...ACROSS, value: 2 }, { ...UP, value: null }], { color: undefined })], { colorAxis: { type: 'linear', min: 0, max: 5 } }, ['0', '5', 'no value']],
    ['also where only a part of the band of a flow is in view', [bar([{ ...ACROSS, size: 1, value: 2 }, { from: at(5, 31.5), to: at(25, 31.5), size: 1, value: null }], { color: undefined })], { width: 640, legend: 'right', colorAxis: { type: 'linear', min: 0, max: 5 }, sizeAxis: { title: 'Size' } }, ['Size', '1', '0.5', '0.2', '0', '5', 'no value']],
    ['but not where that is out of view', [route([{ ...ACROSS, value: 2 }, { from: at(40, 0), to: at(50, 0), value: null }], { color: undefined })], { colorAxis: { type: 'linear', min: 0, max: 5 } }, ['0', '5']],
  ])('%s', (_, series, extra, words) => {
    expect(legendOf(series, extra)).toEqual(words);
  });

  // Sizes of 100, 50 and 20 are bands of their widths, the last as a line. A route is a line beside its name.
  it('shows them as they are drawn', () => {
    expect(sizesIn(legendIn(draw([flow([{ ...ACROSS, size: 100 }])], { legend: 'right' })))).toEqual([near([24, 13.6], 1), near([24, 6.8], 1), near([24, 0], 1)]);
    expect(sizesIn(legendIn(draw([route([ACROSS])], { legend: 'top' })))).toEqual([near([10, 0], 1)]);
    expect(lines(draw([route([ACROSS])], { legend: 'top' }), RED, 1.8)).toHaveLength(2);
  });

  it('shows a flow in the style of its series', () => {
    expect(legendShapes(draw([flow([{ ...ACROSS, size: 1 }], { style: { fill: '#0000ff' } }), route([UP])], { legend: 'top' }))[0]!.paths.map(({ fill, stroke }) => (fill === 'none' ? stroke : fill))).toContain('#0000ff');
  });

  // 40, 20 and 8 wide.
  it('keeps wide flows 3 units apart', () => {
    const [first, second] = legendIn(draw([flow([{ ...ACROSS, size: 100 }])], { legend: 'right', sizeAxis: { largest: 40 } })).map((shape) => reach([shape]));

    expect(second![1] - first![3]).toBeCloseTo(3, 0);
  });

  it('shows the widths of sizes whatever the style of the map says', () => {
    const layout = draw([flow([{ ...ACROSS, size: 10 }])], { legend: 'right', sizeAxis: { largest: 4 }, style: { strokeWidth: 3 } });

    expect(strokeWidthsIn(legendIn(layout).slice(1))).toEqual([2, 1]);
  });

  it('stands on the right beside flows, and above routes', () => {
    expect(middleOf(draw([flow([{ ...ACROSS, size: 74 }])], { legend: undefined }), '50')[0]).toBeGreaterThan(290);
    expect(middleOf(draw([route([ACROSS]), points([at(5, 0)])], { legend: undefined }), 'Routes')[1]).toBeLessThan(20);
  });
});

const NAMES = { labels: 'name' };
/** Every text that is laid out to see how far it reaches, while a map with these series is drawn. */
const measuredIn = (series: object[]) => { const extent = vi.spyOn(Drawing.prototype, 'extent'); draw(series); const texts = extent.mock.calls.map(([text]) => text); extent.mockRestore(); return texts; };
// 1 unit wide and 0.004 units long: too small to be drawn, where it has no head.
const SPECK = { from: at(15, 15), to: at(15, 15.0004), name: 'Speck', size: 1 };
/** The names of those of a map's flows that it shows, by its tooltips. */
const flowsIn = (tooltips: readonly string[]) => tooltips.filter((text) => text.startsWith('Flow')).map((text) => text.slice(0, -': 1'.length));
// From 130 units down to 0.002, each in a row of its own.
const SHORTER_AND_SHORTER = Array.from({ length: 40 }, (_, i) => ({ from: at(10, 0.5 + 0.7 * i), to: at(10 + 13 * 0.75 ** i, 0.5 + 0.7 * i), name: `Flow ${i}`, size: 1 }));

describe('the names of lines', () => {
  // Nothing counts that work where no line is drawn: thousands of long names would take seconds.
  it.each<[what: string, labels: string, written: string, unwritten: string]>([
    ['names', 'name', 'Across', 'Speck'],
    ['values', 'value', '100', '1'],
  ])('are laid out only for lines that are drawn: %s', (_, labels, written, unwritten) => {
    const texts = measuredIn([bar([{ ...ACROSS, size: 100 }, SPECK], { labels })]);

    expect(texts).toContain(written);
    expect(texts).not.toContain(unwritten);
  });

  // Beside one of size 100 they are 1 unit wide, and seen from a hundredth of a square unit on: from 0.01 units of length, or from
  // 0.0032 with a head.
  it.each<[what: string, extra: object, drawn: number]>([['bands', { links: 'line' }, 33], ['bands with a head', { links: 'arrow' }, 37]])('are laid out only for lines that are drawn, however short: %s', (_, extra, drawn) => {
    const series = [flow([{ ...ACROSS, size: 100 }, ...SHORTER_AND_SHORTER], { bend: 0, labels: 'name', ...extra })];
    const there = titles(draw(series));

    expect(flowsIn(there)).toHaveLength(drawn);
    expect(measuredIn(series)).toEqual(['Across', ...flowsIn(there)]);
  });

  it('are left out unless they are asked for', () => {
    expect(wordsBeside(draw([route([ACROSS])]))).toEqual([]);
  });

  it.each<[what: string, series: object, extra: object, words: string[]]>([
    ['a name', route([ACROSS], NAMES), {}, ['Across']],
    ['both ends where there is no name', route([{ from: at(5, 15, { name: 'A' }), to: at(25, 15, { name: 'B' }) }], NAMES), {}, ['A to B']],
    ['a size', flow([{ ...UP, size: 1200 }], { labels: 'value' }), {}, ['1,200']],
    ['a value', route([{ ...ACROSS, value: 3 }], { labels: 'value', color: undefined }), {}, ['3']],
    ['a size and a value', flow([{ ...UP, size: 1200, value: 3 }], { labels: 'value', color: undefined }), { sizeAxis: { title: 'Size' } }, ['1,200, 3']],
    ['nothing for a value that is not known', route([{ ...ACROSS, value: 3 }, { ...UP, value: null }], { labels: 'value', color: undefined }), {}, ['3']],
  ])('say %s', (_, series, extra, words) => {
    expect(wordsBeside(draw([series], extra))).toEqual(words);
  });

  it('stand in the middle of their lines, each on a plate', () => {
    const layout = draw([route([UP], NAMES)]);

    expect(middleOf(layout, 'Up')).toEqual(near([170, 170], 0));
    expect(platesOf(layout)).toBe(1);
  });

  // In view they run from 10 to 180. The band of a flow is drawn from beyond that.
  it('stand in the middle of what is in view', () => {
    expect(middleOf(draw([bar([{ ...ACROSS, from: at(-40, 0), to: at(16, 0), size: 1 }], NAMES)]), 'Across')[0]).toBeCloseTo(95, 0);
    expect(middleOf(draw([route([{ ...ACROSS, from: at(-40, 0), to: at(16, 0) }], NAMES)]), 'Across')[0]).toBeCloseTo(95, 0);
  });

  // From 170° E over 180° to 100° W: 10° in the east of the map, and 80° in its west.
  it('stand in the middle of the longest stretch', () => {
    expect(middleOf(draw([route([{ from: at(170, 0), to: at(-100, 0), name: 'Over' }], NAMES)], WORLD), 'Over')[0]).toBeLessThan(200);
  });

  it('are left out where they would leave the map', () => {
    expect(wordsBeside(draw([route([{ from: at(0, 5), to: at(0, 25), name: 'Near the edge' }], NAMES)]))).toEqual([]);
  });

  it('give way to those of wider flows, and to dots', () => {
    expect(wordsBeside(draw([flow([{ from: at(5, 15), to: at(25, 15), name: 'Narrow', size: 1 }, { from: at(15, 5), to: at(15, 25), name: 'Wide', size: 2 }], { ...NAMES, bend: 0 })]))).toEqual(['Wide']);
    expect(wordsBeside(draw([route([UP], NAMES), points([at(15, 15)])]))).toEqual([]);
  });

  it.each<[apart: number, words: string[]]>([[25, ['Up']], [27, ['Up', 'Down']]])('keep 3 units between them: of two lines %d units apart', (apart, words) => {
    expect(wordsBeside(draw([route([{ ...UP, from: at(10, 5), to: at(10, 25) }, { ...DOWN, from: at(10 + apart / 10, 25), to: at(10 + apart / 10, 5) }], NAMES)]))).toEqual(words);
  });

  it('are left out where they would hide the end of their line', () => {
    expect(wordsBeside(draw([route([{ from: at(15, 15), to: at(16, 15), name: 'Far too long' }], NAMES)]))).toEqual([]);
  });
});

const DOT = at(15, 15, { name: 'Dot' });
const FROM_EVERY_SIDE = [at(25, 15), at(5, 15), at(15, 25), at(15, 5)].map((from) => ({ from, to: DOT, size: 1 }));

describe('names beside lines', () => {
  // On the right of a dot, unless a line comes in from there.
  it.each<[from: string, line: object, side: 'left' | 'right']>([
    ['the left', { from: at(5, 15), to: DOT }, 'right'],
    ['the right', { from: at(25, 15), to: DOT }, 'left'],
  ])('stand on the free side of a dot that a line reaches from %s', (_, line, side) => {
    expect(sideOf(boxOf(draw([flow([{ ...line, size: 1 }], { bend: 0 }), points([DOT], NAMES)]), 'Dot'), 170)).toBe(side);
  });

  it('stand clear of one another', () => {
    const layout = draw([route([{ from: at(5, 2), to: at(25, 2) }]), points([at(15, 15, { name: 'Left' }), at(15.5, 15, { name: 'Right' })], NAMES)]);

    expect(besides(layout).map(({ x }) => x > 170)).toEqual([false, true]);
  });

  it('stand over a line where no side is free, rather than not at all', () => {
    expect(wordsBeside(draw([flow(FROM_EVERY_SIDE, { bend: 0 }), points([DOT], NAMES)]))).toEqual(['Dot']);
  });

  it('are written over lines on plates, those of regions too', () => {
    const layout = draw([route([{ from: at(0, 15), to: at(30, 15) }]), points([at(5, 15, { name: 'Dot' })], NAMES)], { labels: 'name' });

    expect(wordsBeside(layout)).toEqual(['Square', 'Dot']);
    expect(platesOf(layout)).toBe(2);
  });

  // The middle of the region is where the flow starts.
  it('leave the ends of lines to be seen, those of regions too', () => {
    const { top, bottom } = boxOf(draw([flow([{ from: { id: 's' }, to: at(28, 15), size: 1 }], { bend: 0 })], { labels: 'name' }), 'Square');

    expect(Math.max(top - 170, 170 - bottom)).toBeGreaterThan(0);
  });

  it('leave a region without a value the ground it has', () => {
    const layout = draw([{ type: 'choropleth', name: 'V', data: [['s', null]] }, route([{ from: at(0, 15), to: at(30, 15) }])], { labels: 'name' });

    expect(colorsOf(layout, 'Square: no value')[0]).toEqual([GROUND]);
  });
});
