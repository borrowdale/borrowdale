import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartSpec, type HistogramSeries } from '@borrowdale/charts';
import { boundsOf, svgTitles } from './support/layout.js';

const samples: HistogramSeries = { type: 'histogram', name: 'A', edges: [-2, 0, 1, 4], data: [4, -2, 1, 0] };
const chart = (...series: HistogramSeries[]): ChartSpec => ({
  width: 400, height: 200, axes: { x: { type: 'linear' }, y: { type: 'linear' } }, series,
});
// Bin tooltips write their edges in the x axis' format: to whole numbers, -0.4 would be written 0,
// leaving -0.3 outside its bin, and 0.5 written 1 would make the bin [1, 1).
const roundedEdges: ChartSpec = { ...chart({ ...samples, edges: [-0.4, 0.5, 1, 1.5], data: [-0.3, 0.7, 1.2] }), axes: { x: { type: 'linear', format: { decimals: 0 } }, y: { type: 'linear' } } };
const exactEdges: ChartSpec = { ...roundedEdges, axes: { x: { type: 'linear', format: { decimals: 1 } }, y: { type: 'linear' } } };
// Edges too small for the 20 decimals a label writes: both would be written 0.00000000000000000000.
const tinyEdges = chart({ ...samples, edges: [-3e-21, 3e-21, 1], data: [0] });
// Whole numbers write the first edge, 0, as it is, and the second, 0.5, as 1.
const laterRoundedEdge: ChartSpec = { ...roundedEdges, series: [{ ...samples, edges: [0, 0.5, 1], data: [0.2, 0.7] }] };
// A suffix holding a bidirectional override, which the error must write as its escape.
const overriddenSuffix: ChartSpec = { ...chart({ ...samples, edges: [0.25, 1], data: [0.5] }), axes: { x: { type: 'linear', format: { decimals: 1, suffix: '\u202e' } }, y: { type: 'linear' } } };
const laying = (spec: ChartSpec) => () => layoutChart(spec);

// On a chart 300 units square, 8 of padding each side and no axes drawn leave 284 for 4 along each axis: 71
// units a sample across, and 71 a unit of the edges up. The bins hold 1, 2 and 2 samples. Hatching would
// pass the edges of a bar a little, so the bars are solid.
const lying: HistogramSeries = { type: 'histogram', name: 'A', edges: [0, 1, 2, 4], data: [0.5, 1.5, 1.6, 3, 4], orientation: 'horizontal' };
const square = (...series: HistogramSeries[]): ChartSpec => ({
  width: 300, height: 300, legend: 'none', style: { roughness: 0, fillStyle: 'solid' },
  axes: { x: { type: 'linear', max: 4, hidden: true }, y: { type: 'linear', hidden: true } }, series,
});
const upright: ChartSpec = { ...square({ ...lying, orientation: 'vertical' }), axes: { x: { type: 'linear', hidden: true }, y: { type: 'linear', max: 4, hidden: true } } };
const stackedLying = square({ ...lying, stack: 's' }, { ...lying, name: 'B', stack: 's' });
const withUnits: ChartSpec = { ...square(lying), axes: { x: { type: 'linear', format: { suffix: ' trips' } }, y: { type: 'linear', format: { suffix: ' min' } } } };
const roundedLying: ChartSpec = { ...square({ ...lying, edges: [0.25, 1], data: [0.5] }), axes: { x: { type: 'linear' }, y: { type: 'linear', format: { decimals: 1 } } } };

describe('histogram', () => {
  it('counts samples on both outer edges and assigns interior edges to the bin on the right', () => {
    expect(svgTitles(chart(samples))).toEqual(['A, [-2, 0): 1', 'A, [0, 1): 1', 'A, [1, 4]: 2']);
  });

  it('accumulates relative frequencies in bin order, including empty bins', () => {
    const spec = chart({ ...samples, data: [-1, 1, 1, 4], frequency: 'relative', cumulative: true });
    expect(svgTitles(spec)).toEqual(['A, [-2, 0): 0.25', 'A, [0, 1): 0.25', 'A, [1, 4]: 1']);
    expect(svgTitles(chart({ ...samples, data: [], frequency: 'relative' }))).toEqual([
      'A, [-2, 0): 0', 'A, [0, 1): 0', 'A, [1, 4]: 0',
    ]);
  });

  it('includes the sum of stacked bin heights in the y domain', () => {
    const a = { ...samples, stack: 'all' };
    const spec = chart(a, { ...a, name: 'B' });
    spec.axes = { x: { type: 'linear' }, y: { type: 'linear', max: 3 } };
    expect(() => layoutChart(spec)).toThrow(/axes.y.max.*data reach 4/);
    expect(() => layoutChart(chart(a, { ...a, name: 'B', edges: [-2, 1, 4] }))).toThrow(/series\[1\].*match/);
  });

  it('validates the bin edges, samples and axes', () => {
    expect(() => layoutChart(chart({ ...samples, edges: [0, 1, 1] }))).toThrow(/edges\[2\]/);
    expect(() => layoutChart(chart({ ...samples, data: [5] }))).toThrow(/data\[0\]/);
    const spec = chart(samples);
    spec.axes = { x: { type: 'time' }, y: { type: 'linear' } };
    expect(() => layoutChart(spec)).toThrow(/linear x and y/);
  });

  // An edge is a boundary the tooltips state, so the x axis must write it exactly.
  it.each([
    ['an edge a fixed number of decimals rounds', roundedEdges, 'Invalid chart: series[0].edges[0] is -0.4, which axes.x.format.decimals 0 writes as 0'],
    ['edges with more decimals than a label writes', tinyEdges, 'Invalid chart: series[0].edges[0] must have at most 20 decimals, got -3e-21'],
    ['a later edge a fixed number of decimals rounds', laterRoundedEdge, 'Invalid chart: series[0].edges[1] is 0.5, which axes.x.format.decimals 0 writes as 1'],
    ['the last edge a fixed number of decimals rounds', { ...laterRoundedEdge, series: [{ ...samples, edges: [0, 1, 1.5], data: [0.2] }] }, 'Invalid chart: series[0].edges[2] is 1.5, which axes.x.format.decimals 0 writes as 2'],
    ['an edge whose format\'s suffix holds a bidirectional override', overriddenSuffix, 'Invalid chart: series[0].edges[0] is 0.25, which axes.x.format.decimals 1 writes as 0.3\\u202e: give a value it writes exactly, or more decimals'],
  ])('rejects %s', (_case, spec, message) => {
    expect(laying(spec)).toThrow(message);
  });

  // With enough decimals, the tooltips state each bin as it counts.
  it('writes edges that the x axis\' format writes exactly', () => {
    expect(svgTitles(exactEdges)).toEqual(['A, [-0.4, 0.5): 1', 'A, [0.5, 1.0): 1', 'A, [1.0, 1.5]: 1']);
  });

  // Each bar as left, top, right and bottom.
  it.each([
    ['horizontal', square(lying), [8, 221, 79, 292], [8, 150, 150, 221], [8, 8, 150, 150]],
    ['vertical', upright, [8, 221, 79, 292], [79, 150, 150, 292], [150, 150, 292, 292]],
  ])('places the bins and bars of a %s histogram', (_way, spec, first, second, third) => {
    const layout = layoutChart(spec);
    expect(boundsOf(layout, 'A, [0, 1): 1')).toEqual(first);
    expect(boundsOf(layout, 'A, [1, 2): 2')).toEqual(second);
    expect(boundsOf(layout, 'A, [2, 4]: 2')).toEqual(third);
  });

  it('stacks to the right when horizontal, counting the sums on x', () => {
    expect(boundsOf(layoutChart(stackedLying), 'B, [1, 2): 2')).toEqual([150, 150, 292, 221]);
    expect(laying({ ...stackedLying, axes: { x: { type: 'linear', max: 3 }, y: { type: 'linear' } } })).toThrow(/axes.x.max.*data reach 4/);
  });

  it('writes the edges of a horizontal histogram in the format of y, and its heights in that of x', () => {
    expect(svgTitles(withUnits)).toEqual(['A, [0 min, 1 min): 1 trips', 'A, [1 min, 2 min): 2 trips', 'A, [2 min, 4 min]: 2 trips']);
    expect(laying(roundedLying)).toThrow('Invalid chart: series[0].edges[0] is 0.25, which axes.y.format.decimals 1 writes as 0.3');
  });

  // On one axis, bins of one histogram and counts of another would share a scale. The error names a series
  // that gives its orientation.
  it.each([
    ['the second given', square({ ...lying, orientation: undefined }, { ...lying, name: 'B' }), 'series[1].orientation is horizontal, but series[0] has the default, vertical'],
    ['the first given', square(lying, { ...lying, name: 'B', orientation: undefined }), 'series[0].orientation is horizontal, but series[1] has the default, vertical'],
    ['both given', square(lying, { ...lying, name: 'B', orientation: 'vertical' }), 'series[1].orientation is vertical, but series[0].orientation is horizontal'],
  ])('rejects histograms that run different ways, with %s', (_case, spec, message) => {
    expect(laying(spec)).toThrow(`Invalid chart: ${message}: histograms on one chart run the same way`);
  });
});
