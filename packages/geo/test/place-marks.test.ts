import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { excalifont } from '@borrowdale/text';
import { besides, BLACK_TO_WHITE, fills, legendWords, near, platesOf, reach, shapesOf, titles, wordsBeside, written } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

const RED = '#c92a2a';
// Red, a fifth of it on white.
const PALE_RED = '#f4d4d4';
const WHITE = '#ffffff';
const specOf = (series: object[], extra: object = {}) => ({
  width: 320, height: 320, map: mapOf(square('s', 'Square', [0, 0, 30, 30])), projection: { type: 'equirectangular' }, fit: { west: 0, south: 0, east: 30, north: 30 },
  sphere: false, graticule: false, legend: 'none', series, ...extra,
}) as unknown as MapSpec;
const draw = (series: object[], extra?: object) => layoutMap(specOf(series, extra));
/** How often a layout measures the letter Q. */
function measuresOfQ(series: object[]): number {
  let reads = 0;
  const advances = new Proxy(excalifont.advances, { get: (all, key) => { reads += key === String('Q'.codePointAt(0)) ? 1 : 0; return Reflect.get(all, key) as number; } });
  layoutMap(specOf(series), { font: { ...excalifont, advances } });
  return reads;
}
/** How far the first white plate of a layout reaches. */
const plateIn = (layout: ChartLayout) => reach(layout.nodes.flatMap((node) => (node.kind === 'sketch' && node.sketch.paths[0]!.fill === WHITE ? [node.sketch] : [])).slice(0, 1));
const place = (longitude: number, latitude: number, extra: object = {}) => ({ longitude, latitude, ...extra });
const points = (data: object[], extra: object = {}) => ({ type: 'points', name: 'Points', color: RED, data, ...extra });
const bubble = (data: object[], extra: object = {}) => ({ type: 'bubble', name: 'Bubbles', color: RED, data, ...extra });
const spike = (data: object[], extra: object = {}) => ({ type: 'spike', name: 'Spikes', color: RED, data, ...extra });
const HALL = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V50H0Z' }] };
/** How far a mark reaches, its line's own wobble included. */
const reachOf = (layout: ChartLayout, title: string) => reach(shapesOf(layout, title));
const middleOf = (layout: ChartLayout, title: string) => { const [left, top, right, bottom] = reachOf(layout, title); return [(left + right) / 2, (top + bottom) / 2]; };
const colorsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).map(({ paths }) => paths.map(({ fill, stroke }) => (fill === 'none' ? stroke : fill)));
const PLAIN = { roughness: 0 };
/** How wide a dot of `symbolSize` is in the legend: the one shape that is in no mark, on a map without borders. */
const widthInLegend = (symbolSize: number) => {
  const { nodes } = draw([points([place(10, 20)], { symbolSize, style: PLAIN })], { legend: 'top', borders: 'none' });
  const [left, , right] = reach(nodes.flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : [])));
  return right - left;
};
const dots = (...data: object[]) => ({ type: 'points', name: 'Points', data });
/** What the legend says of some series, where it stands by default. */
const legendOf = (series: object[], extra: object = {}) => legendWords(draw(series, { legend: undefined, ...extra }));
const titled = (series: object[], extra: object = {}) => draw(series, { title: 'Above the map', ...extra });
/** How far down the title of a layout reaches, which is the first of what it writes. */
const underTitle = (layout: ChartLayout) => { const [title] = besides(layout); return title!.y + title!.height; };
/** How far the marks of `C0` to `C3` reach together: left, top, right and bottom. */
const cornersReach = (layout: ChartLayout) => reach(['C0', 'C1', 'C2', 'C3'].flatMap((name) => shapesOf(layout, `${name}: 1`)));
/** The middle of the name of the square, on a map with some series: how far down it lies. */
const nameHeight = (series: object[]) => { const [name] = written(draw(series, { labels: 'name' })); return name!.box.y + name!.box.height / 2; };
/** The colour that shows the value of a mark: that of its hatching or its line, or of a dot. */
const colorOf = (layout: ChartLayout, title: string) => colorsOf(layout, title).at(-1)!.at(-1);
const SIZES = { points: {}, bubble: { size: 4 }, spike: { size: 4 } };
/** Three places by value as marks of a type, the last at `longitude` and without a value. */
const valued = (type: keyof typeof SIZES, longitude: number) => ({
  type, name: 'Valued',
  data: [place(5, 5, { name: 'High', value: 10, ...SIZES[type] }), place(9, 5, { name: 'Low', value: 0, ...SIZES[type] }), place(longitude, 9, { name: 'None', value: null, ...SIZES[type] })],
});
const AXES = { points: { colorAxis: BLACK_TO_WHITE }, bubble: { sizeAxis: { title: 'S' }, colorAxis: BLACK_TO_WHITE }, spike: { sizeAxis: { title: 'S' }, colorAxis: BLACK_TO_WHITE } };
/** How wide the largest circle of a legend is: the first shape that is in no mark, on a map without borders. */
const largestInLegend = (layout: ChartLayout) => {
  const [left, , right] = reach(layout.nodes.flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : [])).slice(0, 1));
  return right - left;
};
/** The tooltips of a globe turned so that begin with `name`, with a bubble on three countries. */
const onGlobe = (name: string, ...rotate: number[]) => titles(layoutMap({
  width: 300, height: 300, map: countries, projection: { type: 'orthographic', rotate },
  series: [{ type: 'bubble', name: 'People', data: [{ id: 'USA', size: 1 }, { id: 'IND', size: 1 }, { id: 'HRV', size: 1 }] }],
} as unknown as MapSpec)).filter((title) => title.startsWith(name));

describe('dots', () => {
  // Of the 320 units of the drawing, 10 are left free on each side, so that a degree takes 10.
  it('stand where their places are, as wide as told', () => {
    const layout = draw([points([place(10, 20, { name: 'Here' })], { symbolSize: 8, style: PLAIN })]);

    expect(reachOf(layout, 'Here')).toEqual(near([106, 106, 114, 114], 0));
  });

  it('are five units wide by default, filled in the colour of their series', () => {
    const layout = draw([points([place(10, 20, { name: 'Here' })], { style: PLAIN })]);

    expect(reachOf(layout, 'Here')).toEqual(near([107.5, 107.5, 112.5, 112.5], 0));
    expect(colorsOf(layout, 'Here')).toEqual([[RED]]);
  });

  it('are as wide in the legend as on the map, up to ten units', () => {
    expect([widthInLegend(6), widthInLegend(60)]).toEqual(near([6, 10], 0));
  });

  it('are hatched on a pale ground past eight units', () => {
    expect(colorsOf(draw([points([place(10, 20, { name: 'Here' })], { symbolSize: 9 })]), 'Here')).toEqual([[PALE_RED], [RED, RED]]);
  });

  // A dot 8 wide ends 4 to the right of its place. With the wobble of other shapes, this one would reach 115.75.
  it('wobble less than other shapes, and as much more as the style says', () => {
    const [, , calm] = reachOf(draw([points([place(10, 20, { name: 'Here' })], { symbolSize: 8 })]), 'Here');
    const [, , wild] = reachOf(draw([points([place(10, 20, { name: 'Here' })], { symbolSize: 8, style: { roughness: 2.5 } })]), 'Here');

    expect([calm, wild]).toEqual(near([114.7, 115.75], 1));
  });

  it('stand at a place of their own, though it is of a region', () => {
    expect(middleOf(draw([points([place(5, 25, { id: 's', name: 'Here' })], { style: PLAIN })]), 'Here')).toEqual(near([60, 60], 0));
  });

  it('take the roughness of the map', () => {
    expect(reachOf(draw([points([place(10, 20, { name: 'Here' })], { symbolSize: 8 })], { style: PLAIN }), 'Here')).toEqual(near([106, 106, 114, 114], 1));
  });
});

describe('a place without a name', () => {
  it.each<[at: [number, number], tooltip: string]>([[[0, 0], '0° N, 0° E'], [[5, -3], '3° S, 5° E'], [[-5, 3], '3° N, 5° W']])('is given by where it is: %j', ([longitude, latitude], tooltip) => {
    expect(titles(draw([points([place(longitude, latitude)])], { fit: { west: -10, south: -10, east: 30, north: 30 } }))).toEqual(['Square', tooltip]);
  });
});

describe('bubbles', () => {
  const TWO = [place(10, 20, { name: 'Small', size: 25 }), place(20, 10, { name: 'Large', size: 100 })];

  it('have areas that follow their sizes, about their places', () => {
    const layout = draw([bubble(TWO, { style: PLAIN })], { sizeAxis: { largest: 60 } });

    expect(reachOf(layout, 'Large: 100')).toEqual(near([180, 180, 240, 240], 0));
    expect(reachOf(layout, 'Small: 25')).toEqual(near([95, 95, 125, 125], 0));
  });

  it('are drawn with the larger under the smaller, whichever series they are of', () => {
    const layout = draw([bubble([TWO[0]!]), bubble([TWO[1]!, place(5, 5, { name: 'Middle', size: 50 })], { name: 'More' })]);

    expect(titles(layout)).toEqual(['Square', 'Large: 100', 'Middle: 50', 'Small: 25']);
  });

  it('are hatched on a pale ground, and flat where the style says so', () => {
    expect(colorsOf(draw([bubble(TWO)]), 'Large: 100')).toEqual([[PALE_RED], [RED, RED]]);
    expect(colorsOf(draw([bubble(TWO, { style: { fillStyle: 'solid' } })]), 'Large: 100')).toEqual([[RED, RED]]);
  });

  // An eighth of the shorter side would be 50 units on the last.
  it.each([[160, 320, 20], [320, 160, 20], [800, 400, 40]])('are an eighth of the shorter side wide, and 40 units at most, on %d by %d', (width, height, wide) => {
    const [left, , right] = reachOf(draw([bubble(TWO, { style: PLAIN })], { width, height }), 'Large: 100');

    expect(right - left).toBeCloseTo(wide, 0);
  });

  it('are as wide as a circle of the same size in the legend', () => {
    const layout = draw([bubble([place(15, 15, { name: 'Here', size: 50 })], { style: PLAIN })], { legend: 'right', borders: 'none' });
    const [left, , right] = reachOf(layout, 'Here: 50');

    expect(right - left).toBeCloseTo(largestInLegend(layout), -0.5);
  });

  it('lie under dots, however large these are and whichever come first', () => {
    const layout = draw([points([place(5, 5, { name: 'Dot' })], { symbolSize: 60 }), bubble([place(5, 5, { name: 'Bubble', size: 1 })])]);

    expect(titles(layout)).toEqual(['Square', 'Bubble: 1', 'Dot']);
  });
});

describe('spikes', () => {
  it('stand on their places, as high as their sizes, those behind first', () => {
    const layout = draw([spike([place(10, 10, { name: 'Near', size: 50 }), place(20, 20, { name: 'Far', size: 100 })], { style: PLAIN })], { sizeAxis: { largest: 80 } });

    expect(reachOf(layout, 'Near: 50')).toEqual(near([106.5, 170, 113.5, 210], 0));
    expect(reachOf(layout, 'Far: 100')).toEqual(near([206.5, 30, 213.5, 110], 0));
    expect(titles(layout)).toEqual(['Square', 'Far: 100', 'Near: 50']);
  });

  it('are pale inside a line of their colour', () => {
    expect(colorsOf(draw([spike([place(10, 10, { name: 'Here', size: 1 })])]), 'Here: 1')).toEqual([[PALE_RED, RED]]);
  });
});

describe('marks coloured by value', () => {
  const SEEN = place(5, 5, { name: 'Seen', size: 4, value: 1 });
  const ALSO = place(9, 5, { name: 'Also', size: 4, value: 2 });
  const STROKED = { stroke: '#ff0000' };
  const BY_VALUE = { sizeAxis: { title: 'S' }, colorAxis: BLACK_TO_WHITE };

  it.each([
    ['points', 'High: 10', 'Low: 0', 'None: no value'],
    ['bubble', 'High: S 4, 10', 'Low: S 4, 0', 'None: S 4, no value'],
    ['spike', 'High: S 4, 10', 'Low: S 4, 0', 'None: S 4, no value'],
  ] as const)('take the colour of their value, and grey without one, as %s', (type, high, low, none) => {
    const layout = draw([valued(type, 6)], AXES[type]);

    expect([colorOf(layout, high), colorOf(layout, low), colorOf(layout, none)]).toEqual(['#ffffff', '#000000', '#b8b8b8']);
  });

  it.each(['points', 'bubble', 'spike'] as const)('show "no value" in the legend where one without is in view, as %s', (type) => {
    expect(legendOf([valued(type, 6)], AXES[type])).toContain('no value');
    expect(legendOf([valued(type, 60)], AXES[type])).not.toContain('no value');
  });

  it('show no such entry for one without a size, which is not drawn', () => {
    const data = [SEEN, ALSO, place(6, 9, { name: 'Unknown', size: null, value: null })];

    expect(legendOf([bubble(data, { color: undefined })], BY_VALUE)).not.toContain('no value');
  });

  // The line of a spike is all of it that is wide enough to show a colour.
  it('refuse a line of another colour round a spike', () => {
    expect(() => draw([spike([SEEN], { color: undefined, style: STROKED })], BY_VALUE)).toThrow('Invalid chart: series[0].style.stroke is not allowed: the colour axis colours it by value');
    expect(() => draw([spike([SEEN], { color: undefined })], { ...BY_VALUE, style: STROKED })).toThrow('Invalid chart: style.stroke is not allowed: the lines of series[0] are coloured by value');
    expect(titles(draw([bubble([SEEN], { color: undefined, style: STROKED })], BY_VALUE))).toContain('Seen: S 4, 1');
  });

  it.each<[what: string, own: object, map: object, problem: string]>([
    ['a colour of their own', { color: RED }, {}, 'series[0].color is not allowed: the colour axis colours it by value'],
    ['a fill of their own', { style: { fill: RED } }, {}, 'series[0].style.fill is not allowed: the colour axis colours it by value'],
    ['a fill of the map', {}, { style: { fill: RED } }, 'style.fill is not allowed: series[0] is coloured by value, through the colour axis'],
  ])('refuse %s', (_, own, map, problem) => {
    expect(() => draw([{ ...dots(place(5, 5, { value: 1 })), ...own }], map)).toThrow(`Invalid chart: ${problem}`);
  });

  it('leave the land its colour', () => {
    expect(fills(draw([dots(place(5, 5, { value: 1 }))], { color: '#123456' }))).toContain('#123456');
  });
});

describe('marks in a colour of their style', () => {
  it.each<[what: string, series: object, map: object]>([
    ['of the series', { style: { fill: '#1864ab' } }, {}],
    ['of the map', {}, { style: { fill: '#1864ab' } }],
  ])('take the fill %s instead of their own', (_, series, map) => {
    expect(colorsOf(draw([points([place(5, 5, { name: 'Here' })], series)], map), 'Here')).toEqual([['#1864ab']]);
    // Its ground is a fifth of that colour on white.
    expect(colorsOf(draw([bubble([place(5, 5, { name: 'Here', size: 1 })], series)], map), 'Here: 1')[0]).toEqual(['#d1e0ee']);
    // Of a spike it is the colour of the line too.
    expect(colorsOf(draw([spike([place(5, 5, { name: 'Here', size: 1 })], series)], map), 'Here: 1')).toEqual([['#1864ab', '#1864ab']]);
  });

  // The ground is a fifth of the fill on white.
  it('take the style of the series over that of the map', () => {
    const both = draw([bubble([place(5, 5, { name: 'Here', size: 1 })], { style: { fill: '#ff0000' } })], { style: { fill: '#00ff00', fillStyle: 'solid' } });
    const hatched = draw([bubble([place(5, 5, { name: 'Here', size: 1 })], { style: { fill: '#ff0000', fillStyle: 'hachure' } })], { style: { fill: '#00ff00', fillStyle: 'solid' } });

    expect(colorsOf(both, 'Here: 1')[0]![0]).toBe('#ff0000');
    expect(colorsOf(hatched, 'Here: 1')[0]).toEqual(['#ffcccc']);
  });

  // Only a colour written in hex can be mixed with white.
  it('stand on white ground where their colour is a name', () => {
    expect(colorsOf(draw([bubble([place(5, 5, { name: 'Here', size: 1 })], { color: 'teal' })]), 'Here: 1')[0]).toEqual([WHITE]);
  });
});

describe('marks at the edge of a map', () => {
  const CORNERS = [place(0.1, 0.1, { name: 'C0', size: 1 }), place(29.9, 0.1, { name: 'C1', size: 1 }), place(0.1, 29.9, { name: 'C2', size: 1 }), place(29.9, 29.9, { name: 'C3', size: 1 })];
  const TALL = spike([place(15, 29.9, { name: 'Here', size: 1 })], { style: PLAIN });

  it.each<[what: string, extra: object]>([
    ['that fills the drawing', {}],
    ['that is wider than it is high', { fit: { west: 0, south: 10, east: 60, north: 30 } }],
    ['that is higher than it is wide', { fit: { west: 10, south: 0, east: 20, north: 30 } }],
  ])('keep a spike clear of the title on a map %s', (_, extra) => {
    const layout = titled([TALL], { sizeAxis: { largest: 90 }, ...extra });
    const [, top, , bottom] = reachOf(layout, 'Here: 1');

    expect(top).toBeGreaterThan(underTitle(layout) - 2);
    expect(bottom - top).toBeCloseTo(90, 0);
  });

  it('keep bubbles on the drawing on all sides', () => {
    const [left, top, right, bottom] = cornersReach(draw([bubble(CORNERS, { style: PLAIN })], { sizeAxis: { largest: 60 } }));

    expect(left).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(5);
    expect(right).toBeLessThan(315);
    expect(bottom).toBeLessThan(315);
  });

  it('stand on the drawing where they reach over two opposite edges, each at its place', () => {
    const layout = draw([bubble([place(15, 30, { name: 'North', size: 1 }), place(15, 0, { name: 'South', size: 1 })], { style: PLAIN })], { height: 480, sizeAxis: { largest: 200 } });
    const [, top, , bottom] = reachOf(layout, 'Square');

    expect([reachOf(layout, 'North: 1')[1], reachOf(layout, 'South: 1')[3]]).toEqual(near([7, 473], 0));
    expect([middleOf(layout, 'North: 1')[1], middleOf(layout, 'South: 1')[1]]).toEqual(near([top, bottom], -0.5));
  });

  // The first place stands beside the square, at the left edge of the drawing. The second would come into view if the map had
  // less room at the right alone.
  it.each<[what: string, longitude: number, latitude: number, more: object[], extra: object, drawn: string[]]>([
    ['one at the edge', -7.4, 15, [], { width: 480 }, ['Square', 'Edge: 1']],
    ['one at the edge, and no other', 29, 32, [place(15, -10, { name: 'South', size: 1 })], { height: 480 }, ['Square', 'Edge: 1']],
  ])('are those of the places that the map shows without them, such as %s', (_, longitude, latitude, more, extra, drawn) => {
    const series = [bubble([place(longitude, latitude, { name: 'Edge', size: 1 }), ...more])];

    expect(titles(draw(series, { sizeAxis: { largest: 4 }, ...extra }))).toEqual(drawn);
    expect(titles(draw(series, { sizeAxis: { largest: 150 }, ...extra }))).toEqual(drawn);
  });

  // The box is a third of the square, whose land fills the drawing around it.
  it('leave a map that is drawn smaller for them what it showed, and no more', () => {
    const layout = draw([bubble([place(10, 15, { name: 'Edge', size: 1 })], { style: PLAIN })], { fit: { west: 10, south: 10, east: 20, north: 20 }, sizeAxis: { largest: 100 } });
    const [left, top, right, bottom] = reachOf(layout, 'Square');

    expect([left, top, right, bottom]).toEqual(near([57, 33.4, 310, 286.6], 0));
    expect(middleOf(layout, 'Edge: 1')).toEqual(near([57, 160], -0.5));
  });

  it('have their names beside them on a map that is drawn smaller for them', () => {
    const layout = draw([bubble([place(0, 15, { name: 'Edge', size: 1 })], { labels: 'name', style: PLAIN })], { sizeAxis: { largest: 100 } });
    const [name] = besides(layout);

    expect(name!.x - reachOf(layout, 'Edge: 1')[2]).toBeCloseTo(3, 0);
  });

  // The legend takes a row more for the region without a value. With the first row alone both places would be in view.
  it.each<[latitude: number, drawn: string[]]>([
    [36, ['Near: 1', 'Far: no value', 'Edge: 1']],
    [38, ['Near: 1', 'Far: no value']],
  ])('are left out where the legend pushes their place out of the map, at %d', (latitude, drawn) => {
    const layout = draw([{ type: 'choropleth', name: 'V', data: [['near', 1]] }, bubble([place(29, latitude, { name: 'Edge', size: 1 })])], {
      map: mapOf(square('near', 'Near', [0, 0, 30, 30]), square('far', 'Far', [0, 34, 30, 44])), width: 211, height: 400, legend: 'top', sizeAxis: { largest: 40 },
      colorAxis: { type: 'linear', title: 'Years' },
    });

    expect(titles(layout)).toEqual(drawn);
  });

  it('leave a map as it is where they stand clear of its edge', () => {
    expect(draw([bubble([place(15, 15, { name: 'Here', size: 1 })])]).nodes.slice(0, 1)).toEqual(draw([points([])]).nodes.slice(0, 1));
  });

  it('leave the map as it is where one is larger than the drawing', () => {
    expect(reachOf(draw([TALL], { sizeAxis: { largest: 400 } }), 'Square')).toEqual(near([10, 10, 310, 310], 0));
  });

  // The globe is half as high as the drawing is wide, and has room above it and below.
  it('move a globe that has room on the other side, and leave it as large as it was', () => {
    const globe = (largest: number) => draw([spike([place(5, 80, { name: 'North', size: 1 })], { style: PLAIN })], { height: 480, projection: { type: 'equalEarth' }, fit: 'sphere', sizeAxis: { largest } });
    const [low, high] = [reachOf(globe(4), 'Square'), reachOf(globe(250), 'Square')];

    expect(high[2] - high[0]).toBeCloseTo(low[2] - low[0], 0);
    expect(high[1]).toBeGreaterThan(low[1] + 50);
  });

  // The map gets smaller at the right too, where the name has room beside the mark and the map.
  it('have their names in all of the room around a map that is drawn smaller', () => {
    const layout = draw([spike([place(29.9, 29.9, { name: 'Corner', size: 1 })], { labels: 'name', style: PLAIN })], { sizeAxis: { largest: 150 } });
    const [name] = besides(layout);

    expect(name!.x).toBeGreaterThan(reachOf(layout, 'Square')[2]);
  });

  // The hall is as wide as the drawing, and has room above it and below.
  it('move a plan that has room on the other side, and stand at its corners where it gets smaller', () => {
    const plan = (largest: number) => draw([spike([{ x: 100, y: 0, name: 'Corner', size: 1 }], { style: PLAIN })], { map: HALL, projection: undefined, fit: undefined, sphere: undefined, graticule: undefined, sizeAxis: { largest } });
    const [low, small] = [plan(120), plan(220)];

    expect(reachOf(low, 'Hall')[2] - reachOf(low, 'Hall')[0]).toBeCloseTo(282, -0.5);
    expect(reachOf(small, 'Hall')[2] - reachOf(small, 'Hall')[0]).toBeLessThan(200);
    expect(reachOf(small, 'Corner: 1')[3]).toBeCloseTo(reachOf(small, 'Hall')[1], -0.5);
    expect(middleOf(small, 'Corner: 1')[0]).toBeCloseTo(reachOf(small, 'Hall')[2], -0.5);
  });
});

describe('names beside places', () => {
  const HERE = place(15, 15, { name: 'Here' });
  // On every side of it, two degrees or so away.
  const AROUND = [place(13, 15), place(17, 15), place(15, 13), place(15, 17), place(16, 16), place(14, 14), place(14, 16), place(16, 14)];

  it('are left out by default', () => {
    expect(besides(draw([points([HERE])]))).toEqual([]);
  });

  it('stand to the right of their mark', () => {
    const [name] = besides(draw([points([HERE], { labels: 'name' })]));

    expect([name!.text, name!.x, name!.y + name!.height / 2]).toEqual(['Here', ...near([165.5, 160], 0)]);
  });

  it('stand at the foot of a spike', () => {
    const [name] = besides(draw([spike([{ ...HERE, size: 1 }], { labels: 'name', style: PLAIN })], { sizeAxis: { largest: 100 } }));

    expect(name!.y + name!.height).toBeCloseTo(160, -0.5);
  });

  it.each<[where: string, longitude: number, neighbour: number]>([
    ['at the right edge', 29, 3],
    ['where a dot stands to the right', 15, 16],
  ])('stand on the left %s', (_, longitude, neighbour) => {
    const [name] = besides(draw([points([place(longitude, 15, { name: 'Here' }), place(neighbour, 15)], { labels: 'name' })]));

    expect(name!.x + name!.width).toBeCloseTo(10 + longitude * 10 - 5.5, 0);
  });

  it('stand above where neither side has room', () => {
    const [name] = besides(draw([points([HERE, place(13, 15), place(17, 15)], { labels: 'name', symbolSize: 20 })]));

    expect(name!.y + name!.height).toBeCloseTo(160 - 13, 0);
  });

  it('stand below where there is no room above either', () => {
    const [name] = besides(draw([points([HERE, place(13, 15), place(17, 15), place(15, 17)], { labels: 'name', symbolSize: 20 })]));

    expect(name!.y).toBeCloseTo(160 + 13, 0);
  });

  // It has 145 units on either side, and 300 above.
  it('stand above where they are too long for either side', () => {
    const [name] = besides(draw([points([place(15, 15, { name: 'A name of some thirty letters' })], { labels: 'name' })]));

    expect(name!.width).toBeGreaterThan(145);
    expect(name!.y + name!.height).toBeCloseTo(160 - 5.5, 0);
  });

  // A name that finds no room is measured for that alone: once, and not again on each side.
  it('are measured once', () => {
    expect(measuresOfQ([points([{ ...HERE, name: 'Q' }, ...AROUND], { labels: 'name', symbolSize: 20 })])).toBe(1);
  });

  it('are left out without room on any side', () => {
    expect(besides(draw([points([HERE, ...AROUND], { labels: 'name', symbolSize: 20 })]))).toEqual([]);
  });

  // The smaller spike stands further north, and so is drawn first.
  it('go to the largest first', () => {
    const two = [place(15, 15.2, { name: 'Small', size: 1 }), place(15.5, 15, { name: 'Large', size: 4 })];

    expect(besides(draw([bubble(two, { labels: 'name' })]))[0]!.text).toBe('Large');
    expect(besides(draw([spike(two, { labels: 'name' })]))[0]!.text).toBe('Large');
  });

  it('are the sizes or the values where asked for', () => {
    expect(wordsBeside(draw([bubble([place(15, 15, { name: 'Here', size: 1200 })], { labels: 'value' })]))).toEqual(['1,200']);
    expect(wordsBeside(draw([points([place(15, 15, { name: 'Here', value: 4.5 }), place(5, 5, { value: null })], { labels: 'value', color: undefined })]))).toEqual(['4.5']);
    expect(wordsBeside(draw([bubble([place(15, 15, { name: 'Here', size: 1200, value: 3 })], { labels: 'value', color: undefined })], { sizeAxis: { title: 'S' } }))).toEqual(['1,200, 3']);
    expect(wordsBeside(draw([bubble([place(15, 15, { name: 'Here', size: 1200, value: null }), place(3, 3, { name: 'No', size: 0, value: 1 })], { labels: 'value', color: undefined })], { sizeAxis: { title: 'S' } }))).toEqual(['1,200']);
  });

  // It stands above its mark, for lack of room on either side.
  it('stand in the middle of their plate', () => {
    const layout = draw([points([HERE, place(13, 15), place(17, 15)], { labels: 'name', symbolSize: 20 }), { type: 'regions', name: 'Group', data: ['s'] }]);
    const [name] = besides(layout);

    expect(plateIn(layout)).toEqual(near([name!.x, name!.y, name!.x + name!.width, name!.y + name!.height], 1));
  });

  it('stand on a plate where a series paints the regions', () => {
    expect(platesOf(draw([points([HERE], { labels: 'name' })]))).toBe(0);
    expect(platesOf(draw([points([HERE], { labels: 'name' }), { type: 'regions', name: 'Group', data: ['s'] }]))).toBe(1);
  });
});

describe('names of regions among places', () => {
  it('make way for bubbles', () => {
    expect(nameHeight([points([])])).toBeCloseTo(160, 0);
    expect(Math.abs(nameHeight([bubble([{ id: 's', size: 1 }])]) - 160)).toBeGreaterThan(19);
  });

  it('stay under dots', () => {
    expect(nameHeight([points([{ id: 's' }])])).toBeCloseTo(160, 0);
  });

  it('keep names of places off them', () => {
    const [name] = besides(draw([points([place(12, 15, { name: 'Here' })], { labels: 'name' })], { labels: 'name' }));

    expect(name!.x + name!.width).toBeLessThan(10 + 120);
  });
});

// A name for each of 3,000 rooms over one another, 10,000 marks at a corner of theirs, and 300 across the rest of them.
const PILE = {
  width: 1100, height: 1100, legend: 'none', borders: 'none', sizeAxis: { largest: 10 },
  map: { type: 'Plan', regions: [...Array.from({ length: 3000 }, (_, i) => ({ id: `r${i}`, name: 'i', path: 'M0 0h30v30h-30Z' })), { id: 'all', name: '', path: 'M-500 -500h1000v1000h-1000Z' }] },
  series: [spike([
    ...Array.from({ length: 10_000 }, () => ({ x: -3.6, y: 0, name: 's', size: 0.2 })),
    ...Array.from({ length: 300 }, (_, i) => ({ x: (i % 10) * 3.3, y: 4 + Math.floor(i / 10), name: 't', size: 1 })),
  ])],
} as unknown as MapSpec;

it('ends a search for room among marks that would take many seconds', { timeout: 30_000 }, () => {
  expect(() => layoutMap(PILE)).toThrow('Drawing too complex (more than 200000000 boxes tried to find room for labels among marks)');
});

describe('places on the globe', () => {
  // A part of Alaska is in view there, and its country's middle is not.
  it('leave out a country whose middle is behind it, though a part is in view', () => {
    expect(onGlobe('United States', -80, -20)).toEqual(['United States']);
    expect(onGlobe('India', -80, -20)).toEqual(['India', 'India: 1']);
    expect(onGlobe('United States', 100, -40)).toEqual(['United States', 'United States: 1']);
  });
});

it('draws a place alike whatever other places there are', () => {
  const here = place(10, 20, { name: 'Here', size: 4 });

  expect(shapesOf(draw([bubble([here])]), 'Here: 4')).toEqual(shapesOf(draw([bubble([place(3, 3, { name: 'There', size: 1 }), here])]), 'Here: 4'));
  expect(middleOf(draw([bubble([here], { style: PLAIN })], { map: ROW }), 'Here: 4')).toEqual(near([110, 110], 0));
});
