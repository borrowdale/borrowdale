import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import {
  layoutChart,
  type ChartLayout,
  type ChartSpec,
  type ParallelAxes,
  type ParallelBandDimension,
  type ParallelCoordinatesRow,
  type ParallelCoordinatesSeries,
  type ParallelLinearDimension,
  type ParallelLogDimension,
  type ParallelSetsRow,
  type ParallelSetsSeries,
} from '@borrowdale/charts';
import { legendEntries } from '../src/layout.js';
import { PAD } from '../src/frame.js';
import { checkChart } from '../src/validate.js';
import { labelsOutside, laying, overlappingTexts, pathCounts, placedAs, placesOf, pointsOutside, shapesOf, texts, titles, unmarkedSketches } from './support/layout.js';

// A chart without roughness or a legend, so that what is drawn is where it is placed.
const FRAME = { width: 400, height: 300, legend: 'none', style: { roughness: 0 } };
const parallel = (dimensions: unknown[], series: object[], extra: object = {}): ChartSpec =>
  ({ ...FRAME, ...extra, axes: { dimensions }, series }) as ChartSpec;
const coordinates = (name: string, ...rows: object[]) => ({ type: 'parallelCoordinates', name, data: rows });
const sets = (...rows: object[]) => ({ type: 'parallelSets', name: 'S', data: rows });
const band = (name: string, ...categories: string[]) => ({ name, type: 'band', categories });
const linear = (name: string, extra: object = {}) => ({ name, type: 'linear', ...extra });

// Two dimensions, a band and a linear one, and a row on them, so that a refused spec has only the
// fault its case names.
const AB = [band('A', 'a', 'b'), linear('B')];
const ROW = { values: ['a', 1] };
const lines = (...rows: object[]) => parallel(AB, [coordinates('L', ...rows)]);
const PQ = [band('P', 'x', 'y'), band('Q', 'u', 'v')];
const counted = (...rows: object[]) => parallel(PQ, [sets(...rows)]);

// 50,001 rows of 2 values: 100,002 data points.
const MANY_ROWS = Array.from({ length: 50_001 }, () => ({ values: ['x', 'u'] }));
// 29 categories of the first dimension, each with a row: one more than the palette tells apart.
const TWENTY_NINE = Array.from({ length: 29 }, (_, i) => `c${i}`);
const TWENTY_NINE_ROWS = TWENTY_NINE.map((category) => ({ values: [category, 'u'] }));
// 61 categories of one count each: the room between their bars would take the whole axis.
const SIXTY_ONE = Array.from({ length: 61 }, (_, i) => `c${i}`);
const SIXTY_ONE_ROWS = SIXTY_ONE.map((category) => ({ values: ['x', category] }));
// The labels of an axis from 0 to 10 on the chart of `lines`: 0, 2, 4, 6, 8 and 10.
const PLATED_TICKS = 6;
const THIRTEEN = Array.from({ length: 13 }, (_, i) => linear(`D${i}`));
// Two dimensions on a chart so narrow that the second's name is cut to an ellipsis, its category empty so
// that no label of its axis is cut first.
const ELLIPSIS_NAME = parallel([band('A', 'a'), band('Long name', '')], [coordinates('L', { values: ['a', ''] })], { width: 54 });
// Two band dimensions of 50 categories in a large font: every eighth is labelled, and the labels nearest
// the ends, of c0 and c48, are centred within half a line of them.
const FIFTY = Array.from({ length: 50 }, (_, i) => `c${i}`);
const BANDS_AT_ENDS = parallel([band('Origin', ...FIFTY), band('Goal', ...FIFTY)], [coordinates('L', { values: ['c0', 'c49'] })], { fontSize: 24 });
const EVERY_EIGHTH = ['c0', 'c8', 'c16', 'c24', 'c32', 'c40', 'c48'];
// Two names of about 100 characters on an 800-wide chart: each is cut to the room the other leaves.
const LONG_NAMES = parallel([
  linear('Average household income before taxes and transfers, in constant dollars of the year the survey ran'),
  linear('Share of household income spent on housing, utilities and transport, as a percentage of all spending'),
], [coordinates('L', { values: [1, 2] })], { width: 800 });
// A long first name on a chart 157 wide: drawn fitted to the spacing its axes end up at, rather than to the
// room its end was measured with, it would gain a letter and reach into the padding.
const END_NAME = parallel([linear('A long name for a dimension'), linear('B')], [coordinates('L', { values: [1, 2] })], { width: 157 });
// Parallel sets of a thousand rows against one: a wide ribbon and a thin one, and bars of both on each
// dimension.
const THOUSAND_TO_ONE = counted({ values: ['x', 'u'], count: 1000 }, { values: ['y', 'v'], count: 1 });
// A listed tick of the second axis with an empty label, the way to leave one tick unlabelled, and rows
// through it.
const EMPTY_TICK = parallel([linear('A'), linear('B', { ticks: [0, { value: 5, label: '' }, 10] })], [coordinates('L', { values: [0, 5] }, { values: [10, 5] })]);
// An end name of "…" exactly as wide as the room the spacing it leaves gives it, less a gap.
const EXACT_NAME = parallel([band('First', 'a'), band('A', '')], [coordinates('L', { values: ['a', ''] })], { fontSize: 24, width: 71.95, height: 200 });
// A name exactly as wide as the room the spacing it leaves gives it, less a gap, on a chart 263 wide: the
// spacing measured with it whole, rather than cut, is the one its axes stand at.
const WHOLE_NAME = parallel([linear('Average household income'), linear('Share')], [coordinates('L', { values: [1, 2] })], { width: 263, height: 200 });
// Four names in a large font on a chart 368.64 wide: the second is whole only where the spacing is found
// more finely than 8 halvings find it, which would cut it to "Islan…".
const FINE_SPACING = parallel(['Island', 'Island1', 'Body mass (g)2', 'Flipper3'].map((name) => linear(name)), [coordinates('L', { values: [1, 2, 3, 4] })], { fontSize: 24, width: 368.64, height: 200 });
// Names narrower than "…" on axes with no labels, 38 wide: they fit whole.
const NARROW_NAMES = parallel([band('l', ''), band('i', '')], [coordinates('L', { values: ['', ''] })], { width: 38, height: 200 });
// Two dimensions with the same categories in the opposite order, as a before and after.
const BEFORE_AFTER = [band('Before', 'a', 'b'), band('After', 'b', 'a')];
// A continuous dimension ticked every 5 from 0 to 100: 21 ticks, more than its labels keep apart.
const DENSE_TICKS = parallel([band('A', 'a'), linear('B', { min: 0, max: 100, step: 5 })], [coordinates('L', { values: ['a', 50] })]);
// 61 bars on the second dimension of sets, more than their labels keep apart.
const CROWDED_SETS = parallel([band('P', 'x'), band('Q', ...SIXTY_ONE)], [sets(...SIXTY_ONE_ROWS)]);
// A long category of the second dimension of sets, on a chart 130 wide.
const CUT_SET_LABEL = parallel([band('P', 'x'), band('Q', 'A long category name')], [sets({ values: ['x', 'A long category name'] })], { width: 130 });
// One category on each of three dimensions, every row the same.
const ONE_EACH = parallel([band('P', 'x'), band('Q', 'u'), band('R', 's')], [sets({ values: ['x', 'u', 's'], count: 3 })]);
// A category label of the second axis, cut short to the room before its axis.
const CUT_LABEL = parallel([band('A', 'a'), band('B', 'A long category name')], [coordinates('L', { values: ['a', 'A long category name'] })], { width: 140 });
// Rows listed with y's before x's, on three dimensions: the ribbons from Q u to R s share both ends.
const LATER_FIRST = parallel([band('P', 'x', 'y'), band('Q', 'u'), band('R', 's')], [sets({ values: ['y', 'u', 's'] }, { values: ['x', 'u', 's'] })]);
// Rows crossing on three dimensions, which rounds of moving bars would reorder: u's bar stays above v's.
const CROSSED = parallel([band('P', 'x', 'y'), band('Q', 'u', 'v'), band('R', 's', 't')], [sets({ values: ['x', 'v', 's'], count: 10 }, { values: ['y', 'u', 't'], count: 10 })]);
// Counts whose sum in the rows' order is 0.6 and in the categories' order 0.6000000000000001.
const TENTHS = parallel([band('P', 'x', 'y', 'z'), band('Q', 'u')], [sets({ values: ['z', 'u'], count: 0.3 }, { values: ['y', 'u'], count: 0.2 }, { values: ['x', 'u'], count: 0.1 })]);
// 28 categories of the first dimension with rows: as many as the palette tells apart.
const TWENTY_EIGHT = Array.from({ length: 28 }, (_, i) => `c${i}`);
const TWENTY_EIGHT_ROWS = TWENTY_EIGHT.map((category) => ({ values: [category, 'u'] }));
// 49,999 rows of no count, their categories named in 100 characters, and one row that counts: 49,998
// ribbons of no count, and one of count 1 where the counting row repeats the first.
const LONG_FIRST = Array.from({ length: 250 }, (_, i) => `p${i}`.padEnd(100, '_'));
const LONG_SECOND = Array.from({ length: 200 }, (_, i) => `q${i}`.padEnd(100, '_'));
const ZERO_ROWS = Array.from({ length: 49_999 }, (_, i) => ({ values: [LONG_FIRST[i % 250]!, LONG_SECOND[Math.floor(i / 250)]!], count: 0 }));
const UNCOUNTED = parallel([band('P', ...LONG_FIRST), band('Q', ...LONG_SECOND)], [sets(...ZERO_ROWS, { values: [LONG_FIRST[0]!, LONG_SECOND[0]!] })], { width: 3000 });
// The highest point of the outline of the mark titled `title`.
const topOf = (layout: ChartLayout, title: string): number => Math.min(...outlinePoints(layout, title).map(([, y]) => y!));
// The lowest point of the outline of the mark titled `title`.
const bottomOf = (layout: ChartLayout, title: string): number => Math.max(...outlinePoints(layout, title).map(([, y]) => y!));
// Parallel sets whose second category has one row against a thousand, so its bars are short and lie at
// the foot of their axes, in a large font.
const SHORT_END = parallel(PQ, [sets({ values: ['x', 'u'], count: 1000 }, { values: ['y', 'v'], count: 1 })], { fontSize: 24 });
// 50,001 rows of no values in each of two series: every row read counts as one point.
const EMPTY_ROWS = Array.from({ length: 50_001 }, () => ({ values: [] }));
// 13 values: more than a chart can have dimensions.
const THIRTEEN_VALUES = Array.from({ length: 13 }, (_, i) => i);

// The densest charts the README measures: rows of `d` linear dimensions whose values change from row to
// row and dimension to dimension, or with every other value null, so each value is a dot alone; or with
// names of 100 characters, so each row's tooltip is as long as it can be.
const long = (text: string) => text.padEnd(100, '_');
const measured = (rows: number, d: number, gaps: boolean, names: boolean): ChartSpec => ({
  width: 800,
  height: 600,
  legend: 'none',
  axes: { dimensions: Array.from({ length: d }, (_, k) => ({ name: names ? long(`D${k}`) : `D${k}`, type: 'linear' as const })) },
  series: [{
    type: 'parallelCoordinates',
    name: names ? long('L') : 'L',
    data: Array.from({ length: rows }, (_, i) => ({
      ...(names ? { name: long(`r${i}`) } : {}),
      values: Array.from({ length: d }, (_, k) => (gaps && (i + k) % 2 ? null : ((i * 101 + k * 37 + i * k) % 997) + 1)),
    })),
  }],
});
const larger = (spec: ChartSpec): ChartSpec => ({ ...spec, width: 1600, height: 1200 });
const DENSEST = [
  ['50,000 rows of 2 dimensions', measured(50_000, 2, false, false)],
  ['8,333 rows of 12 dimensions', measured(8_333, 12, false, false)],
] as const;
// The README's ribbons of parallel sets: 2 dimensions, the first of 28 categories and the second of 1,000,
// `n` rows of count 1, row i joining the first's category i mod 28 to the second's ⌊i / 28⌋.
const FIRST_28 = Array.from({ length: 28 }, (_, i) => `p${i}`);
const SECOND_1000 = Array.from({ length: 1000 }, (_, i) => `q${i}`);
const inTurn = (n: number, width: number, height: number): ChartSpec => ({
  width,
  height,
  legend: 'none',
  axes: { dimensions: [band('P', ...FIRST_28), band('Q', ...SECOND_1000)] },
  series: [sets(...Array.from({ length: n }, (_, i) => ({ values: [FIRST_28[i % 28]!, SECOND_1000[Math.floor(i / 28)]!] })))],
} as ChartSpec);
// The README's dots: `rows` rows of `d` linear dimensions in 3 series of their own colours, every other
// value null, the rest changing from row to row and dimension to dimension.
const hue = (s: number) => `hsl(${(s * 137) % 360}, 60%, 45%)`;
const dotted = (d: number, rows: number, width: number, height: number): ChartSpec => ({
  width,
  height,
  legend: 'none',
  axes: { dimensions: Array.from({ length: d }, (_, k) => linear(`D${k}`)) },
  series: [0, 1, 2].map((s) => ({
    type: 'parallelCoordinates',
    name: `s${s}`,
    color: hue(s),
    data: Array.from({ length: Math.ceil((rows - s) / 3) }, (_, i) => ({
      values: Array.from({ length: d }, (_, k) => ((i + k) % 2 ? null : (((i * 3 + s) * 101 + k * 37 + (i * 3 + s) * k) % 997) + 1)),
    })),
  })),
} as ChartSpec);
// The README's random rows of parallel sets: `rows` rows over `d` dimensions of `c` categories, each
// category drawn from the sequence x → (1103515245x + 12345) mod 2³¹, started at 7.
const randomRows = (d: number, c: number, rows: number) => {
  let seed = 7;
  const next = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  return Array.from({ length: rows }, () => ({ values: Array.from({ length: d }, () => `c${Math.floor(next() * c)}`) }));
};
const randomSets = (d: number, c: number, rows: number, width: number, height: number, style: object = {}): ChartSpec => ({
  width,
  height,
  legend: 'none',
  style,
  axes: { dimensions: Array.from({ length: d }, (_, k) => band(`D${k}`, ...Array.from({ length: c }, (_, i) => `c${i}`))) },
  series: [sets(...randomRows(d, c, rows))],
} as ChartSpec);
// The README's narrowest charts: `d` band dimensions whose categories are "Alpha" and "Bravo", 400 high, with
// no legend, as lines or as sets.
const ALPHA_BRAVO = (d: number) => Array.from({ length: d }, (_, k) => band(`D${k}`, 'Alpha', 'Bravo'));
const narrowLines = (d: number, width: number): ChartSpec =>
  ({ width, height: 400, legend: 'none', axes: { dimensions: ALPHA_BRAVO(d) }, series: [coordinates('L', { values: Array(d).fill('Alpha') }, { values: Array(d).fill('Bravo') })] }) as ChartSpec;
const narrowSets = (d: number, width: number): ChartSpec =>
  ({ width, height: 400, legend: 'none', axes: { dimensions: ALPHA_BRAVO(d) }, series: [sets({ values: Array(d).fill('Alpha') }, { values: Array(d).fill('Bravo') })] }) as ChartSpec;
const BUDGET = 'Drawing too complex (more than 400000 operations)';
// Every combination of `d` dimensions of 2 categories, each row of count 1.
const combinations = (d: number, width: number, height: number): ChartSpec => ({
  width,
  height,
  legend: 'none',
  axes: { dimensions: Array.from({ length: d }, (_, k) => band(`D${k}`, 'a', 'b')) },
  series: [sets(...Array.from({ length: 2 ** d }, (_, r) => ({ values: Array.from({ length: d }, (_, k) => ((r >> k) & 1 ? 'b' : 'a')) })))],
} as ChartSpec);

// The public types of a parallel chart, as a caller writes one.
const ISLAND: ParallelBandDimension = { name: 'Island', type: 'band', categories: ['Biscoe', 'Dream'] };
const MASS: ParallelLinearDimension = { name: 'Mass (g)', type: 'linear' };
const BILL: ParallelLogDimension = { name: 'Bill (mm)', type: 'log' };
const TYPED_AXES: ParallelAxes = { dimensions: [ISLAND, MASS, BILL] };
const TYPED_ROW: ParallelCoordinatesRow = { name: 'Bird', values: ['Dream', 3800, 39.5] };
const TYPED_LINES: ParallelCoordinatesSeries = { type: 'parallelCoordinates', name: 'Adélie', data: [TYPED_ROW] };
const TYPED_SET: ParallelSetsRow = { values: ['Dream', 'Biscoe'], count: 2 };
const ISLAND_AGAIN: ParallelBandDimension = { ...ISLAND, name: 'Islands again' };
const TYPED_SETS: ParallelSetsSeries = { type: 'parallelSets', name: 'Islands', data: [TYPED_SET] };

// The points the outline of the mark titled `title` passes through, its last path, after any fill.
const outlinePoints = (layout: ChartLayout, title: string): number[][] => {
  const [first] = shapesOf(layout, title);
  const d = first?.kind === 'sketch' ? first.sketch.paths.at(-1)!.d : '';
  return [...d.matchAll(/(?:[ML]|C[^,]*,[^,]*,)\s*(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])]);
};
// How tall the first shape of the mark titled `title` is drawn.
const heightOf = (layout: ChartLayout, title: string): number => {
  const ys = outlinePoints(layout, title).map(([, y]) => y!);
  return Math.max(...ys) - Math.min(...ys);
};
// The outline colour of the first shape of the mark titled `title`.
const strokeOf = (layout: ChartLayout, title: string): string => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths.at(-1)!.stroke : '';
};
// The dash of the outline of the first shape of the mark titled `title`.
const dashOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths.at(-1)!.strokeLineDash : undefined;
};
// The fill of the first path of the first shape of the mark titled `title`.
const fillOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.fill : '';
};
// The white plates drawn under labels.
const whitePlates = (layout: ChartLayout) =>
  unmarkedSketches(layout).filter((node) => node.sketch.paths.some((path) => path.fill === '#ffffff'));
const plates = (layout: ChartLayout) => whitePlates(layout).length;
// The left, right, top and bottom of each white plate.
const plateBoxes = (layout: ChartLayout) => whitePlates(layout).map((node) => {
  const points = [...node.sketch.paths[0]!.d.matchAll(/(-?[\d.]+)[ ,](-?[\d.]+)/g)].map((match) => [Number(match[1]), Number(match[2])]);
  const xs = points.map(([x]) => x!);
  const ys = points.map(([, y]) => y!);
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
});
// The white plate that covers the whole box of the label `text`, if one does.
const plateUnder = (layout: ChartLayout, text: string) => {
  const box = placedAs(layout, text)[0]!.box;
  return plateBoxes(layout).find((plate) =>
    plate.left <= box.x && plate.right >= box.x + box.width && plate.top <= box.y && plate.bottom >= box.y + box.height);
};
// Whether a white plate covers the whole box of the label `text`.
const plated = (layout: ChartLayout, text: string): boolean => plateUnder(layout, text) !== undefined;
const legendOf = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => [entry.name, entry.line]);
const paintOf = (spec: ChartSpec, name: string) => legendEntries(checkChart(spec)).find((entry) => entry.name === name)!.paint.color;

describe('parallel charts: what a spec may say', () => {
  it.each([
    ['no axes', { ...FRAME, series: [coordinates('L', ROW)] }, 'Invalid chart: axes is missing'],
    ['one dimension', parallel([linear('B')], [coordinates('L', { values: [1] })]), 'Invalid chart: axes.dimensions must have 2 to 12 entries, got 1'],
    ['13 dimensions', parallel(THIRTEEN, [coordinates('L')]), 'Invalid chart: axes.dimensions must have 2 to 12 entries, got 13'],
    ['an x axis', { ...FRAME, axes: { x: { type: 'band', categories: ['a'] }, dimensions: AB }, series: [coordinates('L', ROW)] }, 'Invalid chart: axes has an unknown key, "x"'],
    ['dimensions on a cartesian chart', { ...FRAME, axes: { x: { type: 'band', categories: ['a'] }, y: { type: 'linear' }, dimensions: AB }, series: [{ type: 'line', name: 'L', data: [1] }] }, 'Invalid chart: axes has an unknown key, "dimensions"'],
    ['a repeated name', parallel([linear('B'), linear('B')], [coordinates('L', { values: [1, 2] })]), 'Invalid chart: axes.dimensions[1].name repeats "B"'],
    ['a title', parallel([linear('B', { title: 'Bee' }), linear('C')], [coordinates('L')]), 'Invalid chart: axes.dimensions[0].title must be left out: a dimension is titled by its name'],
    ['gridlines', parallel([linear('B', { grid: true }), linear('C')], [coordinates('L')]), 'Invalid chart: axes.dimensions[0] has an unknown key, "grid"'],
    ['a time dimension', parallel([{ name: 'T', type: 'time' }, linear('C')], [coordinates('L')]), 'Invalid chart: axes.dimensions[0].type must be "band", "linear" or "log", got "time"'],
    ['a dimension with no name', parallel([{ type: 'linear' }, linear('C')], [coordinates('L')]), 'Invalid chart: axes.dimensions[0].name is missing'],
    ['a row too short', lines({ values: ['a'] }), 'Invalid chart: series[0].data[0].values has 1 value, but there are 2 dimensions: give one per dimension, in their order'],
    ['a row too long', lines({ values: ['a', 1, 2] }), 'Invalid chart: series[0].data[0].values has 3 values, but there are 2 dimensions: give one per dimension, in their order'],
    ['a value not among the categories', lines({ values: ['c', 1] }), 'Invalid chart: series[0].data[0].values[0] is not a category of axes.dimensions[0], got "c"'],
    ['a number on a band dimension', lines({ values: [0, 1] }), 'Invalid chart: series[0].data[0].values[0] is not a category of axes.dimensions[0], got 0'],
    ['a name on a linear dimension', lines({ values: ['a', 'b'] }), 'Invalid chart: series[0].data[0].values[1] must be a number or null, since axes.dimensions[1] is a linear dimension, got "b"'],
    ['0 on a log dimension', parallel([band('A', 'a'), { name: 'G', type: 'log' }], [coordinates('L', { values: ['a', 0] })]), 'Invalid chart: series[0].data[0].values[1] must be a number from 1e-20 to 1e15 on a log axis, got 0'],
    ['a value of no kind', lines({ values: ['a', true] }), 'Invalid chart: series[0].data[0].values[1] must be a number, a category name or null, got true'],
    ['a row key it does not take', lines({ values: ['a', 1], label: 'x' }), 'Invalid chart: series[0].data[0] has an unknown key, "label"'],
    ['data labels', parallel(AB, [{ ...coordinates('L', ROW), dataLabels: true }]), 'Invalid chart: series[0] has an unknown key, "dataLabels"'],
    ['annotations', parallel(AB, [coordinates('L', ROW)], { annotations: [] }), 'Invalid chart: annotations needs a Cartesian chart'],
    ['a colour axis', parallel(AB, [coordinates('L', ROW)], { colorAxis: {} }), 'Invalid chart: colorAxis needs a series coloured by value'],
    ['sets beside lines', parallel(PQ, [coordinates('L', { values: ['x', 'u'] }), sets({ values: ['x', 'u'] })]), 'Invalid chart: series[1] is a parallelSets series, which cannot share a chart with series[0], a parallelCoordinates series'],
    ['two sets series', parallel(PQ, [sets({ values: ['x', 'u'] }), { ...sets({ values: ['x', 'u'] }), name: 'T' }]), 'Invalid chart: series of parallel sets must be one parallelSets series, got 2'],
    ['sets on a linear dimension', parallel([band('P', 'x'), linear('B')], [sets({ values: ['x', 'u'] })]), 'Invalid chart: axes.dimensions[1].type is "linear", but parallel sets need band dimensions only: each row has a category in every dimension'],
    ['a set with no category', counted({ values: ['x', null] }), 'Invalid chart: series[0].data[0].values[1] must be a category name: a row of parallel sets has a category in every dimension, got null'],
    ['a set of the wrong length', counted({ values: ['x'] }), 'Invalid chart: series[0].data[0].values has 1 value, but there are 2 dimensions: give one per dimension, in their order'],
    ['a negative count', counted({ values: ['x', 'u'], count: -1 }), 'Invalid chart: series[0].data[0].count must be a number from 0 to 1e15, got -1'],
    ['counts adding up to 0', counted({ values: ['x', 'u'], count: 0 }), 'Invalid chart: series[0].data has counts adding up to 0, so nothing can be drawn: at least one must be above 0'],
    ['no sets', counted(), 'Invalid chart: series[0].data has no rows, so nothing can be drawn: parallel sets need at least one'],
    ['a value past a dimension\'s max', parallel([linear('F', { max: 200 }), linear('B')], [coordinates('L', { values: [231, 1] })]), 'Invalid chart: axes.dimensions[0].max is 200, but the data reach 231'],
    ['counts adding up to too little', counted({ values: ['x', 'u'], count: 5e-324 }), 'Invalid chart: series[0].data has counts adding up to 5e-324, too little to draw: they must add up to at least 1e-300'],
    ['counts adding up to too much', counted({ values: ['x', 'u'], count: 1e15 }, { values: ['y', 'v'], count: 1e15 }), 'Invalid chart: series[0].data has counts adding up to 2000000000000000, more than 1e15'],
    ['a colour on sets', parallel(PQ, [{ ...sets({ values: ['x', 'u'] }), color: 'red' }]), 'Invalid chart: series[0].color must be left out: parallel sets colour each ribbon by its category of the first dimension'],
    ['29 first categories with rows', parallel([band('P', ...TWENTY_NINE), band('Q', 'u')], [sets(...TWENTY_NINE_ROWS)]), 'Invalid chart: axes.dimensions[0].categories has 29 categories with rows, but parallel sets colour each by the palette, which tells only 28 apart'],
    ['more than 100,000 values', parallel(PQ, [sets(...MANY_ROWS)]), 'Invalid chart: series hold at least 100002 data points in all, more than 100000'],
    ['more than 100,000 values of lines', parallel(PQ, [coordinates('L', ...MANY_ROWS)]), 'Invalid chart: series hold at least 100002 data points in all, more than 100000'],
    ['more than 100,000 rows of no values', parallel(PQ, [coordinates('L', ...EMPTY_ROWS), coordinates('M', ...EMPTY_ROWS)]), 'Invalid chart: series hold at least 100001 data points in all, more than 100000'],
    ['a row of no values', lines({ values: [] }), 'Invalid chart: series[0].data[0].values has 0 values, but there are 2 dimensions: give one per dimension, in their order'],
    ['a row of more values than a chart has dimensions', lines({ values: THIRTEEN_VALUES }), 'Invalid chart: series[0].data[0].values has 13 values, but there are 2 dimensions: give one per dimension, in their order'],
    ['a plot too short', { ...lines(ROW), height: 30 }, 'Invalid chart: a 400 × 30 chart leaves no room for the plot after its title, legend and labels'],
    ['a dimension that is not an object', parallel([null, linear('B')], [coordinates('L', ROW)]), 'Invalid chart: axes.dimensions[0] must be an object, got null'],
    ['a value named as an inherited property', lines({ values: ['toString', 1] }), 'Invalid chart: series[0].data[0].values[0] is not a category of axes.dimensions[0], got "toString"'],
    ['a set named as the prototype', counted({ values: ['__proto__', 'u'] }), 'Invalid chart: series[0].data[0].values[0] is not a category of axes.dimensions[0], got "__proto__"'],
    ['a first axis whose labels leave no room', parallel([band('A', 'W'.repeat(100)), linear('B')], [coordinates('L', { values: ['W'.repeat(100), 1] })]), 'Invalid chart: a 400 × 300 chart leaves no room for the plot after its title, legend and labels'],
    ['a category label that does not fit, after an empty one', parallel([band('A', 'a'), band('B', '', 'W'.repeat(40))], [coordinates('L', { values: ['a', ''] })], { width: 50 }), 'Invalid chart: axes.dimensions[1].categories[1] does not fit even cut short'],
    ['a tick label that does not fit, after an empty one', parallel([band('A', 'a'), linear('B', { ticks: [{ value: 0, label: '' }, { value: 5, label: 'W'.repeat(15) }, { value: 10, label: '' }] })], [coordinates('L', { values: ['a', 1] })], { width: 40 }), 'Invalid chart: axes.dimensions[1].ticks[1] does not fit even cut short'],
    ['a name that does not fit even as "…"', parallel([band('Alpha', ''), band('Beta', '')], [coordinates('L', { values: ['', ''] })], { width: 40 }), 'Invalid chart: axes.dimensions[0].name does not fit even cut short: there are 2 units for it'],
    ['a dimension name of 101 characters', parallel([band('n'.repeat(101), 'a', 'b'), linear('B')], [coordinates('L', ROW)]), 'Invalid chart: axes.dimensions[0].name must be a string of at most 100 characters, got a string of 101 characters'],
    ['a dimension name of two lines', parallel([band('a\nb', 'a', 'b'), linear('B')], [coordinates('L', ROW)]), 'Invalid chart: axes.dimensions[0].name is not valid: Text must be a single line'],
    ['a row name of 101 characters', lines({ name: 'n'.repeat(101), values: ['a', 1] }), 'Invalid chart: series[0].data[0].name must be a string of at most 100 characters, got a string of 101 characters'],
    ['a row name of two lines', lines({ name: 'a\nb', values: ['a', 1] }), 'Invalid chart: series[0].data[0].name is not valid: Text must be a single line'],
    ['a value past 1e15', lines({ values: ['a', 2e15] }), 'Invalid chart: series[0].data[0].values[1] must be a number from -1e15 to 1e15 or a category name or null, got 2000000000000000'],
    ['a bar label that does not fit, after a category of no rows', parallel([band('P', 'x'), band('Q', 'u', 'W'.repeat(15))], [sets({ values: ['x', 'u'], count: 0 }, { values: ['x', 'W'.repeat(15)] })], { width: 60 }), 'Invalid chart: axes.dimensions[1].categories[1] does not fit even cut short'],
  ])('refuses %s', (_, spec, message) => {
    expect(laying(spec)).toThrow(message);
  });
});

describe('parallel coordinates', () => {
  // A value alone between nulls is a dot, filled and outlined, and its tooltip says "no value".
  it('draws a value alone as a dot', () => {
    expect(pathCounts(layoutChart(lines({ values: ['a', null] }, { values: [null, 2] })), 'L, Row 1: A a, B no value')).toEqual([2]);
  });

  // A null breaks the line: each run of values is a line, one outline, and a value alone a dot.
  it('breaks a line at a null', () => {
    const layout = layoutChart(parallel([band('A', 'a'), linear('B'), linear('C'), linear('D')], [coordinates('L', { values: ['a', 1, null, 4] }, { values: ['a', 2, 3, 5] })]));

    expect(pathCounts(layout, 'L, Row 1: A a, B 1, C no value, D 4')).toEqual([1, 2]);
  });

  it('names a row in its tooltip, and every value with its dimension', () => {
    expect(titles(layoutChart(lines({ name: 'Bird', values: ['b', 1.5] }, { values: ['a', 2] })))).toEqual(['L, Bird: A b, B 1.5', 'L, Row 2: A a, B 2']);
  });

  // Rows of series drawn in order, and the rows of each series in order.
  it('draws the series in order, each one\'s rows in order', () => {
    const layout = layoutChart(parallel(AB, [coordinates('L', ROW, { values: ['b', 2] }), coordinates('M', { values: ['a', 3] })]));

    expect(titles(layout)).toEqual(['L, Row 1: A a, B 1', 'L, Row 2: A b, B 2', 'M, Row 1: A a, B 3']);
  });

  it('places the first category of a band dimension at the top', () => {
    const layout = layoutChart(lines({ values: ['a', 1] }, { values: ['b', 1] }));

    expect(outlinePoints(layout, 'L, Row 1: A a, B 1')[0]![1]).toBeLessThan(outlinePoints(layout, 'L, Row 2: A b, B 1')[0]![1]!);
  });

  // 10 lies halfway between 1 and 100 on a log dimension.
  it('spaces a log dimension by the logarithms of its values', () => {
    const layout = layoutChart(parallel([{ name: 'G', type: 'log' }, linear('B')], [coordinates('L', { values: [1, 0] }, { values: [100, 0] }, { values: [10, 0] })]));
    const [one, hundred, ten] = [outlinePoints(layout, 'L, Row 1: G 1, B 0'), outlinePoints(layout, 'L, Row 2: G 100, B 0'), outlinePoints(layout, 'L, Row 3: G 10, B 0')];

    expect(ten[0]![1]).toBeCloseTo((one[0]![1]! + hundred[0]![1]!) / 2, 1);
  });

  // Flipper lengths of 172 to 231 mm reach 160 to 240, not down to 0.
  it('rounds a linear dimension out from its values, without reaching 0', () => {
    const layout = layoutChart(parallel([linear('F'), linear('B')], [coordinates('L', { values: [172, 1] }, { values: [231, 2] })]));

    expect(texts(layout)).toEqual(expect.arrayContaining(['160', '240']));
    expect(texts(layout)).not.toContain('0');
  });

  it('fixes a linear dimension at its min and max', () => {
    expect(texts(layoutChart(parallel([linear('F', { min: 0, max: 300 }), linear('B')], [coordinates('L', { values: [172, 1] }, { values: [231, 2] })])))).toEqual(expect.arrayContaining(['0', '300']));
  });

  it('draws a dimension with only nulls from 0 to 1', () => {
    expect(texts(layoutChart(lines({ values: ['a', null] })))).toEqual(expect.arrayContaining(['0.0', '1.0']));
  });

  it('writes a value in its dimension\'s format', () => {
    expect(titles(layoutChart(parallel([band('A', 'a'), linear('B', { format: { suffix: ' kg' } })], [coordinates('L', { values: ['a', 2] })])))).toEqual(['L, Row 1: A a, B 2 kg']);
  });

  it('draws a series\' rows in its own colour, and the others\' in their paints', () => {
    const spec = parallel(AB, [{ ...coordinates('L', ROW), color: '#123456' }, coordinates('M', { values: ['b', 2] })]);
    const layout = layoutChart(spec);

    expect(strokeOf(layout, 'L, Row 1: A a, B 1')).toBe('#123456');
    expect(strokeOf(layout, 'M, Row 1: A b, B 2')).toBe(paintOf(spec, 'M'));
  });

  // A dash tells series apart where colours run out: it reaches the rows and the legend line.
  it('dashes a series\' rows and its legend line by its style', () => {
    const spec = parallel(AB, [{ ...coordinates('L', ROW), style: { strokeLineDash: [4, 2] } }, coordinates('M', { values: ['b', 2] })]);

    expect(dashOf(layoutChart(spec), 'L, Row 1: A a, B 1')).toEqual([4, 2]);
    expect(legendEntries(checkChart(spec))[0]!.style).toEqual({ strokeLineDash: [4, 2] });
  });

  it('draws charts of both kinds written with the public types', () => {
    expect(titles(layoutChart({ ...FRAME, axes: TYPED_AXES, series: [TYPED_LINES] } as ChartSpec))).toEqual(['Adélie, Bird: Island Dream, Mass (g) 3,800, Bill (mm) 39.5']);
    expect(titles(layoutChart({ ...FRAME, axes: { dimensions: [ISLAND, ISLAND_AGAIN] }, series: [TYPED_SETS] } as ChartSpec))).toContain('Island Dream → Islands again Biscoe: 2');
  });

  it('shows each series in the legend by a line', () => {
    expect(legendOf(parallel(AB, [coordinates('L', ROW), coordinates('M', ROW)]))).toEqual([['L', true], ['M', true]]);
  });

  // The first axis' labels have room of their own; the second's lie where lines run.
  it('draws a white plate under each label of the axes after the first', () => {
    expect(plates(layoutChart(lines({ values: ['a', 0] }, { values: ['b', 10] })))).toBe(PLATED_TICKS);
  });

  it('cuts a name too long for the room between axes short', () => {
    expect(texts(layoutChart(parallel([linear('A long name for a dimension'), linear('B')], [coordinates('L', { values: [1, 2] })], { width: 160 })))).toContain('A long name f…');
  });

  // A band dimension's labels nearest the ends of its axis are centred within half a line of them, so
  // half a line is kept past both ends: they stay on the chart, clear of the names above.
  it('keeps the labels nearest the ends of a band dimension on the chart, clear of the names', () => {
    const layout = layoutChart(BANDS_AT_ENDS);

    expect(labelsOutside(layout)).toBe(0);
    expect(overlappingTexts(layout)).toEqual([]);
  });

  // Labels along an axis keep a line and half a gap apart, as on a cartesian side axis.
  it('labels as many categories of a crowded band dimension as keep apart', () => {
    expect(texts(layoutChart(BANDS_AT_ENDS))).toEqual([...EVERY_EIGHTH, ...EVERY_EIGHTH, 'Origin', 'Goal']);
  });

  it('runs a log dimension with no values from 1 to 10', () => {
    expect(texts(layoutChart(parallel([band('A', 'a'), { name: 'G', type: 'log' }], [coordinates('L', { values: ['a', null] })])))).toEqual(['a', '1', '2', '5', '10', 'A', 'G']);
  });

  // An empty label draws nothing, so nothing is hidden under a plate where the rows pass.
  it('draws no plate for an empty tick label', () => {
    expect(plates(layoutChart(EMPTY_TICK))).toBe(2);
  });

  it('draws a name exactly as wide as the room it leaves itself', () => {
    expect(texts(layoutChart(EXACT_NAME))).toEqual(['a', '…', 'A']);
  });

  it('draws a name whole where it is exactly as wide as its room', () => {
    const layout = layoutChart(WHOLE_NAME);

    expect(texts(layout)).toContain('Average household income');
    expect(labelsOutside(layout)).toBe(0);
  });

  it('finds the spacing finely enough to keep a name whole that only just fits', () => {
    expect(texts(layoutChart(FINE_SPACING))).toContain('Island1');
  });

  it('draws names narrower than "…" whole where they fit', () => {
    expect(texts(layoutChart(NARROW_NAMES))).toEqual(['l', 'i']);
  });

  // Each value is placed among its own dimension's categories.
  it('places a row by each dimension\'s own categories', () => {
    expect(titles(layoutChart(parallel(BEFORE_AFTER, [coordinates('L', { name: 'r', values: ['a', 'a'] })])))).toEqual(['L, r: Before a, After a']);
  });

  it('labels as many ticks of a densely ticked dimension as keep apart', () => {
    const layout = layoutChart(DENSE_TICKS);

    expect(texts(layout)).toEqual(['a', '0', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100', 'A', 'B']);
    expect(overlappingTexts(layout)).toEqual([]);
  });

  // A cut label's plate is as wide as the label drawn, clear of the first axis at x 25.91.
  it('draws the plate of a cut label as wide as the label drawn', () => {
    expect(plateUnder(layoutChart(CUT_LABEL), 'A long categ…')!.left).toBeCloseTo(32.64, 2);
  });

  // The axes stand as far apart as the names, cut short to that spacing less a gap, let them.
  it('cuts long names to the room between axes that they leave', () => {
    expect(texts(layoutChart(LONG_NAMES))).toEqual(expect.arrayContaining([
      'Average household income before taxes and transfers, in consta…',
      'Share of household income spent on housing, utilities and transp…',
    ]));
  });

  // Each name is centred on its axis: the first axis stands in by half its name as drawn, the last at the
  // plot's right edge less half of "B".
  it('draws an end name as wide as the room its end was measured with', () => {
    const layout = layoutChart(END_NAME);

    expect(texts(layout)).toContain('A long name…');
    expect(labelsOutside(layout)).toBe(0);
    expect(placesOf(layout, 'A long name…')).toEqual([[46.36, 8]]);
    expect(placesOf(layout, 'B')).toEqual([[144.44, 8]]);
  });

  // The room before the second axis, less its tick and a gap either side.
  it('cuts a label of an axis after the first short to the room before it', () => {
    expect(texts(layoutChart(CUT_LABEL))).toContain('A long categ…');
  });

  // The last axis keeps half of what its name is drawn as, an ellipsis included, so the name stays on the chart.
  it('keeps a name cut short to an ellipsis on the chart', () => {
    const layout = layoutChart(ELLIPSIS_NAME);

    expect(texts(layout)).toContain('…');
    expect(labelsOutside(layout)).toBe(0);
  });

  // A tick label of the second axis is the first thing with no room, as on an axis of x and y.
  it('refuses a chart too narrow for even a label cut short', () => {
    expect(laying(parallel([linear('A'), linear('B'), linear('C'), linear('D')], [coordinates('L', { values: [1, 2, 3, 4] })], { width: 60 }))).toThrow('Invalid chart: axes.dimensions[1] does not fit even cut short: there are 0 units for it');
  });
});

describe('parallel sets', () => {
  it('draws each bar as tall as its count, on every dimension alike', () => {
    const layout = layoutChart(counted({ values: ['x', 'u'] }, { values: ['y', 'v'], count: 3 }));

    expect(heightOf(layout, 'P x: 1')).toBeGreaterThan(0);
    expect(heightOf(layout, 'P y: 3')).toBeCloseTo(3 * heightOf(layout, 'P x: 1'), 1);
    expect(heightOf(layout, 'Q v: 3')).toBeCloseTo(heightOf(layout, 'P y: 3'), 1);
  });

  // Ribbons leaving x stack in Q's order, u above v; ribbons reaching u stack in P's order, x above y.
  it('stacks a bar\'s ribbons in the order of the categories at their other ends', () => {
    const layout = layoutChart(counted({ values: ['x', 'v'] }, { values: ['y', 'u'] }, { values: ['x', 'u'] }));

    expect(outlinePoints(layout, 'P x → Q u: 1')[0]![1]).toBeLessThan(outlinePoints(layout, 'P x → Q v: 1')[0]![1]!);
    expect(outlinePoints(layout, 'P x → Q u: 1')[1]![1]).toBeLessThan(outlinePoints(layout, 'P y → Q u: 1')[1]![1]!);
  });

  // The sankey layout stacks ribbons sharing both ends in the order they are made, which is the first
  // dimension's order, not the rows'.
  it('stacks ribbons that share both ends in the first dimension\'s order', () => {
    const layout = layoutChart(LATER_FIRST);

    expect(outlinePoints(layout, 'Q u → R s (P x): 1')[0]![1]).toBeLessThan(outlinePoints(layout, 'Q u → R s (P y): 1')[0]![1]!);
  });

  it('keeps each dimension\'s bars in its category order, however its ribbons cross', () => {
    const layout = layoutChart(CROSSED);

    expect(topOf(layout, 'Q u: 10')).toBeLessThan(topOf(layout, 'Q v: 10'));
  });

  // Between Q and R the rows of x and of y run as two ribbons, each in its first category's colour.
  it('splits ribbons by their category of the first dimension, and colours them by it', () => {
    const spec = parallel([band('P', 'x', 'y'), band('Q', 'u'), band('R', 's')], [sets({ values: ['x', 'u', 's'] }, { values: ['y', 'u', 's'] })]);
    const layout = layoutChart(spec);

    expect(strokeOf(layout, 'Q u → R s (P x): 1')).toBe(paintOf(spec, 'x'));
    expect(strokeOf(layout, 'Q u → R s (P y): 1')).toBe(paintOf(spec, 'y'));
  });

  it('draws a ribbon of no count as its tooltip alone, and no bar for a category of no count', () => {
    const layout = layoutChart(counted({ values: ['x', 'u'] }, { values: ['y', 'v'], count: 0 }));

    expect(shapesOf(layout, 'P y → Q v: 0')).toEqual([]);
    expect(titles(layout)).not.toContain('P y: 0');
  });

  // With no roughness: a ribbon and a first bar are a hatching and an outline, a later bar a pale fill
  // and an outline, so the whole of each bar takes the pointer.
  it('hatches its ribbons and first bars, and fills the others pale', () => {
    const layout = layoutChart(counted({ values: ['x', 'u'] }, { values: ['y', 'v'] }));

    expect(pathCounts(layout, 'P x → Q u: 1')).toEqual([2]);
    expect(pathCounts(layout, 'P x: 1')).toEqual([2]);
    expect(fillOf(layout, 'Q u: 1')).toBe('#f0f0f0');
  });

  // The legend is drawn before the plot, and its entries name the categories by their places.
  it('names a category\'s place when its legend entry does not fit', () => {
    expect(laying(parallel(PQ, [sets({ values: ['x', 'u'] }, { values: ['y', 'v'] })], { width: 40, legend: 'right' }))).toThrow('Invalid chart: axes.dimensions[0].categories[0] does not fit even cut short: there are 0 units for it');
  });

  it('writes a bar\'s count as its rows add up, in their order', () => {
    expect(titles(layoutChart(TENTHS))).toContain('Q u: 0.6');
  });

  it('draws 28 categories of the first dimension with rows, as many as the palette tells apart', () => {
    expect(laying(parallel([band('P', ...TWENTY_EIGHT), band('Q', 'u')], [sets(...TWENTY_EIGHT_ROWS)], { width: 800, height: 600 }))).not.toThrow();
  });

  // Ribbons of no count are not data points; their tooltips still count towards the limit on text.
  it('stops ribbons of no count at the limit on tooltip text', () => {
    expect(laying(UNCOUNTED)).toThrow('Drawing too complex (more than 8000000 characters of labels and tooltips)');
  });

  it('centres a bar\'s label on its bar', () => {
    const layout = layoutChart(THOUSAND_TO_ONE);

    expect(placesOf(layout, 'u')[0]![1]).toBeCloseTo((topOf(layout, 'Q u: 1,000') + bottomOf(layout, 'Q u: 1,000')) / 2, 9);
  });

  // The room between bars is a sankey's: 8 units where the axis has room for it.
  it('keeps 8 units between the bars of a dimension', () => {
    const layout = layoutChart(THOUSAND_TO_ONE);

    expect(topOf(layout, 'Q v: 1') - bottomOf(layout, 'Q u: 1,000')).toBeCloseTo(8, 9);
  });

  it('labels as many bars of a crowded dimension as keep apart', () => {
    expect(overlappingTexts(layoutChart(CROWDED_SETS))).toEqual([]);
  });

  it('keeps the bars and ribbons inside the chart\'s padding', () => {
    expect(pointsOutside(layoutChart(THOUSAND_TO_ONE), PAD)).toBe(0);
  });

  it('places a set by each dimension\'s own categories', () => {
    const layout = layoutChart(parallel(BEFORE_AFTER, [sets({ values: ['a', 'a'], count: 3 }, { values: ['b', 'b'], count: 1 })]));

    expect(titles(layout)).toContain('Before a → After a: 3');
    expect(titles(layout)).toContain('After a: 3');
  });

  // The room before the second axis, less half a bar and a gap either side.
  it('cuts a set\'s label short to the room before its axis', () => {
    expect(texts(layoutChart(CUT_SET_LABEL))).toContain('A long ca…');
  });

  // A ribbon too thin to hatch is outlined in its colour instead, so it still shows.
  it('outlines a ribbon too thin to hatch', () => {
    const layout = layoutChart(THOUSAND_TO_ONE);

    expect(pathCounts(layout, 'P y → Q v: 1')).toEqual([1]);
    expect(fillOf(layout, 'P y → Q v: 1')).toBe('none');
    expect(strokeOf(layout, 'P y → Q v: 1')).toBe(paintOf(THOUSAND_TO_ONE, 'y'));
  });

  it('draws a white plate under the whole of each label after the first axis', () => {
    const layout = layoutChart(THOUSAND_TO_ONE);

    expect(plated(layout, 'u')).toBe(true);
    expect(plated(layout, 'v')).toBe(true);
  });

  it('draws a chart of one category per dimension as one ribbon per gap', () => {
    expect(titles(layoutChart(ONE_EACH))).toEqual(['P x → Q u: 3', 'Q u → R s (P x): 3', 'P x: 3', 'Q u: 3', 'R s: 3']);
  });

  it('writes a fractional count in full', () => {
    expect(titles(layoutChart(counted({ values: ['x', 'u'], count: 0.125 })))).toEqual(['P x → Q u: 0.125', 'P x: 0.125', 'Q u: 0.125']);
  });

  it('lists the first dimension\'s categories with rows in the legend, in its order', () => {
    expect(legendOf(parallel([band('P', 'x', 'y', 'z'), band('Q', 'u')], [sets({ values: ['z', 'u'] }, { values: ['y', 'u'], count: 0 }, { values: ['x', 'u'] })]))).toEqual([['x', false], ['z', false]]);
  });

  it('draws every bar where the room between them would take the whole axis', () => {
    const layout = layoutChart(CROWDED_SETS);

    expect(titles(layout)).toContain('Q c60: 1');
    expect(heightOf(layout, 'Q c60: 1')).toBeGreaterThan(0);
  });

  // A label is centred on its bar: a short bar at an end of the axis keeps its label on the chart.
  it('keeps the label of a short bar at an end of an axis inside the chart', () => {
    expect(labelsOutside(layoutChart(SHORT_END))).toBe(0);
  });

  // Plates are the page behind the labels: the chart's fill does not reach them.
  it('keeps the plates under the labels after the first dimension white, whatever the chart\'s fill', () => {
    expect(plates(layoutChart(counted({ values: ['x', 'u'] }, { values: ['y', 'v'] })))).toBe(2);
    expect(plates(layoutChart(parallel(PQ, [sets({ values: ['x', 'u'] }, { values: ['y', 'v'] })], { style: { roughness: 0, fill: '#ff0000' } })))).toBe(2);
  });
});

describe('parallel charts: the README\'s measured limits', () => {
  it.each(DENSEST)('draws %s on an 800 × 600 chart', (_, spec) => {
    expect(laying(spec)).not.toThrow();
  });

  it.each(DENSEST)('draws %s on a 1600 × 1200 chart', (_, spec) => {
    expect(laying(larger(spec))).not.toThrow();
  });

  it('stops 8,333 rows of 12 dimensions, every other value a dot, at the drawing budget', () => {
    expect(laying(measured(8_333, 12, true, false))).toThrow('Drawing too complex (more than 400000 operations)');
  });

  it('stops 8,333 rows of 12 dimensions with names of 100 characters at the limit on tooltip text', () => {
    expect(laying(measured(8_333, 12, false, true))).toThrow('Drawing too complex (more than 8000000 characters of labels and tooltips)');
  });

  it.each([
    ['800 × 600', 800, 600],
    ['1600 × 1200', 1600, 1200],
    ['3000 × 2000', 3000, 2000],
  ])('draws every combination of 12 dimensions of 2 categories at %s', (_, width, height) => {
    expect(laying(combinations(12, width, height))).not.toThrow();
  });

  it.each([
    ['800 × 600', 800, 600, 631, 632],
    ['1600 × 1200', 1600, 1200, 102, 103],
  ])('draws ribbons taken in turn up to the README\'s first failure at %s', (_, width, height, draws, stops) => {
    expect(laying(inTurn(draws, width, height))).not.toThrow();
    expect(laying(inTurn(stops, width, height))).toThrow(BUDGET);
  });

  it.each([
    ['800 × 600', 800, 600, 873, 874],
    ['1600 × 1200', 1600, 1200, 870, 871],
  ])('draws rows of 12 dimensions of dots up to the README\'s count at %s', (_, width, height, draws, stops) => {
    expect(laying(dotted(12, draws, width, height))).not.toThrow();
    expect(laying(dotted(12, stops, width, height))).toThrow(BUDGET);
  });

  it.each([
    ['lines on 2 dimensions', narrowLines, 2, 95],
    ['lines on 12 dimensions', narrowLines, 12, 352],
    ['sets on 2 dimensions', narrowSets, 2, 103],
    ['sets on 12 dimensions', narrowSets, 12, 430],
  ])('draws %s no narrower than the README\'s width', (_, make, d, width) => {
    expect(laying(make(d, width))).not.toThrow();
    expect(laying(make(d, width - 1))).toThrow('does not fit even cut short');
  });

  it.each([
    ['3 dimensions of 10 categories, 1,000 rows, at 800 × 600', 3, 10, 1000, 800, 600],
    ['2 dimensions of 10 categories, 1,000 rows, at 1600 × 1200', 2, 10, 1000, 1600, 1200],
  ])('stops random rows on %s at the budget, and draws them in solid fill', (_, d, c, rows, width, height) => {
    expect(laying(randomSets(d, c, rows, width, height))).toThrow(BUDGET);
    expect(laying(randomSets(d, c, rows, width, height, { fillStyle: 'solid' }))).not.toThrow();
  });

  it.each([
    ['800 × 600', 800, 600],
    ['1600 × 1200', 1600, 1200],
  ])('draws 500 random rows on 4 dimensions of 4 categories at %s', (_, width, height) => {
    expect(laying(randomSets(4, 4, 500, width, height))).not.toThrow();
  });

  it('draws every combination of 8 dimensions of 2 categories at 10,000 × 10,000, and stops 10 at the budget', () => {
    expect(laying(combinations(8, 10_000, 10_000))).not.toThrow();
    expect(laying(combinations(10, 10_000, 10_000))).toThrow('Drawing too complex (more than 400000 operations)');
  });
});
