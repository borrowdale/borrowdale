import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { graticule } from '../src/graticule.js';
import type { LonLat, Path } from '../src/shapes.js';

/** Each line by how many places it has, its first two and its last. */
const ends = (lines: readonly Path[]): (number | LonLat)[][] => lines.map((line) => [line.length, line[0]!, line[1]!, line.at(-1)!]);
const longitudes = (lines: readonly Path[]): number[] => lines.map((line) => line[0]![0]);

// The lines of d3-geo's graticule with minor steps of 30° and 40° and a place every 2°.
const LONG = [-180, -90, 0, 90].map((x) => [3, [x, -89.999999], [x, 9.999999974752427e-7], [x, 89.999999]]);
const SHORT = [-150, -120, -60, -30, 30, 60, 120, 150].map((x) => [3, [x, -80.000001], [x, 9.999999000000003], [x, 80.000001]]);
const PARALLELS = [-80, -40, 40, 80].map((y) => [181, [-180, y], [-178, y], [180, y]]);

describe('graticule', () => {
  it('draws the lines d3 draws', () => {
    expect(ends(graticule(30, 40))).toEqual([...LONG, [181, [-180, 0], [-178, 0], [180, 0]], ...SHORT, ...PARALLELS]);
  });

  // The counts of d3-geo's graticule at these steps.
  it.each([[10, 10, 53], [7, 11, 69], [90, 90, 5]])('draws steps of %d° and %d° in %d lines', (longitude, latitude, count) => {
    expect(graticule(longitude, latitude)).toHaveLength(count);
  });

  // 39 steps of 90/39° come to 89.99999999999999°. d3 draws the meridians there twice, 160 lines in all.
  it('draws a meridian every 90° once where the steps meet it but for rounding', () => {
    expect(graticule(90 / 39, 90)).toHaveLength(157);
  });

  it('counts the steps from 0°', () => {
    expect(longitudes(graticule(80, 90))).toEqual([-180, -90, 0, 90, -180, -160, -80, 80, 160]);
  });
});
