import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { Drawing } from '@borrowdale/charts/internal';
import type { Point } from '@borrowdale/core';
import { layoutMap, type ChartLayout, type GeoJson, type MapSpec } from '@borrowdale/geo';
import { excalifont } from '@borrowdale/text';
import { coversOf } from '../src/covers.js';
import { regionLabel } from '../src/region-labels.js';
import type { Rings } from '../src/rings.js';
import { fills, reach, shapes, textsOn, titles, written } from './support/layout.js';
import { box, mapOf, ROW, square } from './support/squares.js';

const INK = '#333';
const WHITE = '#ffffff';
const draw = (map: GeoJson, extra: object = {}) => layoutMap({
  width: 300, height: 300, map, labels: 'name', sphere: false, graticule: false, projection: { type: 'equirectangular' }, fit: 'map', ...extra,
} as unknown as MapSpec);
const colored = (from: string, extra: object = {}) => draw(ROW, {
  legend: 'none', colorAxis: { type: 'linear', min: 0, max: 10, stops: [from, from] }, series: [{ type: 'choropleth', name: 'V', data: [['a', 5]] }], ...extra,
});
/** The box of what is written on the only region of a map of 30° by 30°, in degrees: `[west, south, east, north]`. */
function writtenOn(map: GeoJson): [number, number, number, number] {
  const { x, y, width, height } = written(draw(map))[0]!.box;
  const [left, top, right, bottom] = edges(map);
  const [across, up] = [30 / (right - left), 30 / (bottom - top)];
  return [(x - left) * across, (bottom - y - height) * up, (x + width - left) * across, (bottom - y) * up];
}
const inksOf = (layout: ChartLayout) => written(layout).map(({ fill }) => fill);
const platesOf = (layout: ChartLayout) => fills(layout).filter((fill) => fill === WHITE);
/** Whether two boxes of degrees share any ground. */
const overlap = (a: readonly number[], b: readonly number[]) => a[0]! < b[2]! && b[0]! < a[2]! && a[1]! < b[3]! && b[1]! < a[3]!;
/** The box round the region as drawn, from the numbers of its first fill. */
const edges = (map: GeoJson) => reach([shapes(draw(map))[0]!]);
const LEANING = mapOf({ type: 'Feature', id: 's', properties: { name: 'Name' }, geometry: { type: 'Polygon', coordinates: [[[0, 0], [30, 0], [30, 30], [10, 30], [0, 0]]] } });
const SOLID = mapOf(square('s', 'Name', [0, 0, 30, 30]));
// A hole over the middle, one as small as a dot in it, and a cut as thin as a hair from the south edge past it.
const HOLE = [12, 12, 18, 18] as const;
const DOT = [14.9, 14.9, 15.1, 15.1] as const;
const CUT = [14.95, 0, 15.05, 20] as const;
const SLIT = mapOf({ type: 'Feature', id: 's', properties: { name: 'Name' }, geometry: { type: 'Polygon', coordinates: [
  [[0, 0], [14.95, 0], [14.95, 20], [15.05, 20], [15.05, 0], [30, 0], [30, 30], [0, 30], [0, 0]],
] } });
// A square of 8° beside one of 20°, both of one region, the smaller first.
const TWO_AREAS = mapOf({ type: 'Feature', id: 's', properties: { name: 'Name' }, geometry: { type: 'MultiPolygon', coordinates: [[box(0, 0, 8, 8)], [box(10, 0, 30, 20)]] } });

/** A region of two triangles that meet at a corner, drawn as one ring: it runs round one of them each way. */
const bowTie = (...ring: Point[]) => mapOf({ type: 'Feature', id: 's', properties: { name: 'Tie' }, geometry: { type: 'Polygon', coordinates: [ring] } });

const newDrawing = () => new Drawing({ seed: '1', font: excalifont, fontSize: 12, style: {} });
/** The middle of a name on an area of the drawing, on which others are drawn later. */
const middleOn = (area: Rings, ...later: Rings[]) =>
  regionLabel(newDrawing(), [area], 'Name', WHITE, [], coversOf([[area], ...later.map((one) => [one])])(0))?.nodes.flatMap((node) => (node.kind === 'text' ? [node.text.pivot] : []));
// A ring that runs to and fro along one line, from corner to corner of its box: nothing is inside it, and every row of
// places tried has some left that no edge reaches.
const SLANTED = Array.from({ length: 1000 }, (_, i): Point => (i % 2 ? [i / 100, 1000 - i / 100] : [1000 - i / 100, i / 100]));
/** How often the numbers of each position are read, on average, to find that a name has no room on a region: `NaN` where it has. */
function readsOfEach(ring: Point[]): number {
  let reads = 0;
  const counting = <T extends object>(list: T): T => new Proxy(list, { get: (whole, key) => { reads += /^\d+$/.test(String(key)) ? 1 : 0; return Reflect.get(whole, key); } });
  const label = regionLabel(newDrawing(), [[counting(ring.map(counting))]], 'Name', undefined, []);
  return label === undefined ? reads / ring.length : NaN;
}

describe('names on regions', () => {
  it('are left out by default', () => {
    expect(written(draw(SOLID, { labels: undefined }))).toEqual([]);
  });

  it('stand in the middle of a region', () => {
    const [west, south, east, north] = writtenOn(SOLID);

    expect([(west + east) / 2, (south + north) / 2]).toEqual([expect.closeTo(15, 0), expect.closeTo(15, 0)]);
  });

  // The centre of mass of a square of 30° whose west side leans in by 10° at the top.
  it('stand at the centre of a region, wherever it is', () => {
    const [west, south, east, north] = writtenOn(LEANING);

    expect([(west + east) / 2, (south + north) / 2]).toEqual([expect.closeTo(17.33, 1), expect.closeTo(14, 1)]);
  });

  // In the middle of each stands what a name must not run over.
  it.each([
    ['a hole', mapOf(square('s', 'Name', [0, 0, 30, 30], HOLE)), HOLE],
    ['a hole smaller than a letter', mapOf(square('s', 'Name', [0, 0, 30, 30], DOT)), DOT],
    ['a cut narrower than a letter', SLIT, CUT],
  ])('stay clear of %s, and near the middle', (_, map, inTheWay) => {
    const box = writtenOn(map);

    expect(overlap(box, inTheWay)).toBe(false);
    expect(overlap(box, [8, 8, 22, 22])).toBe(true);
  });

  // Its two halves all but cancel, so what is left of them puts its centre of mass far off the map.
  it.each([
    ['west', bowTie([0, 0], [30, 30], [30, 0], [0, 30], [0, 0])],
    ['east', bowTie([30, 0], [0, 30], [0, 20], [0, 0], [30, 30], [30, 0])],
    ['south', bowTie([0, 0], [30, 30], [0, 30], [30, 0], [0, 0])],
    ['north', bowTie([0, 30], [30, 0], [0, 0], [30, 30], [0, 30])],
  ])('stand near the middle of a region whose ring crosses itself, off the crossing, though its centre of mass lies in the far %s', (_, map) => {
    const box = writtenOn(map);

    expect(overlap(box, [15, 15, 15, 15])).toBe(false);
    expect(overlap(box, [8, 8, 22, 22])).toBe(true);
  });

  it('stand on the largest area of a region', () => {
    const [label] = written(draw(TWO_AREAS));

    expect(label!.box.x).toBeGreaterThan(100);
  });

  it('are left out where they do not fit, and the tooltips stay', () => {
    const layout = draw(mapOf(square('s', 'A name far longer than the square it belongs to is wide, by a good deal', [0, 0, 30, 30])));

    expect(written(layout)).toEqual([]);
    expect(titles(layout)).toEqual(['A name far longer than the square it belongs to is wide, by a good deal']);
  });

  // Some 500 places are tried, in 23 rows, and the region is gone over once for each row and a few times more. Holding each
  // place against every edge took 3 s on a region of 100,000 positions.
  it('are looked for without going over the region for each place', () => {
    expect(readsOfEach(SLANTED)).toBeLessThan(600);
  });

  // A strip from top to bottom, right of the middle, over the end of a name written there.
  it('keep clear of what lies on any part of the region', () => {
    expect(middleOn([[[0, 0], [200, 0], [200, 100], [0, 100]]], [[[110, 0], [120, 0], [120, 100], [110, 100]]])).toEqual([[91.67, 50]]);
  });

  it('add the characters the font lacks to those the layout lists', () => {
    const tokyo = mapOf(square('t', '東京', [0, 0, 30, 30]));

    expect(draw(tokyo).missing).toEqual(['東', '京']);
    expect(draw(tokyo, { labels: 'none' }).missing).toEqual([]);
  });

  it('are the ids of regions without a name', () => {
    expect(textsOn(draw(ROW))).toEqual(['Ay', 'Bee', 'c']);
    expect(written(draw(mapOf(square(undefined, undefined, [0, 0, 30, 30]))))).toEqual([]);
  });
});

describe('values on regions', () => {
  it('are written as the tooltips write them, on the regions that have one', () => {
    const layout = colored(WHITE, { labels: 'value', colorAxis: { type: 'linear', format: { decimals: 1, suffix: ' years' } } });

    expect(textsOn(layout)).toEqual(['5.0 years']);
    expect(titles(layout)[0]).toBe('Ay: 5.0 years');
  });
});

describe('the regions of a group', () => {
  it('have their names written on them, and no value', () => {
    const series = [{ type: 'choropleth', name: 'V', data: [['a', 5]] }, { type: 'regions', name: 'Members', data: [2] }];

    expect(textsOn(draw(ROW, { series, labels: 'value' }))).toEqual(['5']);
    expect(textsOn(draw(ROW, { series }))).toEqual(['Ay', 'Bee', 'c']);
  });
});

describe('the colour of what is written', () => {
  it.each([
    ['white on a dark region', '#102030', WHITE],
    ['the ink on a light one', '#f0f0c0', INK],
  ])('is %s', (_, color, fill) => {
    expect(written(colored(color))[0]).toMatchObject({ text: 'Ay', fill });
  });

  // Its colour, as a name, cannot be told to be dark, and hatching runs through letters.
  it.each([
    ['a hatched group', { series: [{ type: 'regions', name: 'G', data: ['a'] }] }, 1],
    ['regions with no value', { legend: 'none', series: [{ type: 'choropleth', name: 'V', data: [] }] }, 3],
    ['land whose colour is a name', { color: 'navy' }, 3],
    ['land whose colour is a code', { color: '#eeeeee' }, 0],
  ])('is the ink, on %s with a white plate where it needs one', (_, extra, plates) => {
    const layout = draw(ROW, extra);

    expect(platesOf(layout)).toHaveLength(plates);
    expect(inksOf(layout)).toEqual([INK, INK, INK]);
  });
});
