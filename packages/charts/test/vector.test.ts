import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartLayout, type ChartSpec, type SpeedUnit, type VectorDisplay, type VectorSeries } from '@borrowdale/charts';
import { PAD } from '../src/frame.js';
import { legendEntries } from '../src/layout.js';
import { checkChart } from '../src/validate.js';
import { boundsOf, laying, paintsOf, pointsOnCurves, pointsOutside, shapesOf, titles } from './support/layout.js';

// Every chart here is 400 by 300, drawn even and solid, on axes of 0 to 10 across and up.
const TEN = { type: 'linear', min: 0, max: 10 };
const AXES = { x: TEN, y: TEN };
const chart = (series: object | object[], options: object = {}): ChartSpec => ({
  width: 400, height: 300, legend: 'none', style: { roughness: 0, fillStyle: 'solid' }, axes: AXES,
  series: [series].flat().map((entry, i) => ({ type: 'vector', name: 'SRT'[i], ...entry })), ...options,
}) as unknown as ChartSpec;
// Typed by the public names, so the typecheck of the tests fails without their exports.
const DISPLAY: VectorDisplay = 'barb';
const UNIT: SpeedUnit = 'knots';
const WIND: VectorSeries = { type: 'vector', name: 'S', display: DISPLAY, unit: UNIT, given: 'from', data: [[5, 5, 10, 270]] };
// Options that validation refuses beside the others: the typecheck fails if the type admits one.
// @ts-expect-error: a barb has a length of its own.
const longBarb: VectorSeries = { ...WIND, maxLength: 40 };
// @ts-expect-error: an arrow has no hemisphere.
const southernArrow: VectorSeries = { type: 'vector', name: 'S', hemisphere: 'southern', data: [] };

/** The title of the first mark. */
const first = (layout: ChartLayout) => titles(layout)[0]!;
/** A chart of `series` with the point (5, 5) marked, and how far across or down it a coordinate lies, to a tenth of a unit. */
const measured = (series: object, options: object = {}) => {
  const layout = layoutChart(chart([series, { type: 'scatter', name: 'P', data: [[5, 5]] }], options));
  const [left, top, right, bottom] = boundsOf(layout, 'P: 5, 5');
  const origin = [(left! + right!) / 2, (top! + bottom!) / 2];
  return { layout, from: (coordinate: number, i: number) => Math.round((coordinate - origin[i % 2]!) * 10) / 10 + 0 };
};
/** The left, top, right and bottom of the first mark, from the point (5, 5). */
const about = (series: object, options: object = {}) => {
  const { layout, from } = measured(series, options);
  return boundsOf(layout, first(layout)).map(from);
};
/** The points part `k` of the first mark passes through, from the point (5, 5). */
const partOf = (series: object, k: number) => {
  const { layout, from } = measured(series);
  return pointsOnCurves({ ...layout, nodes: [shapesOf(layout, first(layout))[k]!] }).map((point) => point.map(from));
};
const width = (layout: ChartLayout, title: string) => {
  const [left, , right] = boundsOf(layout, title);
  return right! - left!;
};
/** Where a vector of 3 to the right and 4 up points, in degrees clockwise from straight up. */
const BEARING_OF_3_4 = 36.86989764584402;
const RIGHT = { maxLength: 40, data: [[5, 5, 1, 0]] };
/** How tall one spike is drawn on a square chart, and a quarter of the height of its plot. */
const spikeOn = (side: number) => {
  const layout = layoutChart(chart([{ display: 'spike', data: [[5, 5, 0, 1]] }, { type: 'scatter', name: 'P', data: [[0, 0], [0, 10]] }], { width: side, height: side }));
  const [, top, , bottom] = boundsOf(layout, first(layout));
  return [bottom! - top!, (boundsOf(layout, 'P: 0, 0')[1]! - boundsOf(layout, 'P: 0, 10')[1]!) / 4];
};
/** A chart of one series of arrows for each `length`. */
const arrowsOf = (...lengths: (number | undefined)[]) => chart(lengths.map((maxLength) => ({ maxLength, data: [[5, 5, 1, 0]] })));
const drawnBy = (series: object) => pointsOnCurves(layoutChart(chart(series)));
/** Where a chart that also draws `series` places a point at (0, 0). */
const originBeside = (series: object) => boundsOf(layoutChart(chart([series, { type: 'scatter', name: 'P', data: [[0, 0]] }])), 'P: 0, 0');
const wind = (knots: number, from: number, options: object = {}) => ({ display: 'barb', unit: 'knots', given: 'from', data: [[5, 5, knots, from]], ...options });
/** Barbs of 300 knots from all four sides. */
const GALES = { ...wind(300, 0), data: [[5, 5, 300, 0], [5, 5, 300, 90], [5, 5, 300, 180], [5, 5, 300, 270]] };
/** One vector in each corner of the axes, toward `[u, v]`. */
const corners = (u: number, v: number) => [[0, 0, u, v], [10, 0, u, v], [0, 10, u, v], [10, 10, u, v]];
const parts = (series: object) => {
  const layout = layoutChart(chart(series));
  return shapesOf(layout, first(layout)).length;
};
const legendLine = (series: object) => legendEntries(checkChart(chart(series)))[0]!.line;

describe('arrows', () => {
  it.each([
    ['its middle by default', {}, [-20, -4, 20, 4]],
    ['its start', { anchor: 'start' }, [0, -4, 40, 4]],
    ['its tip', { anchor: 'end' }, [-40, -4, 0, 4]],
  ])('stand on their point by %s', (_, options, bounds) => {
    expect(about({ ...RIGHT, ...options })).toEqual(bounds);
  });

  it.each([
    ['right', [1, 0], [0, -4, 40, 4]],
    ['up', [0, 1], [-4, -40, 4, 0]],
    ['left', [-1, 0], [-40, -4, 0, 4]],
    ['down', [0, -1], [-4, 0, 4, 40]],
  ])('point %s on the page, on linear axes and on log ones', (_, [u, v], bounds) => {
    const series = { maxLength: 40, anchor: 'start', data: [[5, 5, u, v]] };
    const log = { type: 'log', min: 1, max: 10 };

    expect([about(series), about(series, { axes: { x: log, y: log } })]).toEqual([bounds, bounds]);
  });

  it('are as long as their vectors are to the longest of the chart, in every series', () => {
    const layout = layoutChart(chart([{ maxLength: 40, data: [[5, 5, 5, 0]] }, { data: [[5, 2, 10, 0]] }]));

    expect([width(layout, 'S: 5, 5: 5 towards 90°'), width(layout, 'R: 5, 2: 10 towards 90°')]).toEqual([expect.closeTo(20, 1), expect.closeTo(40, 1)]);
  });

  it.each([
    ['one, at most 40 units', 1, 40],
    ['900, at least 10', 900, 10],
  ])('are by default about as long as the space between them: %s', (_, count, longest) => {
    const layout = layoutChart(chart({ data: Array(count).fill([5, 5, 1, 0]) }));

    expect(width(layout, first(layout))).toBeCloseTo(longest, 1);
  });

  it('share the shorter side of the plot out by the square root of their number, in every series', () => {
    const series = { data: Array(50).fill([5, 5, 1, 0]) };
    const layout = layoutChart(chart([series, series, { type: 'scatter', name: 'P', data: [[0, 0], [0, 10]] }]));
    const side = boundsOf(layout, 'P: 0, 0')[1]! - boundsOf(layout, 'P: 0, 10')[1]!;

    expect(width(layout, first(layout))).toBeCloseTo(side / 10, 1);
  });

  it('draw the same from components as from a length and a direction, given either way', () => {
    const drawn = drawnBy({ data: [[5, 5, 3, 4], [2, 2, 5, 0]] });

    expect([drawnBy({ given: 'to', data: [[5, 5, 5, BEARING_OF_3_4], [2, 2, 5, 90]] }), drawnBy({ given: 'from', data: [[5, 5, 5, BEARING_OF_3_4 + 180], [2, 2, 5, 270]] })])
      .toEqual([drawn, drawn]);
  });

  it.each([
    ['squares would overflow or vanish', [[5, 5, 1e15, 1e15], [2, 2, 1e-200, 1e-200]], 2],
    ['all are as short as numbers get', [[5, 5, 5e-324, 5e-324]], 1],
  ])('are drawn where %s', (_, data, marks) => {
    const layout = layoutChart(chart({ data }));

    expect([titles(layout).length, pointsOnCurves(layout).flat().every(Number.isFinite)]).toEqual([marks, true]);
  });

  it('are as long for the shortest vector there is as for any other longest one', () => {
    expect(drawnBy({ maxLength: 40, data: [[5, 5, 5e-324, 5e-324]] })).toEqual(drawnBy({ maxLength: 40, data: [[5, 5, 1, 1]] }));
  });
});

describe('spikes', () => {
  it('stand on their point, 7 units wide, in their direction', () => {
    expect([about({ display: 'spike', maxLength: 60, data: [[5, 5, 0, 9]] }), about({ display: 'spike', maxLength: 60, data: [[5, 5, 9, 0]] })])
      .toEqual([[-3.5, -60, 3.5, 0], [0, -3.5, 60, 3.5]]);
  });

  it('are a quarter of the shorter side of the plot by default, and at most 80 units', () => {
    const [small, quarter] = spikeOn(300);

    expect([small, spikeOn(1000)[0]]).toEqual([expect.closeTo(quarter!, 1), expect.closeTo(80, 1)]);
  });

  it('share one scale, apart from that of arrows', () => {
    const layout = layoutChart(chart([
      { display: 'spike', maxLength: 60, data: [[2, 5, 0, 10]] }, { display: 'spike', data: [[5, 5, 0, 5]] }, { maxLength: 30, data: [[8, 5, 1000, 0]] }]));
    const [, top, , bottom] = boundsOf(layout, 'R: 5, 5: 5');

    expect([bottom! - top!, width(layout, 'T: 8, 5: 1,000 towards 90°')]).toEqual([expect.closeTo(30, 1), expect.closeTo(30, 1)]);
  });
});

describe('barbs', () => {
  // A shaft, then a mark for each pennant, full barb and half barb.
  it.each([[1, 1], [2.4, 1], [2.5, 2], [5, 2], [10, 2], [15, 3], [45, 6], [50, 2], [65, 4], [115, 5], [300, 7]])('show %s knots in %i strokes and pennants', (knots, count) => {
    expect(parts(wind(knots, 270))).toBe(count);
  });

  it.each([[10, 'm/s', 3], [37, 'km/h', 3], [23, 'mph', 3], [20, 'knots', 3], [5, 'm/s', 2], [5, 'mph', 2]])('read %f %s as such', (speed, unit, count) => {
    expect(parts(wind(speed, 270, { unit }))).toBe(count);
  });

  // 4.63 km/h is 2.5 knots and 87.97 km/h 47.5; 4.4 knots across and 11.7 up are 12.5.
  it.each([
    ['in another unit', wind(4.63, 270, { unit: 'km/h' }), 2],
    ['up to a pennant', wind(87.97, 270, { unit: 'km/h' }), 2],
    ['by components', { display: 'barb', unit: 'knots', data: [[5, 5, 4.4, 11.7]] }, 3],
    ['but not one just short of it', wind(4.62, 270, { unit: 'km/h' }), 1],
  ])('round a speed halfway between two fives up, given %s', (_, series, count) => {
    expect(parts(series)).toBe(count);
  });

  // The components of 300 knots as a program works them out for a wind from 240°.
  it('show the most they can, given by components', () => {
    expect(parts({ display: 'barb', unit: 'knots', data: [[5, 5, 259.8076211353316, 150.00000000000003]] })).toBe(7);
  });

  it.each([
    ['on the left of the wind, facing downwind', 10, {}, [-39, -13, 0, 0]],
    ['on its right in the southern hemisphere', 10, { hemisphere: 'southern' }, [-39, 0, 0, 13]],
    ['there too as a pennant, a full barb and a half barb', 65, { hemisphere: 'southern' }, [-34, 0, 0, 13]],
    ['in from the end of the shaft for 5 knots', 5, {}, [-34, -6.5, 0, 0]],
    ['on a longer shaft where they need it', 300, {}, [-60, -13, 0, 0]],
  ])('stand %s', (_, knots, options, bounds) => {
    expect(about(wind(knots, 270, options))).toEqual(bounds);
  });

  // The wind is from the left: the shaft runs left, and what stands on it reaches up.
  it.each([
    ['a pennant with its upright side at the far end', 110, 1, [[-34, 0], [-34, -13], [-27, 0]]],
    ['the next 9 units further in', 110, 2, [[-25, 0], [-25, -13], [-18, 0]]],
    ['a shaft as long as four pennants and five barbs need', 245, 0, [[0, 0], [-67, 0]]],
  ])('draw %s', (_, knots, k, points) => {
    expect(partOf(wind(knots, 270), k)).toEqual(expect.arrayContaining(points));
  });

  it.each([['km/h', 555.6, 555.7], ['mph', 345.2, 345.3], ['m/s', 154.3, 154.4]])('show up to 300 knots in %s', (unit, most, over) => {
    expect(laying(chart(wind(most, 0, { unit })))).not.toThrow();
    expect(laying(chart(wind(over, 0, { unit })))).toThrow(`is ${over} ${unit}, more than the 300 knots a barb shows`);
  });

  it('run to where the wind comes from, given by components too', () => {
    expect(about({ display: 'barb', unit: 'knots', data: [[5, 5, 10, 0]] })).toEqual(about(wind(10, 270)));
  });
});

describe('vectors of no length', () => {
  it.each([
    ['a dot for an arrow', {}, 1, [-1.5, -1.5, 1.5, 1.5]],
    ['a circle for a barb', { display: 'barb' }, 1, [-4.5, -4.5, 4.5, 4.5]],
  ])('draw %s', (_, options, count, bounds) => {
    const series = { ...options, data: [[5, 5, 0, 0]] };

    expect([parts(series), about(series)]).toEqual([count, bounds]);
  });

  it('draw nothing for a spike, as a series of no vectors does', () => {
    expect([titles(layoutChart(chart({ display: 'spike', data: [[5, 5, 0, 0], [2, 2, 0, 0]] }))), titles(layoutChart(chart({ data: [] })))]).toEqual([[], []]);
  });
});

describe('the tooltips of vectors', () => {
  it.each([
    ['an arrow points towards a bearing', { data: [[5, 5, 3, 4]] }, 'S: 5, 5: 5 towards 37°'],
    ['one straight up too', { data: [[5, 5, 0, 4]] }, 'S: 5, 5: 4 towards 0°'],
    ['a length worked out is stated to a thousandth of the longest', { data: [[5, 5, 1, 1]] }, 'S: 5, 5: 1.414 towards 45°'],
    ['and so is a long one', { data: [[5, 5, 3000, 4001]] }, 'S: 5, 5: 5,001 towards 37°'],
    ['and one far shorter than a thousandth', { data: [[5, 5, 3e-7, 4e-7]] }, 'S: 5, 5: 0.0000005 towards 37°'],
    ['just short of a full turn is 0', { data: [[5, 5, -0.001, 1]] }, 'S: 5, 5: 1 towards 0°'],
    ['a direction given is stated as given', { given: 'to', data: [[5, 5, 1.23456, 36.5]] }, 'S: 5, 5: 1.23456 towards 36.5°'],
    ['one given by where it comes from', { given: 'from', data: [[5, 5, 2, 310]] }, 'S: 5, 5: 2 from 310°'],
    ['a barb is named by where its wind comes from', { display: 'barb', data: [[5, 5, 9, 0]] }, 'S: 5, 5: 9 m/s from 270°'],
    ['and so where its data say where it blows to', { display: 'barb', given: 'to', data: [[5, 5, 9, 90]] }, 'S: 5, 5: 9 m/s from 270°'],
    ['a direction turned about has no rounding error', { display: 'barb', given: 'to', data: [[5, 5, 9, 190.1]] }, 'S: 5, 5: 9 m/s from 10.1°'],
    ['nor is it rounded', { display: 'barb', given: 'to', data: [[5, 5, 9, 12.345]] }, 'S: 5, 5: 9 m/s from 192.345°'],
    ['a barb in its unit', wind(12, 45), 'S: 5, 5: 12 knots from 45°'],
    ['a calm has no direction', wind(0, 45), 'S: 5, 5: 0 knots'],
    ['a spike straight up is its value', { display: 'spike', data: [[5, 5, 0, 12.3456]] }, 'S: 5, 5: 12.3456'],
    ['and one straight down its value below 0', { display: 'spike', format: { prefix: '£' }, data: [[5, 5, 0, -12]] }, 'S: 5, 5: -£12'],
    ['one given by its direction keeps it, straight up', { display: 'spike', given: 'to', data: [[5, 5, 12, 0]] }, 'S: 5, 5: 12 towards 0°'],
    ['and straight down', { display: 'spike', given: 'to', data: [[5, 5, 12, 180]] }, 'S: 5, 5: 12 towards 180°'],
    ['or by where it comes from', { display: 'spike', given: 'from', data: [[5, 5, 12, 0]] }, 'S: 5, 5: 12 from 0°'],
    ['any other spike points towards one', { display: 'spike', data: [[5, 5, 3, -4]] }, 'S: 5, 5: 5 towards 143°'],
    ['a format writes the length', { format: { decimals: 1, decimalSeparator: ',', prefix: '~' }, data: [[5, 5, 3, 4]] }, 'S: 5, 5: ~5,0 towards 37°'],
    ['and that of a barb beside its unit', wind(7.5, 0, { format: { decimalSeparator: ',' } }), 'S: 5, 5: 7,5 knots from 0°'],
    ['whose suffix it can replace', wind(7, 0, { format: { suffix: ' kn' } }), 'S: 5, 5: 7 kn from 0°'],
    ['a format writes the separator of a direction, not its own decimals', { given: 'from', format: { decimals: 0, decimalSeparator: ',', suffix: ' m/s' }, data: [[5, 5, 7, 37.5]] }, 'S: 5, 5: 7 m/s from 37,5°'],
  ])('%s', (_, series, title) => {
    expect(titles(layoutChart(chart(series)))).toEqual([title]);
  });

  it('give the direction of a vector whose length rounds to 0, and none for one of no length', () => {
    expect(titles(layoutChart(chart({ display: 'barb', unit: 'knots', data: [[5, 5, 120, 0], [2, 2, 0.03, 0.03], [3, 3, 0, 0]] }))))
      .toEqual(['S: 5, 5: 120 knots from 270°', 'S: 2, 2: 0 knots from 225°', 'S: 3, 3: 0 knots']);
  });

  it('write a place in time as the axis does', () => {
    const axes = { x: { type: 'time' }, y: TEN };

    expect(titles(layoutChart(chart({ data: [['2026-12-16T06:00Z', 5, 1, 0]] }, { axes })))).toEqual(['S: 2026-12-16 06:00, 5: 1 towards 90°']);
  });
});

describe('the room of vectors', () => {
  it.each([
    ['arrows', { maxLength: 90, data: corners(1, 1) }],
    ['spikes', { display: 'spike', maxLength: 90, data: corners(1, 0) }],
    ['barbs', { display: 'barb', data: corners(-80, 80) }],
  ])('keeps %s in the corners of fixed axes and of free ones on the chart', (_, series) => {
    const free = { axes: { x: { type: 'linear' }, y: { type: 'linear' } } };

    expect([pointsOutside(layoutChart(chart(series))), pointsOutside(layoutChart(chart(series, free)))]).toEqual([0, 0]);
  });

  it.each([
    ['a stroke as thick as 60', { maxLength: 40, style: { strokeWidth: 60 }, data: corners(1, 0) }, { style: { roughness: 0, strokeWidth: 1 } }, 30],
    ['one as thick by the style of the chart', { maxLength: 40, data: corners(1, 0) }, { style: { roughness: 0, strokeWidth: 60 } }, 30],
    ['the circle of a calm, inside the space round the chart', { display: 'barb', data: corners(0, 0) }, {}, PAD],
  ])('keeps %s on the chart', (_, series, options, margin) => {
    const axes = { x: { ...TEN, hidden: true }, y: { ...TEN, hidden: true } };

    expect(pointsOutside(layoutChart(chart(series, { axes, ...options })), margin)).toBe(0);
  });

  it.each([
    ['spikes', [{ display: 'spike', maxLength: 400, data: [[5, 5, 0, 1]] }], {}, 'series[0].maxLength', 'is 400, which leaves no room for the plot in a 400 × 300 chart'],
    ['the series that gives it', [{ data: [[5, 5, 0, 1]] }, { maxLength: 900, data: [[5, 5, 0, 1]] }], {}, 'series[1].maxLength', 'is 900, which leaves no room'],
    ['the one of two that takes it', [{ maxLength: 10, data: [[5, 5, 1, 0]] }, { display: 'spike', maxLength: 400, data: [[5, 5, 0, 1]] }], {}, 'series[1].maxLength', 'is 400, which leaves no room'],
    ['the first of two that each take it', [{ maxLength: 900, data: [[5, 5, 0, 1]] }, { display: 'spike', maxLength: 400, data: [[5, 5, 0, 1]] }], {}, 'series[0].maxLength', 'is 900, which leaves no room'],
    ['one beside a thick stroke', [{ maxLength: 400, style: { strokeWidth: 60 }, data: [[5, 5, 0, 1]] }], {}, 'series[0].maxLength', 'is 400, which leaves no room'],
    ['one that leaves room only at 1 unit', [{ display: 'spike', maxLength: 400, data: [[5, 5, 0, 1]] }], { height: 54 }, 'series[0].maxLength', 'is 400, which leaves no room'],
    ['none, where the stroke of the chart takes it', [{ maxLength: 60, data: [[5, 5, 1, 0]] }], { height: 110, style: { roughness: 0, strokeWidth: 100 } }, '', 'a 400 × 110 chart leaves no room for the plot after its title'],
    ['none, where the stroke takes it', [{ maxLength: 1, style: { strokeWidth: 100 }, data: [[5, 5, 1, 0]] }], { height: 110 }, '', 'a 400 × 110 chart leaves no room for the plot after its title'],
    ['none, where the dot of a vector of no length does', [{ maxLength: 500, data: [[5, 5, 0, 0]] }], { height: 52 }, '', 'a 400 × 52 chart leaves no room for the plot after its title'],
    ['none, where the barbs beside its arrows do', [GALES, { maxLength: 60, data: [[5, 5, 1, 0]] }], { width: 150, height: 150 }, '', 'a 150 × 150 chart leaves no room for the plot after its title'],
    ['none, where the chart is too small for its labels', [{ maxLength: 60, data: [[5, 5, 0, 1]] }], { width: 40, height: 40 }, '', 'a 40 × 40 chart leaves no room for the plot after its title'],
  ])('names the length that takes it all: %s', (_, series, size, path, message) => {
    expect(laying(chart(series, { ...size, axes: { x: { type: 'linear' }, y: { type: 'linear' } } }))).toThrow(expect.objectContaining({ path, message: expect.stringContaining(message) }));
  });

  // At its least the spike leaves the plot room, but not once the slanted labels of that plot have theirs.
  it('blames no length where the labels would still leave no room', () => {
    const axes = { x: { type: 'linear', max: 200_000, labelAngle: 45 }, y: { type: 'linear' } };
    const spikes = { display: 'spike', maxLength: 150, data: [[-3, 5, -1, 1], [1000, 123_456, 1, 1]] };

    expect(laying(chart(spikes, { width: 166, height: 90, axes }))).toThrow(expect.objectContaining({ path: '', message: expect.stringContaining('a 166 × 90 chart leaves no room for the plot after its title') }));
  });

  // Slanted labels on y need more room than was first kept for them, and with short spikes they have it.
  it('blames a length that leaves no room for the slanted labels of its plot', () => {
    const axes = { x: { type: 'linear' }, y: { type: 'linear', labelAngle: 90 } };
    const spikes = { display: 'spike', maxLength: 256, data: [[7, 9, -1, 1], [4, 4, 0, 1]] };

    expect(laying(chart(spikes, { width: 160, height: 226, axes }))).toThrow(expect.objectContaining({ path: 'series[0].maxLength', message: expect.stringContaining('is 256, which leaves no room') }));
  });

  it('is on the axes for vectors of no length too', () => {
    const free = { axes: { x: { type: 'linear' }, y: { type: 'linear' } } };

    expect(layoutChart(chart({ data: [[1, 1, 1, 0], [30, 1, 0, 0]] }, free)).labels).toContain('30');
  });

  it('is kept only to the sides they reach', () => {
    expect(originBeside({ display: 'spike', maxLength: 90, data: [[5, 5, 0, 1]] })).toEqual(originBeside({ type: 'scatter', data: [[5, 5]] }));
  });
});

describe('the look of vectors', () => {
  it('is a line in the legend for arrows and barbs, and a box for spikes', () => {
    expect([legendLine(RIGHT), legendLine(WIND), legendLine({ display: 'spike', data: [] })]).toEqual([true, true, false]);
  });
});

describe('the style of vectors', () => {
  it('sets the strokes of an arrow, given by the series', () => {
    const [shaft] = shapesOf(layoutChart(chart({ ...RIGHT, style: { stroke: '#123456', strokeWidth: 3 } })), 'S: 5, 5: 1 towards 90°');

    expect(shaft).toEqual(expect.objectContaining({ sketch: expect.objectContaining({ paths: [expect.objectContaining({ stroke: '#123456', strokeWidth: 3 })] }) }));
  });

  const STYLE = { stroke: '#123456', fill: '#654321' };

  it.each([
    ['a spike', { display: 'spike', data: [[5, 5, 0, 1]] }, [['none', '#654321'], ['#123456', 'none']]],
    ['the pennant of a barb, but not its shaft', wind(50, 270), [['#123456', 'none'], ['none', '#654321'], ['#123456', 'none']]],
    ['the dot of an arrow of no length', { data: [[5, 5, 0, 0]] }, [['none', '#654321'], ['#123456', 'none']]],
    ['no part of the circle of a calm', wind(0, 270), [['#123456', 'none']]],
  ])('fills %s, given by the series or by the chart', (_, series, paints) => {
    const own = layoutChart(chart({ ...series, style: STYLE }));
    const whole = layoutChart(chart(series, { style: { roughness: 0, fillStyle: 'solid', ...STYLE } }));

    expect([paintsOf(own, first(own)), paintsOf(whole, first(whole))]).toEqual([paints, paints]);
  });
});

describe('vector validation', () => {
  it.each([
    ['a display outside the list', { display: 'cone' }, 'series[0].display', 'must be one of arrow, spike, barb'],
    ['a barb given the length of the longest', longBarb, 'series[0].maxLength', 'is for arrows and spikes, but the display is barb'],
    ['a spike given an anchor', { display: 'spike', anchor: 'end' }, 'series[0].anchor', 'is for arrows, but the display is spike'],
    ['an arrow given a hemisphere', southernArrow, 'series[0].hemisphere', 'is for barbs, but the display is arrow'],
    ['an unknown unit', { display: 'barb', unit: 'ft/s' }, 'series[0].unit', 'must be one of knots, m/s, km/h, mph'],
    ['a length out of range', { maxLength: 0 }, 'series[0].maxLength', 'must be a number from 1 to 1000'],
    ['one past its most', { maxLength: 1001 }, 'series[0].maxLength', 'must be a number from 1 to 1000, got 1001'],
    ['another way to give them', { given: 'towards' }, 'series[0].given', 'must be one of to, from'],
    ['three numbers', { data: [[1, 2, 3]] }, 'series[0].data[0]', 'must be a [x, y, u, v] array'],
    ['three numbers of a direction', { given: 'to', data: [[1, 2, 3]] }, 'series[0].data[0]', 'must be a [x, y, length, degrees] array'],
    ['a length below 0', { given: 'to', data: [[1, 2, -3, 0]] }, 'series[0].data[0][2]', 'must be a number from 0'],
    ['a direction past a full turn', { given: 'from', data: [[1, 2, 3, 361]] }, 'series[0].data[0][3]', 'must be a number from 0 to 360'],
    ['a gap', { data: [[1, 2, 3, null]] }, 'series[0].data[0][3]', 'must be a number'],
    ['a wind no barb shows', wind(301, 0), 'series[0].data[0]', 'is 301 knots, more than the 300 knots a barb shows'],
    ['one just over, whatever its format', wind(300.4, 0, { format: { decimals: 0, suffix: '\u200b' } }), 'series[0].data[0]', 'is 300.4 knots, more than the 300 knots a barb shows'],
    ['the same in another unit', wind(155, 0, { unit: 'm/s' }), 'series[0].data[0]', 'is 155 m/s, more than the 300 knots a barb shows'],
    ['a time on a linear axis', { data: [['2026-01-01', 2, 3, 4]] }, 'series[0].data[0][0]', 'must be a number'],
    ['a time for a component', { data: [[1, 2, 3, '2026-01-01']] }, 'series[0].data[0][3]', 'must be a number'],
  ])('refuses %s', (_, series, path, message) => {
    expect(laying(chart({ data: [], ...series }))).toThrow(expect.objectContaining({ path, message: expect.stringContaining(message) }));
  });

  it('refuses two lengths for the arrows of a chart, and takes one said twice', () => {
    expect(laying(arrowsOf(undefined, 30, 40))).toThrow(expect.objectContaining({ path: 'series[2].maxLength', message: expect.stringContaining('is 40, but series[1].maxLength is 30') }));
    expect(laying(arrowsOf(40, 30))).toThrow(expect.objectContaining({ path: 'series[1].maxLength', message: expect.stringContaining('is 30, but series[0].maxLength is 40') }));
    expect(laying(arrowsOf(30, undefined, 30))).not.toThrow();
  });

  it('refuses a band axis', () => {
    expect(laying(chart(RIGHT, { axes: { x: { type: 'band', categories: ['a'] }, y: TEN } }))).toThrow(expect.objectContaining({
      path: 'series[0]', message: expect.stringContaining('is a vector series, which needs both axes continuous: linear, time, log or sqrt'),
    }));
  });
});
