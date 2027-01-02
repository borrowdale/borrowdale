import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import type { PlaceSeriesType } from '../src/map-series.js';
import { markSize, type CheckedSizeAxis, type SizedSeriesType } from '../src/size-axis.js';
import { legendTexts, legendTextsOf, legendWords, near, reach, shapes, shapesOf, titles } from './support/layout.js';
import { mapOf, ROW, square } from './support/squares.js';

const sized = (type: PlaceSeriesType, sizes: readonly (number | null)[], extra: object = {}) =>
  ({ type, name: 'Sizes', data: sizes.map((size, i) => ({ longitude: 5 + i, latitude: 5, name: `P${i}`, size })), ...extra });
const drawing = (series: object[], extra: object = {}) => () =>
  layoutMap({ width: 400, height: 400, map: ROW, projection: { type: 'equirectangular' }, fit: 'map', sphere: false, graticule: false, series, ...extra } as unknown as MapSpec);
/** How far the baselines of the texts of a legend lie apart. */
const stepsOf = (layout: ChartLayout) => legendTexts(layout).map(({ top }) => top).map((top, i, tops) => top - (tops[i - 1] ?? top)).slice(1);
/** How high the last mark of a layout is, which is that of its last place. */
const heightOf = (layout: ChartLayout) => { const [, top, , bottom] = reach(shapes(layout).slice(-1)); return bottom - top; };
const axis = (type: SizedSeriesType): CheckedSizeAxis => ({ type, shown: [], title: undefined, format: String, most: 100, largest: 40 });

// One region, without a neighbour to close a seam to.
const BARE = { map: mapOf(square('s', 'Square', [0, 0, 30, 30])), borders: 'none', legend: 'right', style: { roughness: 0 } };
/** What is drawn before the regions: the legend, on a map without borders. */
const legendIn = ({ nodes }: ChartLayout) => nodes.slice(0, nodes.findIndex(({ kind }) => kind === 'mark')).flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : []));
/** How far the marks of the three sizes in a legend reach, which come last in it, each before the line from it to its number. */
const sizesIn = (layout: ChartLayout) => legendIn(layout).slice(-6).filter((_, i) => i % 2 === 0).map((shape) => reach([shape]));
const pie = (values: readonly number[], extra: object = {}) =>
  ({ type: 'pie', name: 'Pies', parts: [{ name: 'P' }, { name: 'Q' }], data: [{ longitude: 7, latitude: 5, name: 'Pie', values }], ...extra });

const PAIRS = { type: 'bivariate', name: 'Pairs', data: [['a', 1, 1]], x: { title: 'X', breaks: [1, 2] }, y: { title: 'Y', breaks: [1, 2] } };

describe('the size of a mark', () => {
  it.each<[type: SizedSeriesType, size: number, extent: number]>([
    ['bubble', 100, 40],
    ['bubble', 25, 20],
    ['bubble', 0, 0],
    ['spike', 100, 40],
    ['spike', 25, 10],
    ['spike', 0, 0],
  ])('of a %s of %d out of 100 is %d of 40 units', (type, size, extent) => {
    expect(markSize(axis(type), size)).toBe(extent);
  });
});

describe('the size axis in the legend', () => {
  it.each<[type: PlaceSeriesType, most: number, numbers: string[]]>([
    ['bubble', 1, ['1', '0.2', '0.05']],
    ['bubble', 3, ['2', '0.5', '0.1']],
    ['bubble', 999, ['500', '100', '20']],
    ['bubble', 1_428_600_000, ['1,000,000,000', '200,000,000', '50,000,000']],
    ['bubble', 0.00004, ['0.00002', '0.000005', '0.000001']],
    ['spike', 1, ['1', '0.5', '0.2']],
    ['spike', 74, ['50', '20', '10']],
  ])('shows a %s at three round sizes up to %d', (type, most, numbers) => {
    expect(legendWords(drawing([sized(type, [most, most / 2])])())).toEqual(numbers);
  });

  it('is headed by its title, and written in its format', () => {
    expect(legendWords(drawing([sized('bubble', [10])], { sizeAxis: { title: 'Visitors', format: { suffix: ' a day' } } })())).toEqual(['Visitors', '10 a day', '2 a day', '0.5 a day']);
  });

  // With no decimals 0.2 would be written as 0, and 0.5 as 1, beside circles of other sizes.
  it.each<[most: number, numbers: string[]]>([
    [8, ['5', '1']],
    [0.6, []],
    [50, ['50', '10', '2']],
  ])('leaves out sizes that its format would write as others, up to %d', (most, numbers) => {
    expect(legendWords(drawing([sized('bubble', [most])], { sizeAxis: { format: { decimals: 0 } } })())).toEqual(numbers);
  });

  it('keeps its numbers a line apart where its marks are too small for them', () => {
    const [underTitle, ...apart] = stepsOf(drawing([sized('bubble', [10])], { sizeAxis: { title: 'Visitors', largest: 4 } })());

    expect(apart).toEqual(near([15, 15], 0));
    expect(underTitle).toBeGreaterThan(14);
  });

  it('stands spikes on one line', () => {
    const feet = sizesIn(drawing([sized('spike', [100])], BARE)()).map(([, , , foot]) => foot);

    expect(feet).toEqual(near([feet[0]!, feet[0]!, feet[0]!], 1));
  });

  it('draws pies by their total inside one another', () => {
    const [outer, inner] = sizesIn(drawing([pie([50, 50], { area: 'total' })], BARE)());

    expect(inner![0] + inner![2]).toBeCloseTo(outer![0] + outer![2], 0);
  });

  it('shows a spike in the middle of the row with its name', () => {
    const layout = drawing([sized('spike', [100]), { type: 'points', name: 'Dots', data: [] }], { ...BARE, legend: 'top' })();
    const [, top, , bottom] = reach(legendIn(layout).slice(0, 1));
    const [words] = legendTextsOf(layout, 'Sizes');

    expect((top + bottom) / 2).toBeCloseTo((words!.top + words!.bottom) / 2, 0);
  });

  // Those by value have the colours of the axis: nothing else would tell of the colour of the others.
  it('names a series beside one of its type that is coloured by value', () => {
    const byValue = { type: 'bubble', name: 'Sizes', data: [{ longitude: 5, latitude: 5, name: 'Here', size: 10, value: 1 }] };

    expect(legendWords(drawing([byValue, sized('bubble', [5], { name: 'Plain' })], { sizeAxis: { title: 'Size' } })())[0]).toBe('Plain');
  });

  // The sizes stand for a series of their own, not for dots, whose colour nothing else would tell of.
  it.each(['bubble', 'spike'] as const)('names a series of dots beside a %s series that is coloured by value', (type) => {
    const byValue = { type, name: 'Sizes', data: [{ longitude: 5, latitude: 5, name: 'Here', size: 10, value: 1 }] };
    const dots = { type: 'points', name: 'Dots', data: [{ longitude: 6, latitude: 5 }] };

    expect(legendWords(drawing([byValue, dots], { sizeAxis: { title: 'Size' } })())[0]).toBe('Dots');
    expect(legendWords(drawing([byValue], { sizeAxis: { title: 'Size' } })())[0]).toBe('Size');
  });

  it('names no series where there is one, and each where there are more', () => {
    expect(legendWords(drawing([sized('spike', [10]), sized('spike', [5], { name: 'More' })])())).toEqual(['Sizes', 'More', '10', '5', '2']);
    expect(legendWords(drawing([sized('spike', [10]), { type: 'regions', name: 'Group', data: ['a'] }])())).toEqual(['Group', 'Sizes', '10', '5', '2']);
    expect(legendWords(drawing([sized('spike', [10]), PAIRS])())).toContain('Sizes');
  });

  it('is left out where asked to, and where nothing has a size', () => {
    expect(legendWords(drawing([sized('bubble', [10])], { legend: 'none' })())).toEqual([]);
    expect(legendWords(drawing([sized('bubble', [0, null])])())).toEqual([]);
    expect(titles(drawing([sized('bubble', [0, null])])())).toEqual(['Ay', 'Bee', 'c']);
  });

  // A quarter of its shorter side for a spike, whose line has some width, and an eighth for a bubble.
  it('makes marks smaller on a small drawing', () => {
    const small = { width: 200, height: 200, legend: 'none' };

    expect(heightOf(drawing([sized('spike', [10], { style: { roughness: 0 } })], small)())).toBeCloseTo(50, 0);
    expect(heightOf(drawing([sized('bubble', [10], { style: { roughness: 0 } })], small)())).toBeCloseTo(25, 0);
  });

  // The parts of the pies add up to 1,000, and the bubble is still the largest mark of a size.
  it('is for series of sizes alone, not for pies of one size beside them', () => {
    const [left, , right] = reach(shapesOf(drawing([sized('bubble', [10]), pie([500, 500])], { ...BARE, sizeAxis: { largest: 40 } })(), 'P0: 10').slice(-1));

    expect(right - left).toBeGreaterThan(39);
  });

  it('is one for all series, whether their largest size is in view or not', () => {
    const far = { longitude: 100, latitude: 5, name: 'Far', size: 5000 };

    expect(legendWords(drawing([sized('bubble', [10]), { ...sized('bubble', []), name: 'More', data: [far] }])()).slice(2)).toEqual(['5,000', '1,000', '200']);
  });
});

describe('a legend of sizes', () => {
  const byValue = { ...sized('bubble', []), data: [{ longitude: 5, latitude: 5, name: 'Here', size: 10, value: 1 }] };
  const right = (layout: ChartLayout) => Math.min(...legendTexts(layout).map(({ left }) => left)) > 200;

  // On a map 400 wide the colours have 192 units there. The title is what makes the difference in the last two.
  it.each<[what: string, colorAxis: object | undefined, isRight: boolean]>([
    ['on the right without colours', undefined, true],
    ['on the right beside a few classes', { scale: 'threshold', breaks: [1, 2] }, true],
    ['at the top beside many classes', { scale: 'threshold', breaks: [100, 200, 300, 400, 500, 600] }, false],
    ['on the right beside a short title', { title: 'Rate' }, true],
    ['at the top beside a long title', { title: 'Share of all people in towns' }, false],
  ])('stands %s by default', (_, colorAxis, isRight) => {
    const colored = colorAxis && { colorAxis: { type: 'linear', ...colorAxis } };
    const series = colorAxis ? byValue : sized('bubble', [10]);

    expect(right(drawing([series], { sizeAxis: { title: 'Size' }, ...colored })())).toBe(isRight);
  });

  // The colours take 259 of the 271 units across, which leaves the title none.
  it('asks no room for a title where there is none', () => {
    const spec = { width: 287, sizeAxis: { title: 'Size' }, colorAxis: { type: 'linear', scale: 'threshold', breaks: [100, 200, 300, 400, 500, 600], title: 'Rate' } };

    expect(drawing([byValue], { ...spec, legend: 'top' })).toThrow('Invalid chart: colorAxis.title does not fit even cut short');
    expect(legendWords(drawing([byValue], { ...spec, legend: 'none' })())).toEqual([]);
  });

  it('stands at the top beside many classes with a square of two values too', () => {
    const inClasses = (breaks: number[]) => ({ sizeAxis: { title: 'Size' }, colorAxis: { type: 'linear', scale: 'threshold', breaks } });

    expect(right(drawing([PAIRS, byValue], inClasses([1, 2]))())).toBe(true);
    expect(right(drawing([PAIRS, byValue], inClasses([100, 200, 300, 400, 500, 600]))())).toBe(false);
  });
});

describe('a size axis', () => {
  it.each([
    ['without a series of sizes', [{ type: 'points', name: 'P', data: [] }], {}, 'sizeAxis needs a series with sizes: bubble, spike, flow, or pie with an area of total'],
    ['with an unknown key', [sized('bubble', [1])], { max: 5 }, 'sizeAxis has an unknown key, "max"'],
    ['with too small a largest mark', [sized('bubble', [1])], { largest: 3 }, 'sizeAxis.largest must be a number from 4 to 400, got 3'],
    ['with a title that is none', [sized('bubble', [1])], { title: 5 }, 'sizeAxis.title must be'],
  ])('is refused %s', (_, series, sizeAxis, problem) => {
    expect(drawing(series, { sizeAxis })).toThrow(`Invalid chart: ${problem}`);
  });

  it.each<[what: string, series: object[], extra: object, problem: string]>([
    ['its title', [sized('bubble', [1])], { width: 14, sizeAxis: { title: 'A long title' } }, 'sizeAxis.title does not fit even cut short'],
    ['its numbers', [sized('bubble', [1_000_000])], { width: 40 }, 'legend needs 77 units of width for the size axis, but 24 are left'],
    ['the name of a series', [sized('bubble', [1]), { type: 'points', name: 'A long name', data: [] }], { width: 14 }, 'series[0].name does not fit even cut short'],
  ])('is refused in a legend without room for %s', (_, series, extra, problem) => {
    expect(drawing(series, { legend: 'top', ...extra })).toThrow(`Invalid chart: ${problem}`);
  });

  it('needs a title where no value is known either', () => {
    expect(drawing([{ ...sized('bubble', []), data: [{ longitude: 5, latitude: 5, name: 'Here', size: 10, value: null }] }])).toThrow('Invalid chart: sizeAxis is missing');
  });

  it('needs a title where a value colours the marks too, for tooltips to name both', () => {
    const valued = { ...sized('bubble', []), data: [{ longitude: 5, latitude: 5, name: 'Here', size: 10, value: 4 }, { longitude: 6, latitude: 5, name: 'There', size: 5, value: null }] };

    expect(drawing([valued])).toThrow('Invalid chart: sizeAxis is missing');
    expect(drawing([valued], { sizeAxis: {} })).toThrow('Invalid chart: sizeAxis.title is missing');
    expect(titles(drawing([valued], { sizeAxis: { title: 'Depth' }, colorAxis: { type: 'linear', title: 'Magnitude' } })()).slice(3))
      .toEqual(['Here: Depth 10, Magnitude 4', 'There: Depth 5, Magnitude no value']);
    expect(titles(drawing([valued], { sizeAxis: { title: 'Depth' } })()).slice(3)).toEqual(['Here: Depth 10, 4', 'There: Depth 5, no value']);
  });
});
