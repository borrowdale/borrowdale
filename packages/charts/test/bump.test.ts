import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { bumpRanks, layoutChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import { bumpSpans } from '../src/bump.js';
import { legendEntries } from '../src/layout.js';
import { checkChart } from '../src/validate.js';
import { firstPath, laying, pathCounts, placesOf, shapesOf } from './support/layout.js';

// Bump series with only what their spans read: how they are drawn and their values.
const bumpsOf = (display: 'line' | 'area', ...data: (number | null)[][]) => data.map((values) => ({ display, data: values }));
const spansOf = (series: ReturnType<typeof bumpsOf>) => [...bumpSpans(series).values()];
// Ranking `series` as given, to be called by `toThrow`.
const ranking = (series: unknown) => () => bumpRanks(series as Parameters<typeof bumpRanks>[0]);
// Whether each legend entry is drawn as a line, rather than a box.
const legendLines = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.line);
// The first path of the first shape a series is drawn with.
const firstStroke = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths[0] : undefined;
};
// The kinds of the nodes a series is drawn with, in drawing order.
const kindsOf = (layout: ChartLayout, title: string) => shapesOf(layout, title).map((node) => node.kind);

// Four categories on a rank axis, drawn without roughness.
const BUMP_FRAME = {
  width: 400,
  height: 260,
  style: { roughness: 0 },
  axes: { x: { type: 'band', categories: ['a', 'b', 'c', 'd'] }, y: { type: 'rank' } },
};
const framed = (series: object[], extra: object = {}): ChartSpec => ({ ...BUMP_FRAME, ...extra, series }) as ChartSpec;
// One series over one category, so that a refused spec has only the fault its row names.
const refused = (series: object, axes: object = { x: { type: 'band', categories: ['a'] }, y: { type: 'rank' } }): ChartSpec =>
  ({ ...BUMP_FRAME, axes, series: [{ type: 'bump', name: 'B', data: [1], ...series }] }) as ChartSpec;
// Three series: A always 4, C always 1, and B as given.
const bumpChart = (display: string, b: (number | null)[]): ChartSpec => framed([
  { type: 'bump', name: 'A', display, data: [4, 4, 4, 4] },
  { type: 'bump', name: 'B', display, data: b },
  { type: 'bump', name: 'C', display, data: [1, 1, 1, 1] },
]);
// B between A and C at a, missing at b, between them again at c, and below C, at 0, at d.
const B_VALUES = [2, null, 3, 0];
const lines = layoutChart(bumpChart('line', B_VALUES));
const bands = layoutChart(bumpChart('area', B_VALUES));
// A's line dashed.
const dashedLine = layoutChart(framed([{ type: 'bump', name: 'A', dash: [6, 4], data: [4, 4, 4, 4] }]));
// Each of A's four ranks marked by an image.
const imaged = layoutChart(framed([{ type: 'bump', name: 'A', symbol: { image: 'badge' }, data: [4, 4, 4, 4] }], { legend: 'none' }));
// B's line between ranks that change at every category, drawn with `curve`.
const crossingSpec = (curve: string): ChartSpec => framed([
  { type: 'bump', name: 'A', curve, data: [4, 4, 4, 4] },
  { type: 'bump', name: 'B', curve, data: [1, 5, 1, 5] },
]);
const crossing = (curve: string) => layoutChart(crossingSpec(curve));
// The same lines given no curve.
const uncurvedSpec = framed([{ type: 'bump', name: 'A', data: [4, 4, 4, 4] }, { type: 'bump', name: 'B', data: [1, 5, 1, 5] }]);
// A's line beside B's, always 5: tied with it when A is 5, and leading it when A is 6.
const besideFive = (a: number) => layoutChart(framed([{ type: 'bump', name: 'A', data: [a, a, a, a] }, { type: 'bump', name: 'B', data: [5, 5, 5, 5] }]));
// A line's values may be negative: a line has no thickness.
const negativeLine = framed([{ type: 'bump', name: 'A', data: [-1, -2, null, -4] }]);
// More than a chart holds: 101 series, and 1,001 values.
const TOO_MANY_SERIES = Array.from({ length: 101 }, () => ({ data: [1] }));
const TOO_MANY_VALUES = [{ data: Array.from({ length: 1001 }, () => 1) }];
const noValues = framed([{ type: 'bump', name: 'N', data: [null, null, null, null] }]);
// B's lone rank at c has a value of 0, so its band has no thickness.
const zeroBand = layoutChart(bumpChart('area', [2, null, 0, null]));
// B's band is 0 all along, so it has no thickness anywhere.
const flatBand = layoutChart(bumpChart('area', [0, 0, 0, 0]));
// The same ranks with a symbol at each, and no legend, whose swatches differ by display.
const marked = (display: string): ChartSpec => {
  const chart = bumpChart(display, B_VALUES);
  return { ...chart, legend: 'none', series: chart.series.map((entry) => ({ ...entry, symbol: 'circle' })) } as ChartSpec;
};

describe('bump ranks', () => {
  // As the chart reads its series' values: a list or a value it could not read is refused. A band's
  // negative value, which a band, as thick as its value, cannot show, is still ranked.
  it.each<[string, unknown, string]>([
    ['series of different lengths', [{ data: [3, 2, 1] }, { data: [1, 2] }], 'Invalid chart: series[1].data has 2 values, but series[0].data has 3'],
    ['a value left undefined', [{ data: [1, undefined] }], 'Invalid chart: series[0].data[1] must be a number from -1e15 to 1e15 or null, got undefined'],
    ['a value that is not a number', [{ data: [Number.NaN] }], 'Invalid chart: series[0].data[0] must be a number from -1e15 to 1e15 or null, got NaN'],
    ['a series with no data', [{ name: 'A' }], 'Invalid chart: series[0].data is missing'],
    ['more series than a chart holds', TOO_MANY_SERIES, 'Invalid chart: series must have 0 to 100 entries, got 101'],
    ['more values than a chart has categories', TOO_MANY_VALUES, 'Invalid chart: series[0].data must have 0 to 1000 entries, got 1001'],
    ['a value past 1e15', [{ data: [2e15] }], 'Invalid chart: series[0].data[0] must be a number from -1e15 to 1e15 or null, got 2000000000000000'],
  ])('reject %s', (_case, series, message) => {
    expect(ranking(series)).toThrow(message);
  });

  it.each<[string, { data: (number | null)[] }[], (number | null)[][]]>([
    ['rank the largest value of each category first', [{ data: [3, 1] }, { data: [5, 2] }, { data: [4, 6] }], [[3, 3], [1, 2], [2, 1]]],
    ['rank equal values in the order of their series', [{ data: [2] }, { data: [2] }, { data: [3] }], [[2], [3], [1]]],
    ['give no rank where a series has no value, and rank the rest without it', [{ data: [null, 1] }, { data: [2, null] }, { data: [1, 3] }], [[null, 2], [1, null], [2, 1]]],
    ['rank a negative value below 0', [{ data: [-1] }, { data: [0] }], [[2], [1]]],
    ['are none for no series', [], []],
  ])('%s', (_case, series, ranks) => {
    expect(bumpRanks(series)).toEqual(ranks);
  });
});

describe('bump spans', () => {
  it('put a line at its rank', () => {
    expect(spansOf(bumpsOf('line', [4, 2], [1, null]))).toEqual([[[1, 1], [1, 1]], [[2, 2], null]]);
  });

  // The largest value reaches 0.4 ranks either side, so bands of neighbouring ranks never meet.
  it('give a band a reach either side of its rank in proportion to its value against the largest', () => {
    expect(spansOf(bumpsOf('area', [4, 2], [1, null]))).toEqual([[[0.6, 1.4], [0.8, 1.2]], [[1.9, 2.1], null]]);
  });

  // A line's value counts towards the largest, which sets every band's thickness, though a line has none.
  it('give a band beside a larger line a reach against the line', () => {
    expect(spansOf([{ display: 'line', data: [8] }, { display: 'area', data: [4] }])).toEqual([[[1, 1]], [[1.8, 2.2]]]);
  });

  it('give a band of values that are all 0 no reach', () => {
    expect(spansOf(bumpsOf('area', [0, 0]))).toEqual([[[1, 1], [1, 1]]]);
  });
});

describe('a bump chart', () => {
  it('labels a tick at each rank', () => {
    expect(lines.labels).toEqual(['A', 'B', 'C', 'a', 'b', 'c', 'd', '1', '2', '3']);
  });

  it('puts rank 1 at the top', () => {
    expect(placesOf(lines, '1')[0]![1]).toBeLessThan(placesOf(lines, '3')[0]![1]);
  });

  it('draws a line between gaps, and a lone rank as a dot', () => {
    expect(pathCounts(lines, 'B')).toEqual([2, 1]);
  });

  // The lone rank at a is the line across its band; then c to d is a hatched band with two edges.
  it('draws an area bump as a band and its two edges, and a lone rank as the line across its band', () => {
    expect(pathCounts(bands, 'B')).toEqual([1, 1, 1, 1]);
  });

  it('draws a lone band of a value of 0 as a dot', () => {
    expect(pathCounts(zeroBand, 'B')).toEqual([1, 2]);
  });

  // Not an empty fill under two outlines drawn over each other.
  it('draws a band of 0 all along as its one line', () => {
    expect(pathCounts(flatBand, 'B')).toEqual([1]);
  });

  // The last of A's shapes is the symbol at its last rank, drawn with the same seed in both.
  it("marks a band's rank in its middle, where a line's mark is", () => {
    expect(shapesOf(layoutChart(marked('area')), 'A').at(-1)).toEqual(shapesOf(layoutChart(marked('line')), 'A').at(-1));
  });

  it("draws a line with its dash, as a line series' dash", () => {
    expect(firstStroke(dashedLine, 'A')).toMatchObject({ strokeLineDash: [6, 4] });
  });

  it.each<[string, string, boolean[]]>([
    ['line', 'lines', [true, true, true]],
    ['area', 'boxes', [false, false, false]],
  ])('draws the legend swatches of display %s as %s', (display, _form, expected) => {
    expect(legendLines(bumpChart(display, B_VALUES))).toEqual(expected);
  });

  it("keeps a line's image symbols in its series' mark", () => {
    expect(kindsOf(imaged, 'A')).toEqual(['sketch', 'image', 'image', 'image', 'image']);
  });

  // A straight line and a bump curve through the same ranks differ wherever the rank changes.
  it('draws a line of curve linear straight, not as the bump curve', () => {
    expect(firstPath(crossing('linear'), 'B')).not.toBe(firstPath(crossing('bump'), 'B'));
  });

  // The curve read is the curve drawn: the path text cannot show straightness, as core writes curves.
  it.each<[string, ChartSpec, string]>([
    ['curve linear', crossingSpec('linear'), 'linear'],
    ['curve bump', crossingSpec('bump'), 'bump'],
    ['no curve', uncurvedSpec, 'bump'],
  ])('reads the curve of a bump series given %s as %s', (_case, spec, expected) => {
    expect(checkChart(spec).series[1]).toMatchObject({ curve: expected });
  });

  it('draws a line of negative values, as its ranks', () => {
    expect(pathCounts(layoutChart(negativeLine), 'A')).toEqual([1, 2]);
  });

  // Of two series tied in every category, the first given takes the higher rank, as if it led.
  it('draws tied series in the order given, the first at the higher rank', () => {
    expect(firstPath(besideFive(5), 'A')).toBe(firstPath(besideFive(6), 'A'));
  });

  it('shows one rank when no series has a value', () => {
    expect(layoutChart(noValues).labels).toEqual(['a', 'b', 'c', 'd', '1']);
  });

  it.each<[string, unknown, string]>([
    ['a value of a band below 0', refused({ display: 'area', data: [-1] }), 'Invalid chart: series[0].data[0] is negative, -1, which a bump band, as thick as its value, cannot show'],
    ['a curve that is not bump or linear', refused({ curve: 'monotone' }), 'Invalid chart: series[0].curve must be one of bump, linear, got "monotone"'],
    ['a display that is not line or area', refused({ display: 'ribbon' }), 'Invalid chart: series[0].display must be one of line, area, got "ribbon"'],
    ['an axis on a bump series', refused({ axis: 'y' }), 'Invalid chart: series[0] has an unknown key, "axis"'],
    ['a stack on a bump series', refused({ stack: 's' }), 'Invalid chart: series[0] has an unknown key, "stack"'],
    ['data labels on a bump series', refused({ dataLabels: true }), 'Invalid chart: series[0] has an unknown key, "dataLabels"'],
    ['a dash on bands', refused({ display: 'area', dash: [6, 4] }), 'Invalid chart: series[0].dash must be left out: a bump series of display "area" draws bands, which take no dash'],
    ['a bump series on a linear axis', refused({}, { x: { type: 'band', categories: ['a'] }, y: { type: 'linear' } }), 'Invalid chart: series[0] is a bump series on axes.y, a linear axis, but it needs a rank axis'],
  ])('rejects %s', (_case, spec, message) => {
    expect(laying(spec)).toThrow(message);
  });
});
