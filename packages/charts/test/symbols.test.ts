import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, toSvgChart, type ChartSpec, type SymbolName } from '@borrowdale/charts';
import { symbolShape } from '../src/symbols.js';
import { boundsOf, labelsOutside, laying, paintsOf, placesOf, pointsOutside, shapesOf, texts, textsUnderMarks, titles } from './support/layout.js';
import examples from '../../../apps/examples/cartesian-cases.json' with { type: 'json' };

const symbols: SymbolName[] = ['circle', 'square', 'diamond', 'triangle', 'cross', 'star', 'wye', 'tick'];
const spec: ChartSpec = {
  width: 300, height: 200, legend: 'none', style: { roughness: 0 },
  axes: { x: { type: 'linear', min: 0, max: 1 }, y: { type: 'linear', min: 0, max: 1 } },
  series: [{ type: 'scatter', name: 'S', data: [[0, 0], [1, 1]] }],
};

/** A Voronoi series of two points drawn with `symbol`, on the scatter spec's axes. */
const voronoiWith = (symbol: SymbolName): ChartSpec => ({ ...spec, series: [{ type: 'voronoi', name: 'V', data: [[0, 0], [1, 1]], symbol }] });

/** Points as squares, whose drawn bounds are exactly their size: on x and y about the middle, or on polar axes. */
const squares = (own: object): ChartSpec => ({ ...spec, series: [{ type: 'scatter', name: 'S', data: [[0.5, 0.5]], symbol: 'square', ...own }] });
const polarSquares = (own: object, angle: object = {}): ChartSpec => ({
  width: 300, height: 300, legend: 'none', style: { roughness: 0 },
  axes: { angle: { type: 'linear', min: 0, max: 360, ticks: [0, 90, 180, 270], ...angle }, radius: { type: 'linear', max: 10, hidden: true } },
  series: [{ type: 'polarScatter', name: 'S', data: [[0, 10], [90, 10], [180, 10], [270, 10]], symbol: 'square', ...own }],
});
/** The same on a quarter of a turn, with a point at each end of its rim. */
const quarter = (own: object, ticks = [0, 90]): ChartSpec =>
  polarSquares({ data: [[0, 10], [90, 10]], ...own }, { max: 90, ticks, startAngle: 0, endAngle: 90 });
/** Fifty degrees of a turn with long labels along its radius, which run off the chart when the points are too large. */
const narrow = (symbolSize: number): ChartSpec => ({
  width: 120, height: 160, legend: 'none',
  axes: { angle: { type: 'linear', min: 0, max: 100, startAngle: 10, endAngle: 60, hidden: true }, radius: { type: 'linear', max: 1000, format: { suffix: ' units' } } },
  series: [{ type: 'polarScatter', name: 'S', data: [[0, 1000], [100, 1000]], symbolSize }],
});
/** Squares on a labelled rim between its quarters, where a corner points outwards. */
const oblique = polarSquares({ symbolSize: 60, data: [[45, 10], [135, 10], [225, 10], [315, 10]] }, { ticks: [0, 45, 90, 135, 180, 225, 270, 315] });
/** Points at every corner of the data, on axes with free ends. */
const corners = (symbolSize: number): ChartSpec => ({
  ...spec, axes: { x: { type: 'linear' }, y: { type: 'linear' } },
  series: [{ type: 'scatter', name: 'S', data: [[0, 0], [100, 0], [0, 100], [100, 100]], symbol: 'square', symbolSize }],
});
/** One scatter for each size. */
const sized = (...sizes: number[]): ChartSpec => ({
  ...corners(6), series: sizes.map((symbolSize, i) => ({ type: 'scatter', name: `S${i}`, color: '#0072b2', data: [[0, 0], [100, 100]], symbolSize })),
});
/** A hundred sizes, from 60 down to 40.2. */
const FALLING = Array.from({ length: 100 }, (_, i) => 60 - i / 5);
const sizeOf = ([left, top, right, bottom]: number[]) => [right! - left!, bottom! - top!].map((side) => Number(side.toFixed(6)));

/** How far right the middle of the point at 90 degrees is, which stands on the rim. */
const rimOf = (own: object): number => {
  const [left, , right] = boundsOf(layoutChart(polarSquares(own)), 'S: 90, 10');
  return (left! + right!) / 2;
};
/** More ticks round the circle than labels fit. */
const CROWDED = { ticks: Array.from({ length: 36 }, (_, i) => i * 10) };

/** The chart at `side` units square. */
const small = (chart: ChartSpec, side: number): ChartSpec => ({ ...chart, width: side, height: side });
/** Bubbles as squares, whose sizes set their areas. */
const bubbles = (sizes: number[], own: object = {}): ChartSpec => ({
  ...spec, axes: { x: { type: 'linear', hidden: true }, y: { type: 'linear', hidden: true } }, series: [{ type: 'bubble', name: 'B', symbol: 'square', data: sizes.map((size, i) => [i, i, size]), ...own }],
});
/** Two polar series on one chart. */
const besides = (first: object, second: object): ChartSpec => {
  const [chart, other] = [polarSquares(first), polarSquares({ ...second, name: 'T' })];
  return { ...chart, series: [...chart.series, ...other.series] };
};
// Each shape is drawn as its inside and its outline: a solid one's inside is filled, a hatched one's is strokes.
const [SOLID, HATCHED] = [[true, false], [false, false]];
/** Whether each path of the mark titled `title` is filled. */
const fillsOf = (chart: ChartSpec, title: string) => paintsOf(layoutChart(chart), title).map(([, fill]) => fill !== 'none');

describe('point symbols', () => {
  it.each(examples)('$name uses only portable drawing math', ({ spec }) => {
    expect(toSvgChart(layoutChart(spec as unknown as ChartSpec))).toContain('<svg');
  });
  it.each(symbols)('%s stays within its declared square', (symbol) => {
    const shape = symbolShape(symbol, [30, 40], 12);
    if (shape.kind === 'polygon') {
      for (const [x, y] of shape.points) {
        expect(x).toBeGreaterThanOrEqual(24);
        expect(x).toBeLessThanOrEqual(36);
        expect(y).toBeGreaterThanOrEqual(34);
        expect(y).toBeLessThanOrEqual(46);
      }
    }
    const layout = layoutChart({ ...spec, series: [{ ...spec.series[0]!, type: 'scatter', name: 'S', data: [[0, 0], [1, 1]], symbol }] });
    expect(pointsOutside(layout)).toBe(0);
    expect(shapesOf(layout, 'S: 0, 0')).toHaveLength(1);
  });

  it('draws eight distinct geometries', () => {
    const drawings = symbols.map((symbol) => toSvgChart(layoutChart({
      ...spec, series: [{ type: 'scatter', name: 'S', data: [[0, 0]], symbol }],
    })));
    expect(new Set(drawings).size).toBe(8);
  });

  it('preserves default circle output', () => {
    const explicit: ChartSpec = { ...spec, series: [{ type: 'scatter', name: 'S', data: [[0, 0], [1, 1]], symbol: 'circle' }] };
    expect(toSvgChart(layoutChart(explicit))).toBe(toSvgChart(layoutChart(spec)));
  });

  it('draws a Voronoi series\' points with their symbol', () => {
    expect(toSvgChart(layoutChart(voronoiWith('star')))).not.toBe(toSvgChart(layoutChart(voronoiWith('circle'))));
  });

  it('reads symbols on bubbles and polar points', () => {
    expect(() => layoutChart({ ...spec, series: [{ type: 'bubble', name: 'B', data: [[0, 0, 1]], symbol: 'star' }] })).not.toThrow();
    expect(() => layoutChart({
      width: 300, height: 300, axes: { angle: { type: 'linear' }, radius: { type: 'linear' } },
      series: [{ type: 'polarScatter', name: 'P', data: [[0, 1]], symbol: 'diamond' }],
    })).not.toThrow();
  });

  it('rejects an unknown symbol with its input path', () => {
    const invalid = { ...spec, series: [{ type: 'scatter', name: 'S', data: [[0, 0]], symbol: 'pentagon' }] };
    expect(() => layoutChart(invalid as unknown as ChartSpec)).toThrow('series[0].symbol');
  });

  it.each([
    ['6 units, unless the series sets it', {}, 6],
    ['the least', { symbolSize: 2 }, 2],
    ['the most', { symbolSize: 60 }, 60],
  ])('are as far across as symbolSize says: %s', (_case, own, size) => {
    expect(sizeOf(boundsOf(layoutChart(squares(own)), 'S: 0.5, 0.5'))).toEqual([size, size]);
    expect(sizeOf(boundsOf(layoutChart(polarSquares(own)), 'S: 90, 10'))).toEqual([size, size]);
  });

  it('draw an image as large as symbolSize says, about its point', () => {
    const [image] = shapesOf(layoutChart(squares({ symbol: { image: 'logo' }, symbolSize: 20 })), 'S: 0.5, 0.5');
    const [left, top] = boundsOf(layoutChart(squares({ symbolSize: 20 })), 'S: 0.5, 0.5');
    expect(image).toMatchObject({ kind: 'image', x: left, y: top, width: 20, height: 20 });
  });

  it.each([
    ['a point smaller than 2 units', squares({ symbolSize: 1.9 }), 'series[0].symbolSize must be a number from 2 to 60, got 1.9'],
    ['a point larger than 60 units', polarSquares({ symbolSize: 61 }), 'series[0].symbolSize must be a number from 2 to 60, got 61'],
    ['a size for bubbles, whose data set it', { ...spec, series: [{ type: 'bubble', name: 'B', data: [[0, 0, 1]], symbolSize: 9 }] }, 'series[0] has an unknown key, "symbolSize"'],
  ])('rejects %s', (_case, chart, message) => {
    expect(laying(chart)).toThrow(`Invalid chart: ${message}`);
  });

  // The largest points, where they reach furthest: at the corners of the data, and all round the rim.
  it.each([
    ['at free ends of x and y', corners(60)],
    ['on the rim of a polar chart', polarSquares({ symbolSize: 60 })],
    ['on the rim of a quarter turn', quarter({ symbolSize: 60 })],
    ['on a rim without labels', polarSquares({ symbolSize: 60 }, { hidden: true })],
    ['with corners that point at the labels of a rim', oblique],
    ['with a corner that points at the label of a quarter turn', quarter({ symbolSize: 60, data: [[45, 10]] }, [0, 45, 90])],
    ['on the rim of a wide polar chart', { ...polarSquares({ symbolSize: 60 }), width: 400, height: 200 }],
    ['on the rim of a wide quarter turn', { ...quarter({ symbolSize: 60 }), width: 400, height: 200 }],
  ])('keep large points on the chart and clear of the axis labels %s', (_case, chart) => {
    const layout = layoutChart(chart);
    expect(pointsOutside(layout)).toBe(0);
    expect(textsUnderMarks(layout)).toEqual([]);
    expect(labelsOutside(layout)).toBe(0);
  });

  // At a fixed end the plot keeps the room outside it, where a point this large lies under the end's label, as a large
  // bubble does.
  it('keep large points on the chart at fixed ends of x and y', () => {
    expect(pointsOutside(layoutChart({ ...corners(60), axes: { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 100 } } }))).toBe(0);
  });

  // The size named leaves no room even with every other at its least: the first of two such, and never a small one
  // beside them.
  it.each([
    ['a scatter', small(corners(60), 110), 'series[0].symbolSize is 60, which leaves no room for the plot in a 110 × 110 chart'],
    ['a polar scatter', small(polarSquares({ symbolSize: 60 }), 90), 'series[0].symbolSize is 60, which leaves no room for the plot in a 90 × 90 chart'],
    ['a quarter turn', small(quarter({ symbolSize: 60 }), 70), 'series[0].symbolSize is 60, which leaves no room for the plot in a 70 × 70 chart'],
    ['a narrow turn whose radius labels then have no room', narrow(60), 'series[0].symbolSize is 60, which leaves no room for the plot in a 120 × 160 chart'],
    ['the second of two series', small(besides({}, { symbolSize: 60 }), 90), 'series[1].symbolSize is 60, which leaves no room for the plot in a 90 × 90 chart'],
    ['a small one before two too large', small(sized(8, 60, 60), 80), 'series[1].symbolSize is 60, which leaves no room for the plot in an 80 × 80 chart'],
    ['a least one before two too large', small(sized(2, 60, 60), 80), 'series[1].symbolSize is 60, which leaves no room for the plot in an 80 × 80 chart'],
    ['the first of a hundred', small(sized(...FALLING), 80), 'series[0].symbolSize is 60, which leaves no room for the plot in an 80 × 80 chart'],
    ['the first of two too large', small(besides({ symbolSize: 50 }, { symbolSize: 60 }), 90), 'series[0].symbolSize is 50, which leaves no room for the plot in a 90 × 90 chart'],
    ['a scatter with room at 2 units only', { ...corners(60), height: 53 }, 'series[0].symbolSize is 60, which leaves no room for the plot in a 300 × 53 chart'],
  ])('name the size that leaves no room for the plot, of %s', (_case, chart, message) => {
    expect(laying(chart)).toThrow(`Invalid chart: ${message}`);
  });

  // Too small for points of any size, or points whose size the spec does not give: then the size is not the cause.
  it.each([
    ['a scatter', small(corners(60), 20), '20 × 20'],
    ['a scatter one unit shorter than fits at 2 units', { ...corners(60), height: 52 }, '300 × 52'],
    ['a scatter that gives no size', { ...corners(60), height: 53, series: [{ type: 'scatter', name: 'S', data: [[0, 0], [100, 100]] }] }, '300 × 53'],
    ['a quarter turn', small(quarter({ symbolSize: 60 }), 20), '20 × 20'],
    ['a polar scatter', small(polarSquares({ symbolSize: 60 }), 20), '20 × 20'],
  ])('name no size where it is not what leaves no room, of %s', (_case, chart, size) => {
    expect(laying(chart)).toThrow(`Invalid chart: a ${size} chart leaves no room for the plot after its title, legend and labels`);
  });

  it.each([['a scatter', small(corners(6), 110)], ['a polar scatter', small(polarSquares({}), 90)], ['a quarter turn', small(quarter({}), 70)], ['a narrow turn', narrow(50)]])('fit %s as small with smaller points', (_case, chart) => {
    expect(laying(chart)).not.toThrow();
  });

  it.each([
    ['a large point with its value', { symbolSize: 30, dataLabels: true }, HATCHED],
    ['a large point without one', { symbolSize: 30 }, SOLID],
    ['a point just larger than a plain one', { symbolSize: 6.5, dataLabels: true }, HATCHED],
    ['a plain point with its value', { dataLabels: true }, SOLID],
    ['a point styled as solid', { symbolSize: 30, dataLabels: true, style: { fillStyle: 'solid' } }, SOLID],
  ])('hatch only large points that carry labels, so that these can be read: %s', (_case, own, fills) => {
    expect(fillsOf(squares({ ...own, color: '#0072b2' }), 'S: 0.5, 0.5')).toEqual(fills);
    expect(fillsOf(polarSquares({ ...own, color: '#0072b2' }), 'S: 90, 10')).toEqual(fills);
  });

  it('hatch in the colour of their series', () => {
    expect(paintsOf(layoutChart(squares({ symbolSize: 30, dataLabels: true, color: '#0072b2' })), 'S: 0.5, 0.5')).toEqual([['#0072b2', 'none'], ['#0072b2', 'none']]);
  });

  it('carry their y value at their middle', () => {
    const layout = layoutChart(squares({ data: [[0.3, 0.72]], symbolSize: 20, dataLabels: true }));
    const [left, top] = boundsOf(layoutChart(squares({ data: [[0.3, 0.72]], symbolSize: 20 })), 'S: 0.3, 0.72');
    expect(placesOf(layout, '0.72')).toEqual([[expect.closeTo(left! + 10, 6), expect.closeTo(top! + 10, 6)]]);
  });

  // The circle fills the padding of 8, but for the 27 units these reach past a plain point's 3: 300 - 8 + 3. Without
  // labels a square's corners have nothing to clear.
  it.each(['circle', 'square', 'triangle'])('as %ss reach as far past a rim without labels as plain points do', (symbol) => {
    expect(boundsOf(layoutChart(polarSquares({ symbol, symbolSize: 60 }, { hidden: true })), 'S: 90, 10')[2]).toBeCloseTo(295, 1);
  });

  // A circle of 60 units reaches 30 past its place, 27 more than a plain one. The corners of a square, a triangle or
  // an image lie √2 times as far out as its sides, and on the rim they can point at a label: 27 × √2 is 38.18.
  it.each([
    ['circle', 2, 0], ['circle', 6, 0], ['circle', 60, 27], ['diamond', 60, 27], ['cross', 60, 27], ['star', 60, 27], ['wye', 60, 27], ['tick', 60, 27],
    ['square', 2, 0], ['square', 6, 0], ['square', 60, 38.18], ['triangle', 60, 38.18],
  ])('as a %s of %s units bring the rim of a polar chart in by %s units', (symbol, symbolSize, by) => {
    expect(rimOf({ symbol, symbolSize })).toBeCloseTo(rimOf({ symbol }) - by, 1);
  });

  it.each([['with labels', {}], ['without labels', { hidden: true }]])('as an image bring a rim %s in as far as a square does', (_rim, angle) => {
    const [image] = shapesOf(layoutChart(polarSquares({ symbol: { image: 'logo' }, symbolSize: 60 }, angle)), 'S: 90, 10');
    const [left, top] = boundsOf(layoutChart(polarSquares({ symbolSize: 60 }, angle)), 'S: 90, 10');
    expect(image).toMatchObject({ kind: 'image', x: expect.closeTo(left!, 1), y: expect.closeTo(top!, 1), width: 60 });
  });

  // The labels stand as far from the centre whatever the points' size, so as many of them clear one another.
  it('leave out no more labels of a crowded rim when they are large', () => {
    const shown = texts(layoutChart(polarSquares({}, CROWDED)));
    expect(shown.length).toBeLessThan(36);
    expect(texts(layoutChart(polarSquares({ symbolSize: 60 }, CROWDED)))).toEqual(shown);
  });
});

describe('bubbles', () => {
  // The plot is 184 units high and the largest bubble a fifth of that across. A quarter of its size is a quarter of its
  // area, so half as far across. Solid, as hatching passes the edges of a shape a little.
  it('have areas in proportion to their sizes', () => {
    const layout = layoutChart(bubbles([1, 4], { style: { fillStyle: 'solid' } }));
    expect(sizeOf(boundsOf(layout, 'B: 1, 1, size 4'))[0]).toBeCloseTo(36.8, 1);
    expect(sizeOf(boundsOf(layout, 'B: 0, 0, size 1'))[0]).toBeCloseTo(18.4, 1);
  });

  it('are not drawn at size 0, and have no tooltip', () => {
    expect(titles(layoutChart(bubbles([0, 4])))).toEqual(['B: 1, 1, size 4']);
    expect(titles(layoutChart(bubbles([0, 0])))).toEqual([]);
  });

  it('are hatched, with labels or without', () => {
    expect(fillsOf(bubbles([4]), 'B: 0, 0, size 4')).toEqual(HATCHED);
  });
});
