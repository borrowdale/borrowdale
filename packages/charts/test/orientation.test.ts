import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { laying } from './support/layout.js';

const size = { width: 300, height: 300 };
const linear = { x: { type: 'linear' }, y: { type: 'linear' } };
const stages = [{ name: 'A', value: 2 }, { name: 'B', value: 1 }];

describe('orientation', () => {
  // Each type's default comes first.
  it.each([
    ['a funnel', { ...size, series: [{ type: 'funnel', display: 'funnel', name: 'F', data: stages, orientation: 'sideways' }] }, 'vertical, horizontal'],
    ['a histogram', { ...size, axes: linear, series: [{ type: 'histogram', name: 'H', edges: [0, 1], data: [0], orientation: 'sideways' }] }, 'vertical, horizontal'],
    ['an arc diagram', { ...size, series: [{ type: 'graph', display: 'arc', name: 'G', data: [{ source: 'A', target: 'B' }], orientation: 'sideways' }] }, 'horizontal, vertical'],
    ['a calendar', { ...size, series: [{ type: 'calendar', name: 'C', data: [['2026-01-01', 1]], orientation: 'sideways' }] }, 'horizontal, vertical'],
  ])('is one of two on %s', (_type, spec, choices) => {
    expect(laying(spec)).toThrow(`Invalid chart: series[0].orientation must be one of ${choices}, got "sideways"`);
  });
});
