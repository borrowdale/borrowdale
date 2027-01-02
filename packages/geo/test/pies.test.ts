import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { legendShapes, legendWords, marksOf, near, reach, titles, wordsBeside } from './support/layout.js';
import { mapOf, square } from './support/squares.js';

const RED = '#c92a2a';
const BLUE = '#1864ab';
const PARTS = [{ name: 'Young', color: RED }, { name: 'Old', color: BLUE }];
const draw = (series: object[], extra: object = {}) => layoutMap({
  width: 320, height: 320, map: mapOf(square('s', 'Square', [0, 0, 30, 30])), projection: { type: 'equirectangular' }, fit: { west: 0, south: 0, east: 30, north: 30 },
  sphere: false, graticule: false, legend: 'none', series, ...extra,
} as unknown as MapSpec);
const pie = (data: object[], extra: object = {}) => ({ type: 'pie', name: 'Ages', parts: PARTS, data, ...extra });
const here = (values: readonly number[], extra: object = {}) => ({ longitude: 15, latitude: 15, name: 'Here', values, ...extra });
/** The tooltips of slices, after that of the region. */
const said = (layout: ChartLayout) => titles(layout).slice(1);
/** The shapes of each slice, the ground under the pie in the first. */
const slicesOf = (layout: ChartLayout) => marksOf(layout).slice(1);
const fillsOf = (layout: ChartLayout) => slicesOf(layout).map((shapes) => shapes.map(({ paths }) => paths[0]!.fill));
const strokesOf = (layout: ChartLayout) => slicesOf(layout).map((shapes) => shapes.at(-1)!.paths.at(-1)!.stroke);
/** The colours of the one slice of a map: of its hatching and of its outline. */
const colorsOf = (layout: ChartLayout) => slicesOf(layout)[0]!.at(-1)!.paths.map(({ stroke }) => stroke);
/** How far a slice reaches, its ground left out. */
const reachOf = (layout: ChartLayout, slice: number) => reach([slicesOf(layout)[slice]!.at(-1)!]);
/** How far each pie reaches, by the ground under it: the first shape of its first slice. */
const pieReaches = (layout: ChartLayout) => slicesOf(layout).filter((shapes) => shapes.length > 1).map(([ground]) => reach([ground!]));
const widthsOf = (layout: ChartLayout) => pieReaches(layout).map(([left, , right]) => right - left);
/** The name in a tooltip, before the part. */
const partOf = (title: string) => title.split(',')[0]!;
const FLAT = { roughness: 0 };
// All but one of the 28 pairs of colour and hatching of the palette are taken by them.
const GROUPS = Array.from({ length: 27 }, (_, i) => ({ type: 'regions', name: `Group ${i}`, data: [] }));

describe('pies on a map', () => {
  it('are divided by the shares of their parts, each in its colour', () => {
    const layout = draw([pie([here([1, 3])])]);

    expect(said(layout)).toEqual(['Here, Young: 25%', 'Here, Old: 75%']);
    expect(strokesOf(layout)).toEqual([RED, BLUE]);
  });

  // Two quarters, the first from the top to the right and the second on to the bottom, then the half on the left.
  it('begin at the top and run clockwise about their place', () => {
    const layout = draw([pie([here([1, 1, 2])], { parts: [...PARTS, { name: 'Oldest' }], style: FLAT })]);
    const [[left, , , bottom], [, top], [, , right]] = [reachOf(layout, 0), reachOf(layout, 1), reachOf(layout, 2)] as [number[], number[], number[]];

    expect([left, bottom, top, right]).toEqual(near([160, 160, 160, 160], -0.5));
  });

  it('are 30 units wide, or as wide as told', () => {
    expect(widthsOf(draw([pie([here([1, 3])])]))).toEqual(near([30], 1));
    expect(widthsOf(draw([pie([here([1, 3])], { symbolSize: 80 })]))).toEqual(near([80], 1));
  });

  it('have areas that follow their totals where asked to', () => {
    const layout = draw([pie([here([10, 30]), here([40, 120], { longitude: 5, name: 'There' })], { area: 'total', style: FLAT })], { sizeAxis: { largest: 60, format: { suffix: ' people' } } });

    expect(said(layout)).toEqual(['There, Young: 25% of 160 people', 'There, Old: 75% of 160 people', 'Here, Young: 25% of 40 people', 'Here, Old: 75% of 40 people']);
    expect(widthsOf(layout)).toEqual(near([60, 30], 1));
  });

  it('leave out parts of 0, and pies of nothing', () => {
    expect(said(draw([pie([here([0, 5]), here([0, 0], { name: 'Nobody' })])]))).toEqual(['Here, Old: 100%']);
  });

  // A share of what is not known in full would be made up.
  it.each<[what: string, values: unknown, extra: object]>([
    ['whose values are not known', null, {}],
    ['one of whose values is not known', [null, 5], {}],
    ['one of whose values is not known, among pies by their total', [5, null], { area: 'total' }],
  ])('leave out a pie %s', (_, values, extra) => {
    expect(said(draw([pie([here([1, 3], { name: 'Known' }), { longitude: 5, latitude: 5, name: 'Unknown', values }], { labels: 'name', ...extra })])).map(partOf)).toEqual(['Known', 'Known']);
  });

  it.each<[values: number[], tooltips: string[]]>([
    [[1, 2], ['Here, Young: 33.3%', 'Here, Old: 66.7%']],
    [[1, 99_999], ['Here, Young: less than 0.1%', 'Here, Old: more than 99.9%']],
    [[0, 3], ['Here, Old: 100%']],
  ])('write shares of %j to a tenth of a percent', (values, tooltips) => {
    expect(said(draw([pie([here(values)])]))).toEqual(tooltips);
  });

  // Added up in binary these are 91.20000000000002.
  it('write a total without the digits of binary arithmetic', () => {
    const layout = draw([pie([here([15.4, 68.4, 7.4])], { area: 'total', labels: 'value', parts: [...PARTS, { name: 'Oldest' }] })]);

    expect(wordsBeside(layout)).toEqual(['91.2']);
    expect(said(layout)[0]).toBe('Here, Young: 16.9% of 91.2');
  });

  it('have their names written beside them where asked to', () => {
    expect(wordsBeside(draw([pie([here([1, 3])], { labels: 'name' })]))).toEqual(['Here']);
  });

  it('hide what lies under them', () => {
    expect(fillsOf(draw([pie([here([1, 3])])]))).toEqual([['#ffffff', 'none'], ['none']]);
  });

  it('stand in the middle of a region, named after it', () => {
    expect(said(draw([pie([{ id: 's', values: [1, 1] }])]))).toEqual(['Square, Young: 50%', 'Square, Old: 50%']);
  });

  it('show their parts in the legend, and their sizes where they have any', () => {
    expect(legendWords(draw([pie([here([1, 3])])], { legend: undefined }))).toEqual(['Young', 'Old']);
    expect(legendWords(draw([pie([here([10, 90])], { area: 'total' })], { legend: undefined, sizeAxis: { title: 'People' } }))).toEqual(['Young', 'Old', 'People', '100', '20', '5']);
  });

  // Without it they are hatched, and have no fill.
  it('show their parts in the legend in the style of the series', () => {
    const [part] = legendShapes(draw([pie([here([1, 3])], { style: { fillStyle: 'solid' } })], { legend: 'top' }));

    expect(part!.paths[0]!.fill).toBe(RED);
  });

  it('take a fill of the style for their hatching, and its stroke for their outlines', () => {
    expect(colorsOf(draw([pie([here([0, 3])], { style: { fill: '#2b8a3e' } })]))).toEqual(['#2b8a3e', BLUE]);
    expect(colorsOf(draw([pie([here([0, 3])], { style: { stroke: '#2b8a3e' } })]))).toEqual([BLUE, '#2b8a3e']);
  });

  it('take colours of their own after those of groups', () => {
    const plain = pie([here([1, 3])], { parts: [{ name: 'Young' }, { name: 'Old' }] });
    const [, second] = strokesOf(draw([plain]));

    expect(strokesOf(draw([{ type: 'regions', name: 'Group', data: ['s'] }, plain]))[0]).toBe(second);
  });

  it('take no more colours than the palette has left after the groups', () => {
    expect(() => draw([...GROUPS, pie([], { parts: [{ name: 'Young' }, { name: 'Old' }] })])).toThrow('Invalid chart: series[27].parts[1] needs a color: the 28 colour and hatching pairs of the palette are used up');
  });

  it('are drawn whole at the edge of a map', () => {
    const layout = draw([pie([here([1, 3], { longitude: 0.1, latitude: 29.9 })], { symbolSize: 100 })]);
    const [left, top] = pieReaches(layout)[0]!;

    expect(widthsOf(layout)).toEqual(near([100], 1));
    expect(left).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(5);
  });

  // The largest is as wide as the largest bubble is by default: less on a small drawing.
  it('are 40 units wide at most by their total, where the spec does not say', () => {
    expect(widthsOf(draw([pie([here([10, 90])], { area: 'total' })]))).toEqual(near([40], 1));
    expect(widthsOf(draw([pie([{ id: 's', values: [10, 90] }], { area: 'total' })], { width: 240, height: 240 }))).toEqual(near([30], 1));
  });

  it('have their totals written beside them where asked to', () => {
    expect(wordsBeside(draw([pie([here([10, 90])], { area: 'total', labels: 'value' })], { sizeAxis: { format: { suffix: ' people' } } }))).toEqual(['100 people']);
  });

  it('stand on a plan, at places in its units', () => {
    const hall = { type: 'Plan', regions: [{ id: 'hall', name: 'Hall', path: 'M0 0H100V100H0Z' }] };

    expect(said(draw([pie([{ x: 50, y: 50, name: 'Here', values: [1, 1] }])], { map: hall, projection: undefined, fit: undefined, sphere: undefined, graticule: undefined }))).toEqual(['Here, Young: 50%', 'Here, Old: 50%']);
  });

  it.each<[what: string, series: object]>([
    ['regions by value', { type: 'choropleth', name: 'V', data: [['s', 1]] }],
    ['regions by two values', { type: 'bivariate', name: 'V', data: [['s', 1, 1]], x: { title: 'X', breaks: [1, 2] }, y: { title: 'Y', breaks: [1, 2] } }],
    ['groups of regions', { type: 'regions', name: 'G', data: ['s'] }],
    ['dots', { type: 'points', name: 'D', data: [{ longitude: 5, latitude: 5 }] }],
    ['spikes', { type: 'spike', name: 'S', data: [{ longitude: 5, latitude: 5, name: 'There', size: 4 }] }],
    ['hexagons', { type: 'hexbin', name: 'H', data: [{ longitude: 5, latitude: 5 }] }],
    ['density', { type: 'density', name: 'H', data: [{ longitude: 5, latitude: 5 }] }],
  ])('share a map with %s, in either order', (_, series) => {
    const extra = { projection: { type: 'equalEarth' } };

    expect(titles(draw([series, pie([here([1, 3])])], extra))).toContain('Here, Old: 75%');
    expect(titles(draw([pie([here([1, 3])]), series], extra))).toContain('Here, Old: 75%');
  });

  // Bubbles are 40 units wide here, and less by their sizes.
  it('lie among bubbles with the larger under the smaller', () => {
    const bubble = { type: 'bubble', name: 'Bubbles', data: [{ longitude: 5, latitude: 5, name: 'Large', size: 100 }, { longitude: 5, latitude: 5, name: 'Small', size: 10 }] };

    expect(said(draw([bubble, pie([here([1, 3])])]))).toEqual(['Large: 100', 'Here, Young: 25%', 'Here, Old: 75%', 'Small: 10']);
  });

  it('lie under spikes', () => {
    const spike = { type: 'spike', name: 'Spikes', data: [{ longitude: 15, latitude: 15, name: 'There', size: 4 }] };

    expect(said(draw([spike, pie([here([1, 3])])]))).toEqual(['Here, Young: 25%', 'Here, Old: 75%', 'There: 4']);
  });

  it('share a map with bubbles where they are of one size', () => {
    const bubble = { type: 'bubble', name: 'Bubbles', data: [{ longitude: 5, latitude: 5, name: 'There', size: 4 }] };

    expect(said(draw([bubble, pie([here([1, 3])])]))).toContain('There: 4');
    expect(() => draw([bubble, pie([here([1, 3])], { area: 'total' })])).toThrow('Invalid chart: series[1] is a pie series, which cannot be on the size axis beside series[0], a bubble series: the axis serves one type of series at a time');
    expect(() => draw([pie([here([1, 3])], { area: 'total' }), bubble])).toThrow('Invalid chart: series[1] is a bubble series, which cannot be on the size axis beside series[0], a pie series');
  });

  it.each<[what: string, series: object, problem: string]>([
    ['without parts', { ...pie([]), parts: undefined }, 'series[0].parts is missing'],
    ['of one part', pie([], { parts: [{ name: 'All' }] }), 'series[0].parts must have 2 to 12 entries, got 1'],
    ['with two parts of one name', pie([], { parts: [{ name: 'A' }, { name: 'A' }] }), 'series[0].parts[1].name repeats "A"'],
    ['with a character in the name of a part that SVG cannot hold', pie([], { parts: [{ name: 'A\u0000' }, { name: 'B' }] }), 'series[0].parts[0].name is not valid: Text contains U+0000, which SVG cannot hold'],
    ['with a part in what is no colour', pie([], { parts: [{ name: 'A', color: 'url(#a)' }, { name: 'B' }] }), 'series[0].parts[0].color must be'],
    ['without the values of a row', pie([{ longitude: 5, latitude: 5, name: 'Here' }]), 'series[0].data[0].values is missing'],
    ['with an unknown key in a part', pie([], { parts: [{ name: 'A', colour: 'red' }, { name: 'B' }] }), 'series[0].parts[0] has an unknown key, "colour"'],
    ['with a value too few', pie([here([1])]), 'series[0].data[0].values must have 2 entries, got 1'],
    ['with a value below 0', pie([here([1, -1])]), 'series[0].data[0].values[1] must be'],
    ['with a value to be coloured by', pie([here([1, 1], { value: 3 })]), 'series[0].data[0] has an unknown key, "value"'],
    ['without a name', pie([{ longitude: 5, latitude: 5, values: [1, 1] }]), 'series[0].data[0] needs a name, or the id of a region'],
    ['in one colour', pie([], { color: RED }), 'series[0].color is not allowed: each of the parts has a colour'],
    ['with a width and an area by total', pie([], { area: 'total', symbolSize: 20 }), 'series[0].symbolSize is not allowed: with an area of total, sizeAxis.largest says how large pies are'],
    ['with totals written on pies of one size', pie([], { labels: 'value' }), 'series[0].labels is value, which needs pies whose area is total'],
    ['too small', pie([], { symbolSize: 5 }), 'series[0].symbolSize must be a number from 10 to 200, got 5'],
  ])('are refused %s', (_, series, problem) => {
    expect(() => draw([series])).toThrow(`Invalid chart: ${problem}`);
  });

  it('are refused in a legend without room for the name of a part', () => {
    expect(() => draw([pie([here([1, 3])])], { legend: 'top', width: 20 })).toThrow('Invalid chart: series[0].parts[0].name does not fit even cut short');
  });

  it('are refused in two series, whose parts one legend could not tell apart', () => {
    expect(() => draw([pie([]), pie([], { name: 'More' })])).toThrow('which cannot share a map with series[0], a pie series');
  });

  it('need sizes for a size axis', () => {
    expect(() => draw([pie([here([1, 3])])], { sizeAxis: {} })).toThrow('Invalid chart: sizeAxis needs a series with sizes: bubble, spike, flow, or pie with an area of total');
  });
});
