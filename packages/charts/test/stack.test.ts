import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec, type StackBaseline } from '@borrowdale/charts';
import { stackSpans, type Span } from '../src/stack.js';
import { shapesOf } from './support/layout.js';

type Layers = readonly (readonly (number | null)[])[];
/** The spans of layers that stack in one group on `baseline`, in layer order. */
function stacked(layers: Layers, baseline: StackBaseline): (Span[] | undefined)[] {
  const entries = layers.map((data) => ({ data }));
  const spans = stackSpans(entries, () => 'one', () => false, () => baseline);
  return entries.map((entry) => spans.get(entry));
}
/** Four layers over five categories: awkward decimals, a layer of zeros, and a missing value in the third. */
const MIXED: Layers = [
  [3.7, 1.2, 8.05, 0.3, 6.6],
  [0, 0, 0, 0, 0],
  [2.25, null, 4.4, 9.1, 1.5],
  [5.5, 7.75, 0.6, 2.2, 3.3],
];
/** Two layers whose values add up to 0 at the middle category, a zero and a missing one. */
const ZERO_SUM: Layers = [
  [1, 0, 2.5],
  [2, null, 0.5],
];
/** Three layers whose first is missing at the first category. */
const FIRST_MISSING: Layers = [
  [null, 2.5, 3.1, 0.7],
  [1.9, 4.2, 0.25, 6],
  [3.3, 1.1, 5.05, 2.2],
];
// d3-shape 3.2.1's own output for the same layers, from its dist/d3-shape.js with stackOrderNone, a
// missing value given as undefined (NaN in d3) and written here as null.
const D3_MIXED_SILHOUETTE = [
  [[-5.725, -2.0249999999999995], [-4.475, -3.2749999999999995], [-6.525, 1.5250000000000004], [-5.800000000000001, -5.500000000000001], [-5.699999999999999, 0.9000000000000004]],
  [[-2.0249999999999995, -2.0249999999999995], [-3.2749999999999995, -3.2749999999999995], [1.5250000000000004, 1.5250000000000004], [-5.500000000000001, -5.500000000000001], [0.9000000000000004, 0.9000000000000004]],
  [[-2.0249999999999995, 0.22500000000000053], null, [1.5250000000000004, 5.925000000000001], [-5.500000000000001, 3.5999999999999988], [0.9000000000000004, 2.4000000000000004]],
  [[0.22500000000000053, 5.7250000000000005], [-3.2749999999999995, 4.4750000000000005], [5.925000000000001, 6.525], [3.5999999999999988, 5.799999999999999], [2.4000000000000004, 5.7]],
];
const D3_MIXED_WIGGLE = [
  [[0, 3.7], [3.306564245810056, 4.506564245810056], [-2.210389777178451, 5.83961022282155], [2.552756774545687, 2.852756774545687], [0.6172304587562134, 7.217230458756213]],
  [[3.7, 3.7], [4.506564245810056, 4.506564245810056], [5.83961022282155, 5.83961022282155], [2.852756774545687, 2.852756774545687], [7.217230458756213, 7.217230458756213]],
  [[3.7, 5.95], null, [5.83961022282155, 10.23961022282155], [2.852756774545687, 11.952756774545687], [7.217230458756213, 8.717230458756212]],
  [[5.95, 11.45], [4.506564245810056, 12.256564245810056], [10.23961022282155, 10.83961022282155], [11.952756774545687, 14.152756774545686], [8.717230458756212, 12.017230458756213]],
];
const D3_FIRST_MISSING_SILHOUETTE = [
    [null, [-3.9000000000000004, -1.4000000000000004], [-4.2, -1.1], [-4.45, -3.75]],
  [[-2.5999999999999996, -0.6999999999999997], [-1.4000000000000004, 2.8], [-1.1, -0.8500000000000001], [-3.75, 2.25]],
  [[-0.6999999999999997, 2.6], [2.8, 3.9], [-0.8500000000000001, 4.199999999999999], [2.25, 4.45]],
];
const D3_FIRST_MISSING_WIGGLE = [
    [null, [-2.8878205128205128, -0.3878205128205128], [-2.130975274725275, 0.9690247252747253], [-2.8326606679837014, -2.1326606679837017]],
  [[0, 1.9], [-0.3878205128205128, 3.8121794871794874], [0.9690247252747253, 1.2190247252747253], [-2.1326606679837017, 3.8673393320162983]],
  [[1.9, 5.199999999999999], [3.8121794871794874, 4.912179487179488], [1.2190247252747253, 6.2690247252747255], [3.8673393320162983, 6.0673393320162985]],
];
// Where the values add up to 0, d3's silhouette centres the stack at -0, and its wiggle leaves its
// baseline where it was.
const D3_ZERO_SUM_SILHOUETTE = [
  [[-1.5, -0.5], [-0, 0], [-1.5, 1]],
  [[-0.5, 1.5], null, [1, 1.5]],
];
const D3_ZERO_SUM_WIGGLE = [
  [[0, 1], [0, 0], [-1.5, 1]],
  [[1, 3], null, [1, 1.5]],
];

describe('stack baselines', () => {
  // Each layer's edges are d3's to the last bit, a missing value's span null and the layers above it
  // standing where it would have started.
  it.each([
    ['mixed', 'silhouette', MIXED, D3_MIXED_SILHOUETTE],
    ['mixed', 'wiggle', MIXED, D3_MIXED_WIGGLE],
    ['first-missing', 'silhouette', FIRST_MISSING, D3_FIRST_MISSING_SILHOUETTE],
    ['first-missing', 'wiggle', FIRST_MISSING, D3_FIRST_MISSING_WIGGLE],
    ['zero-sum', 'silhouette', ZERO_SUM, D3_ZERO_SUM_SILHOUETTE],
    ['zero-sum', 'wiggle', ZERO_SUM, D3_ZERO_SUM_WIGGLE],
  ] as const)('stacks the %s layers on the %s baseline as d3-shape does', (_layers, baseline, layers, expected) => {
    expect(stacked(layers, baseline)).toEqual(expected);
  });

  // On a zero baseline the layers stand on 0.
  it('stacks layers on zero, a missing value passing the sum through', () => {
    expect(stacked(FIRST_MISSING, 'zero')).toEqual([
      [null, [0, 2.5], [0, 3.1], [0, 0.7]],
      [[0, 1.9], [2.5, 6.7], [3.1, 3.35], [0.7, 6.7]],
      [[1.9, 5.199999999999999], [6.7, 7.800000000000001], [3.35, 8.4], [6.7, 8.9]],
    ]);
  });
});

// One stream of 2 then 4 on a silhouette baseline, with the categories on `band` and the values on
// `value`: it reaches from -1 to 1, then from -2 to 2.
const stream = (band: 'x' | 'y', value: 'x' | 'y'): ChartSpec => ({
  width: 400,
  height: 260,
  legend: 'none',
  axes: { [band]: { type: 'band', categories: ['a', 'b'] }, [value]: { type: 'linear', baseline: 'silhouette' } },
  series: [{ type: 'area', name: 'S', stack: 's', data: [2, 4] }],
}) as unknown as ChartSpec;

// A wiggle stream over three categories, without roughness: a bottom layer, Low, as given, under
// High, which has a value in every category.
const twoLayers = (low: (number | null)[]): ChartSpec => ({
  width: 400,
  height: 260,
  legend: 'none',
  style: { roughness: 0 },
  axes: { x: { type: 'band', categories: ['a', 'b', 'c'] }, y: { type: 'linear', baseline: 'wiggle' } },
  series: [{ type: 'area', name: 'Low', stack: 's', data: low }, { type: 'area', name: 'High', stack: 's', data: [3, 1, 2] }],
}) as ChartSpec;
// How many shapes Low and High are each drawn with.
const lowAndHigh = (spec: ChartSpec) => [shapesOf(layoutChart(spec), 'Low').length, shapesOf(layoutChart(spec), 'High').length];
// The shapes each series of `series` is drawn with, on `axes`, without roughness.
const shapesPerSeries = (axes: object, series: { name: string }[]): number[] => {
  const layout = layoutChart({ width: 400, height: 260, legend: 'none', style: { roughness: 0 }, axes, series } as unknown as ChartSpec);
  return series.map((entry) => shapesOf(layout, entry.name).length);
};
const ABC = { type: 'band', categories: ['a', 'b', 'c'] };
const ABCD = { type: 'band', categories: ['a', 'b', 'c', 'd'] };
const WIGGLE = { type: 'linear', baseline: 'wiggle' };
const layer = (name: string, stack: string, data: (number | null)[], axis = 'y') => ({ type: 'area', name, stack, axis, data });
const lone = (name: string, data: number[]) => ({ type: 'area', name, data });
const streamOnY2 = {
  width: 400,
  height: 260,
  legend: 'none',
  axes: { x: { type: 'band', categories: ['a', 'b'] }, y: { type: 'linear' }, y2: { type: 'linear', baseline: 'silhouette' } },
  series: [{ type: 'bar', name: 'B', data: [1, 2] }, { type: 'area', name: 'S', axis: 'y2', stack: 's', data: [2, 4] }],
} as ChartSpec;

describe('a stream graph', () => {
  // The axis takes in the stream as it is centred, from -2 to 2, rather than from 0 to 4.
  it('centres a silhouette stream on 0', () => {
    expect(layoutChart(stream('x', 'y')).labels).toEqual(['a', 'b', '-2', '-1', '0', '1', '2']);
  });

  // A layer outlines its lower edge where it stands on the baseline, which no axis draws: where no layer
  // before it has a value. A piece that does is drawn as fill, top and bottom; one that stands on the layer
  // below, whose top edges it, as fill and top; a lone value as the line across it.
  it.each<[string, (number | null)[], number[]]>([
    ['a full bottom layer, which High stands on', [2, 4, 3], [3, 2]],
    ['a bottom layer missing its first value, where High stands on the baseline as far as b', [null, 2, 2], [3, 5]],
    ['a bottom layer missing its middle value, two lone values, where High stands on the baseline', [2, null, 2], [2, 3]],
    ['a bottom layer with no values, so that High is the bottom layer', [null, null, null], [0, 3]],
  ])("outlines a stream's lower edge with %s", (_case, low, expected) => {
    expect(lowAndHigh(twoLayers(low))).toEqual(expected);
  });

  // Which layer owns the lower edge is decided per stack, from every layer before it, on the axis the
  // stream is on: fill, top and bottom where a layer owns it, fill and top where it does not.
  it.each<[string, object, { name: string }[], number[]]>([
    ['three layers, the middle one lone over a full bottom layer', { x: ABC, y: WIGGLE },
      [layer('Bottom', 's', [2, 2, 2]), layer('Middle', 's', [null, 1, null]), layer('Top', 's', [3, 3, 3])], [3, 1, 2]],
    ['two stacks on one axis, each with a bottom layer', { x: ABC, y: WIGGLE },
      [layer('S1', 's', [2, 2, 2]), layer('T1', 't', [1, 1, 1]), layer('S2', 's', [3, 3, 3]), layer('T2', 't', [2, 2, 2])], [3, 3, 2, 2]],
    ['a stream across a chart with the categories down it', { y: ABC, x: WIGGLE },
      [layer('Low', 's', [null, 2, 2]), layer('High', 's', [3, 1, 2])], [3, 5]],
    ['a stream on y2', { x: ABC, y: { type: 'linear' }, y2: WIGGLE },
      [layer('Low', 's', [null, 2, 2], 'y2'), layer('High', 's', [3, 1, 2], 'y2')], [3, 5]],
    ['a bottom layer that stops halfway, under a full layer', { x: ABCD, y: WIGGLE },
      [layer('Low', 's', [2, 2, null, null]), layer('High', 's', [3, 1, 2, 2])], [3, 5]],
    ['a bottom layer of 0 all along, which is its one line', { x: ABC, y: WIGGLE },
      [layer('Zero', 's', [0, 0, 0]), layer('Top', 's', [1, 2, 1])], [1, 2]],
    ['two areas of no stack, each a stream alone', { x: ABC, y: WIGGLE },
      [lone('U1', [1, 2, 1]), lone('U2', [2, 1, 2])], [3, 3]],
    ['one stack name on y and on y2, a stream on each', { x: ABC, y: WIGGLE, y2: WIGGLE },
      [layer('OnY', 's', [1, 2, 1]), layer('OnY2', 's', [2, 1, 2], 'y2')], [3, 3]],
  ])('outlines the lower edges of %s', (_case, axes, series, expected) => {
    expect(shapesPerSeries(axes, series)).toEqual(expected);
  });

  // The bars stand on y from 0, and the stream on y2 is centred on 0 there: y's labels, then y2's.
  it('centres a stream on y2, beside bars on y', () => {
    expect(layoutChart(streamOnY2).labels).toEqual(['a', 'b', '0.0', '0.5', '1.0', '1.5', '2.0', '-2', '-1', '0', '1', '2']);
  });

  it('centres a stream across a chart with the categories down it', () => {
    expect(layoutChart(stream('y', 'x')).labels).toEqual(['-2.0', '-1.5', '-1.0', '-0.5', '0.0', '0.5', '1.0', '1.5', '2.0', 'a', 'b']);
  });
});
