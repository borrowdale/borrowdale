import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { BLACK_TO_WHITE, filledIn, fills, GREY, GROUND, legendShapes, legendTexts, legendWords, lines, reach, shapes, strokedIn, titles } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

const LAND = '#dfe8dc';
// A fifth of the palette's first colour, the rest white.
const TINT = '#faeccc';
const draw = (extra: object) => layoutMap({
  width: 300, height: 200, map: ROW, sphere: false, graticule: false, borders: 'none', projection: { type: 'equirectangular' }, fit: 'map', ...extra,
} as unknown as MapSpec);
const drawing = (extra: object) => () => draw(extra);
// So close up, places added along the edges of the regions around take most of what a map may add.
const CLOSE_UP = { width: 1000, height: 1000, map: countries, borders: 'all', graticule: true, sphere: true, projection: { type: 'azimuthalEqualArea' }, fit: { west: 19, south: 47, east: 19.01, north: 47.01 } };
const byValue = (data: unknown, extra: object = {}) => draw({ colorAxis: BLACK_TO_WHITE, legend: 'none', series: [{ type: 'choropleth', name: 'V', data }], ...extra });
const grouped = (data: unknown, extra: object = {}, own: object = {}) => draw({ series: [{ type: 'regions', name: 'Members', data, ...own }], ...extra });
/** How far down the drawing the region whose value is black starts. */
const topOf = (layout: ChartLayout) => reach(filledIn(layout, '#000000'))[1];
/** How far the map of a layout reaches, without its legend. */
const reachOfMap = (layout: ChartLayout) => reach(shapes(layout).slice(legendShapes(layout).length));
/** How far the marks of a layout reach, each on its own. */
const reachOfMarks = (layout: ChartLayout) => layout.nodes.flatMap((node) => (node.kind === 'mark' ? [reach(shapes({ ...layout, nodes: [node] }))] : []));
/** The colours of the strokes of some shapes, each once. */
const inksOf = (found: ReturnType<typeof shapes>) => [...new Set(found.flatMap(({ paths }) => paths.map(({ stroke }) => stroke)))].filter((stroke) => stroke !== 'none');
const everyValue = (extra: object) => byValue([['a', 0], [2, 5], ['c', 10]], extra);
/** The colours of the lines that close the seams, in order: those a unit wide that are no hatching. */
const seams = (layout: ChartLayout) => shapes(layout).map(({ paths }) => paths[0]!)
  .filter(({ fill, stroke, strokeWidth }) => fill === 'none' && strokeWidth === 1 && stroke !== GREY).map(({ stroke }) => stroke);

// A square in view, and a region behind the globe with 3,600 edges of 160 degrees.
const FAR_UP = Array.from({ length: 3600 }, (_, i) => [i % 2 ? -100 : 100, 20 + i / 180]);
const WITH_FAR_SIDE = mapOf(square('a', 'Ay', [0, 0, 10, 10]), { type: 'Feature', id: 'far', geometry: { type: 'Polygon', coordinates: [[...FAR_UP, [100, 41], [100, 19], FAR_UP[0]]] } });

const IN_VIEW = [{ longitude: 19.005, latitude: 47.005 }];

// Each on its own, as one takes a second or so.
describe('the places added along edges', () => {
  it.each<[what: string, series: object[] | undefined]>([
    ['without series', undefined],
    ['of values', [{ type: 'choropleth', name: 'V', data: [['HUN', 1]] }]],
    ['of sizes', [{ type: 'cartogram', name: 'S', data: [['HUN', 1]] }]],
    ['of hexagons', [{ type: 'hexbin', name: 'H', data: IN_VIEW }]],
    ['of density', [{ type: 'density', name: 'D', data: IN_VIEW }]],
  ])('stay within their limit close up on a map %s', { timeout: 30_000 }, (_, series) => {
    expect(drawing({ ...CLOSE_UP, series })).not.toThrow();
  });

  // They take a quarter of the limit there, and the regions most of the rest.
  it('are not those of the edge of the globe where nothing needs it', { timeout: 30_000 }, () => {
    expect(drawing({ ...CLOSE_UP, sphere: false, graticule: false, fit: { west: 19, south: 47, east: 19.0015, north: 47.0015 } })).not.toThrow();
    expect(drawing({ ...CLOSE_UP, sphere: true, graticule: false, fit: { west: 19, south: 47, east: 19.0015, north: 47.0015 } })).toThrow('places along its edges');
  });
});

describe('regions coloured by value', () => {
  it('fills each in the colour of its value, and says it in its tooltip', () => {
    const layout = byValue([['a', 0], [2, 5], ['c', 10]]);

    expect(fills(layout)).toEqual(['#000000', '#808080', '#ffffff']);
    expect(titles(layout)).toEqual(['Ay: 0', 'Bee: 5', 'c: 10']);
  });

  it('writes values as the colour axis does', () => {
    expect(titles(byValue([['a', 7.26]], { colorAxis: { ...BLACK_TO_WHITE, format: { decimals: 1, suffix: ' years' } } }))[0]).toBe('Ay: 7.3 years');
  });

  it('hatches a region without a value in grey, given as null or left out', () => {
    const layout = byValue([['a', 0], [2, null]]);

    expect(fills(layout)).toEqual(['#000000', GROUND, GROUND]);
    expect(strokedIn(layout, GREY)).toHaveLength(2);
    expect(titles(layout)).toEqual(['Ay: 0', 'Bee: no value', 'c: no value']);
  });

  // The far square is in view until the legend takes a second row. Without that row it would be in view again.
  it('keeps "no value" in the legend where the row it takes pushes the last region without one out of view', () => {
    const layout = draw({
      width: 222, height: 460, legend: 'top', projection: { type: 'equirectangular' }, fit: { west: 0, south: 0, east: 30, north: 30 },
      map: mapOf(square('near', 'Near', [0, 0, 30, 30]), square('far', 'Far', [0, 44.7, 30, 54.7])),
      colorAxis: { type: 'linear', title: 'Years' }, series: [{ type: 'choropleth', name: 'V', data: [['near', 1]] }],
    });

    expect(legendWords(layout)).toContain('no value');
    expect(titles(layout)).toEqual(['Near: 1']);
  });

  it('draws a region without a value in grey whatever the style of the map and of the series', () => {
    const layout = byValue([['a', 0]], { style: { fillStyle: 'dots' }, series: [{ type: 'choropleth', name: 'V', data: [['a', 0]], style: { fillWeight: 3 } }] });

    expect(strokedIn(layout, GREY)).toHaveLength(2);
    expect(fills(layout)).toEqual([GROUND, GROUND]);
  });

  it('hatches the colours for a fill style that is not solid', () => {
    const layout = byValue([['a', 0], [2, 0], ['c', 0]], { style: { fillStyle: 'hachure' } });

    expect(fills(layout)).toEqual([]);
    expect(strokedIn(layout, '#000000')).toHaveLength(3);
  });

  it('shares one scale between two series', () => {
    const layout = draw({ legend: 'none', colorAxis: { type: 'linear', stops: ['#000000', '#ffffff'] }, series: [
      { type: 'choropleth', name: 'One', data: [['a', 0]] }, { type: 'choropleth', name: 'Two', data: [[2, 5], ['c', 10]] },
    ] });

    expect(fills(layout)).toEqual(['#000000', '#808080', '#ffffff']);
  });
});

describe('groups of regions', () => {
  // Under the hatching lies a pale tint of its colour, for regions too narrow for more than a stroke.
  it('hatches a group in the first colour of the palette, and leaves the rest as land', () => {
    const layout = grouped(['a', 'c']);

    expect(strokedIn(layout, '#e69f00')).toHaveLength(2);
    expect(fills(layout)).toEqual([TINT, LAND, TINT]);
    expect(titles(layout)).toEqual(['Ay: Members', 'Bee', 'c: Members']);
  });

  it('takes a colour, and a flat fill, of its own', () => {
    expect(fills(grouped(['a'], {}, { color: '#123456', style: { fillStyle: 'solid' } }))).toEqual(['#123456', LAND, LAND]);
    expect(fills(grouped(['a'], { color: '#abcdef' }, { style: { fill: '#654321', fillStyle: 'solid' } }))).toEqual(['#654321', '#abcdef', '#abcdef']);
  });

  it('hatches a group whose colour is a name with no tint under it', () => {
    expect(fills(grouped(['a'], {}, { color: 'seagreen' }))).toEqual([LAND, LAND]);
  });

  // Flat, it has the seams of a flat fill.
  it('puts the style of a series over that of the map', () => {
    const layout = grouped(['a', 2, 'c'], { style: { fillStyle: 'hachure' } }, { color: '#123456', style: { fillStyle: 'solid' } });

    expect(fills(layout)).toEqual(['#123456', '#123456', '#123456']);
    expect(lines(layout, '#123456', 1)).toHaveLength(2);
  });

  it('stands beside values, where a region in neither has none', () => {
    const layout = draw({ colorAxis: BLACK_TO_WHITE, series: [{ type: 'choropleth', name: 'V', data: [['a', 0]] }, { type: 'regions', name: 'Members', data: [2] }] });

    expect(titles(layout)).toEqual(['Ay: 0', 'Bee: Members', 'c: no value']);
    expect(layout.labels).toEqual(['Members', '0', '10', 'no value']);
  });
});

describe('the paint of regions', () => {
  it('has the tint of the fill that a group is given in its style', () => {
    expect(fills(grouped(['a'], {}, { style: { fill: '#000000' } }))).toContain('#cccccc');
  });

  it('has the style of the values it shows', () => {
    expect(fills(byValue([['a', 0], [2, 5], ['c', 10]], { series: [{ type: 'choropleth', name: 'V', data: [['a', 0], [2, 5], ['c', 10]], style: { fillStyle: 'hachure' } }] }))).toEqual([]);
  });

  it('lies on its own region where several have no id', () => {
    const [first, , last] = reachOfMarks(draw({ map: mapOf(square(undefined, 'First', [0, 0, 10, 10]), square('b', 'Bee', [10, 0, 20, 10]), square(undefined, 'Last', [20, 0, 30, 10])) }));

    expect(last![0]).toBeGreaterThan(first![2]);
  });
});

describe('the legend of a map', () => {
  it('shows the colour axis above the map by default, and what no value looks like where a region has none', () => {
    expect(byValue([['a', 0], [2, 5], ['c', 10]], { legend: undefined, colorAxis: { ...BLACK_TO_WHITE, title: 'Years' } }).labels).toEqual(['Years', '0', '10']);
    expect(byValue([['a', 0]], { legend: undefined }).labels).toEqual(['0', '10', 'no value']);
  });

  it('leaves out the "no value" swatch where every region without a value is in a group', () => {
    const series = [{ type: 'choropleth', name: 'V', data: [['a', 0]] }, { type: 'regions', name: 'Members', data: [2, 'c'] }];

    expect(draw({ colorAxis: BLACK_TO_WHITE, series }).labels).toEqual(['Members', '0', '10']);
  });

  it('names two groups by default, and one only where it is asked for', () => {
    const two = [{ type: 'regions', name: 'Members', data: ['a'] }, { type: 'regions', name: 'Candidates', data: [2] }];

    expect(draw({ series: two }).labels).toEqual(['Members', 'Candidates']);
    expect(grouped(['a']).labels).toEqual([]);
    expect(grouped(['a'], { legend: 'bottom' }).labels).toEqual(['Members']);
  });

  // A box on the first square, on a drawing too narrow to show the ones beside it.
  it('leaves out the "no value" swatch where no region without a value is in view', () => {
    const alone = { legend: 'top', height: 300, fit: { west: 2, south: 2, east: 8, north: 8 } };

    expect(titles(byValue([['a', 0]], alone))).toEqual(['Ay: 0']);
    expect(byValue([['a', 0]], alone).labels).toEqual(['0', '10']);
    expect(byValue([['a', 0]], { ...alone, fit: 'map' }).labels).toEqual(['0', '10', 'no value']);
  });

  it.each([
    ['a flat fill', { fillStyle: 'solid' }],
    ['a stroke', { stroke: '#ff0000' }],
    ['wide hatching', { hachureGap: 12 }],
    ['thick hatching', { fillWeight: 3 }],
    ['thick lines', { strokeWidth: 5 }],
    ['dashed lines', { strokeLineDash: [4, 4] }],
  ])('shows the "no value" swatch as the map draws such a region, whatever the style of the map: %s', (_, style) => {
    const swatch = legendShapes(byValue([['a', 0]], { legend: 'top' }));

    expect(swatch[0]!.paths[0]).toMatchObject({ fill: GROUND });
    expect(swatch[1]!.paths[0]).toMatchObject({ stroke: GREY });
    expect(legendShapes(byValue([['a', 0]], { legend: 'top', style }))).toEqual(swatch);
  });

  it('shows a group as the map draws it, on its tint where it has one', () => {
    const tinted = legendShapes(grouped(['a'], { legend: 'top' }));

    expect(tinted).toHaveLength(2);
    expect(tinted[0]!.paths[0]).toMatchObject({ fill: TINT });
    expect(legendShapes(grouped(['a'], { legend: 'top' }, { color: 'seagreen' }))).toHaveLength(1);
    expect(legendShapes(grouped(['a'], { legend: 'top' }, { style: { fillStyle: 'solid' } }))).toHaveLength(1);
  });

  // Its own style over that of the map, as its regions have it, and no colour of the palette left at its edge.
  it.each([
    ['the map', { style: { fill: '#0000ff' } }, {}, '#0000ff'],
    ['the series', {}, { style: { fill: '#008000' } }, '#008000'],
    ['the series over that of the map', { style: { fill: '#0000ff' } }, { style: { fill: '#008000' } }, '#008000'],
  ])('draws the swatch of a group in the fill of %s', (_, extra, own, color) => {
    expect(inksOf(legendShapes(grouped(['a'], { legend: 'top', ...extra }, own)))).toEqual([color]);
  });

  it('takes its room from the map', () => {
    expect(topOf(everyValue({ legend: 'top' }))).toBeGreaterThan(topOf(everyValue({ legend: 'none' })));
  });

  // At this width the swatch of no value has a row to itself, and at this height the map fills all the room that leaves.
  it('stands clear of the map above it, on as many rows as it takes', () => {
    const layout = byValue([['a', 0]], { legend: 'bottom', width: 160, height: 90 });
    const [scale, , missing] = legendTexts(layout);

    expect(missing!.top).toBeGreaterThan(scale!.bottom);
    expect(reachOfMap(layout)[3]).toBeLessThan(scale!.top);
  });

  // The swatch of no value is the widest row of this legend, and at this height the map fills all the room beside it.
  it('stands clear of the map beside it', () => {
    const layout = byValue([['a', 0]], { legend: 'right', height: 100, colorAxis: { type: 'linear', scale: 'threshold', breaks: [5] } });

    expect(reach(legendShapes(layout))[0]).toBeGreaterThan(reachOfMap(layout)[2]);
  });

  it('leaves the borders where the regions are', () => {
    const layout = byValue([['a', 0]], { legend: 'top', width: 160, height: 90, borders: 'coast' });

    expect(Math.abs(reach(lines(layout, '#333', 0.75))[1] - topOf(layout))).toBeLessThan(4);
  });

  // The region in view has no value, and the title takes its swatch to a second row, so the map is placed twice.
  it('counts the places along edges of a map that is placed twice', { timeout: 30_000 }, () => {
    expect(() => byValue([['AUT', 1]], { ...CLOSE_UP, legend: 'top' })).not.toThrow();
    expect(() => byValue([['AUT', 1]], { ...CLOSE_UP, legend: 'top', colorAxis: { type: 'linear', title: 'x'.repeat(150) } })).toThrow('places along its edges');
  });

  // Its other region takes some 280,000 places along its edges each time it is read, measured or drawn: measured twice, the
  // map would be past the limit of a million.
  it('has the map below it measured once, however often that is placed', { timeout: 30_000 }, () => {
    expect(() => byValue([['far', 1], ['a', null]], { legend: 'top', width: 160, height: 200, projection: { type: 'orthographic' }, map: WITH_FAR_SIDE })).not.toThrow();
  });

  it('stands clear of the map below it, on as many rows as it takes', () => {
    const layout = byValue([['a', 0]], { legend: 'top', width: 160, height: 90 });
    const [scale, , missing] = legendTexts(layout);

    expect(missing!.top).toBeGreaterThan(scale!.bottom);
    expect(topOf(layout)).toBeGreaterThan(missing!.bottom);
  });

  it.each([
    ['a colour axis wider than the map', { legend: 'top', colorAxis: BLACK_TO_WHITE, width: 60 }, 'legend needs'],
    ['a "no value" swatch with no room, whose text is never cut short', { legend: undefined, width: 64, colorAxis: { type: 'linear', scale: 'threshold', breaks: [5] } }, 'the legend, at the top by default, needs 62 units of width for the "no value" swatch, but 48 are left'],
    ['a name with no room', { legend: 'top', width: 32, colorAxis: undefined, series: [{ type: 'regions', name: 'Members', data: ['a'] }] }, 'series[0].name does not fit even cut short'],
  ])('refuses %s, at its place', (_, extra, problem) => {
    expect(() => byValue([['a', 0]], extra)).toThrow(`Invalid chart: ${problem}`);
  });
});

// Where two flat colours meet and no border is drawn, a line in the colour of the first closes the hairline.
describe('the seams between colours', () => {
  it.each([
    ['two colours, each a line in the colour of the first', [['a', 0], [2, 5], ['c', 10]], ['#000000', '#808080']],
    ['regions of one colour, joined into lines of it', [['a', 0], [2, 0], ['c', 0]], ['#000000', '#000000']],
    ['a colour and a region with no value', [['a', 0], [2, 5]], ['#000000', '#808080']],
  ])('closes those of %s', (_, data, expected) => {
    expect(seams(byValue(data))).toEqual(expected);
  });

  it('closes those of a group, in its tint, and leaves the edge of one without a tint as it is', () => {
    expect(seams(grouped([2]))).toEqual([LAND, TINT]);
    expect(lines(grouped([2], {}, { color: 'seagreen' }), LAND, 1)).toEqual([]);
    expect(lines(grouped(['c'], {}, { color: 'seagreen' }), LAND, 1)).toHaveLength(1);
  });

  // Antarctica is cut at the antimeridian in the file, and the cut would run through its name.
  it('lie under the regions, their hatching and their names', () => {
    const { nodes } = draw({ map: countries, labels: 'name', projection: { type: 'azimuthalEqualArea', rotate: [-140, 90] }, fit: { west: -180, east: 180, south: -90, north: -62 }, series: [{ type: 'regions', name: 'G', data: ['ATA'] }] });

    expect(nodes.at(-1)!.kind).toBe('mark');
    expect(nodes[0]).toMatchObject({ kind: 'sketch', sketch: { paths: [{ stroke: TINT, strokeWidth: 1 }] } });
  });

  it('draws none under a border', () => {
    expect(lines(byValue([['a', 0], [2, 5], ['c', 10]], { borders: 'all' }), '#000000', 1)).toEqual([]);
  });
});
