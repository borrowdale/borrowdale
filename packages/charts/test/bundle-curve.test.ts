import type { Point } from '@borrowdale/core';
import { describe, expect, it } from 'vitest';
import { BUNDLE_BETA, bundleCurve } from '../src/bundle-curve.js';

type D3Command = ['M' | 'L', number, number] | ['C', number, number, number, number, number, number];
/** The port's path as d3's context receives it: a move, then lines and cubics. */
function asD3(points: readonly Point[]): D3Command[] {
  const { start, commands } = bundleCurve(points, BUNDLE_BETA);
  return [
    ['M', ...start],
    ...commands.map((command): D3Command => (command.controls ? ['C', ...command.controls[0], ...command.controls[1], ...command.to] : ['L', ...command.to])),
  ];
}

// d3-shape 3.2.1's own curveBundle.beta(0.85), run from its dist/d3-shape.js on these points: two, the
// fewest a curve has; three; five, as an edge two levels below its ends' common ancestor runs; and
// seven, on which the same sums in another order give other numbers.
const CASES: { name: string; points: Point[]; d3: D3Command[] }[] = [
  { name: 'two points', points: [[10, 20], [300.5, 140.25]], d3: [['M', 10, 20], ['L', 300.5, 140.25]] },
  {
    name: 'three points',
    points: [[10, 20], [150, 300], [290, 20]],
    d3: [
      ['M', 10, 20],
      ['L', 33.333333333333336, 59.666666666666664],
      ['C', 56.666666666666664, 99.33333333333333, 103.33333333333333, 178.66666666666666, 150, 178.66666666666666],
      ['C', 196.66666666666666, 178.66666666666666, 243.33333333333334, 99.33333333333333, 266.6666666666667, 59.666666666666664],
      ['L', 290, 20],
    ],
  },
  {
    name: 'five points',
    points: [[402.1, 83.7], [341.9, 201.3], [400, 300], [458.6, 412.2], [512.33, 287.9]],
    d3: [
      ['M', 402.1, 83.7],
      ['L', 394.2606041666666, 101.63625],
      ['C', 386.42120833333337, 119.5725, 370.74241666666666, 155.44500000000002, 371.82279166666666, 188.64000000000001],
      ['C', 372.90316666666666, 221.83500000000004, 390.7427083333334, 252.3525, 408.65308333333337, 284.7825],
      ['C', 426.56345833333336, 317.21250000000003, 444.54466666666667, 351.555, 461.83595833333334, 352.3933333333334],
      ['C', 479.12725, 353.23166666666674, 495.728625, 320.56583333333333, 504.0293125, 304.23291666666665],
      ['L', 512.33, 287.9],
    ],
  },
  {
    name: 'seven points',
    points: [[157.48, 548.7], [357.34, 245.96], [401.31, 205.81], [452.2, 277.54], [470.22, 161.64], [253.5, 32.39], [140.15, 119.35]],
    d3: [
      ['M', 157.48, 548.7],
      ['L', 185.72129166666664, 504.02287499999994],
      ['C', 213.96258333333333, 459.34575, 270.4451666666667, 369.99150000000003, 304.8433333333333, 317.83750000000003],
      ['C', 339.24150000000003, 265.68350000000004, 351.55524999999994, 250.72975, 364.84933333333333, 251.6256666666667],
      ['C', 378.1434166666666, 252.52158333333333, 392.41783333333336, 269.2671666666667, 402.03566666666666, 259.4318333333334],
      ['C', 411.65350000000007, 249.59650000000002, 416.61475, 213.18025, 388.32116666666667, 174.87275],
      ['C', 360.0275833333333, 136.56525, 298.4791666666667, 96.36650000000002, 251.57483333333334, 86.79750000000001],
      ['C', 204.67049999999998, 77.22850000000001, 172.41025, 98.28925, 156.280125, 108.81962499999999],
      ['L', 140.15, 119.35],
    ],
  },
];

describe('bundleCurve', () => {
  // Equal bit for bit, as the port does d3's arithmetic in d3's order.
  it.each(CASES)("draws d3-shape's curveBundle.beta(0.85) through $name", ({ points, d3 }) => {
    expect(asD3(points)).toEqual(d3);
  });

  it("straightens by d3's default beta", () => {
    expect(BUNDLE_BETA).toBe(0.85);
  });
});
