import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { PI } from '../src/math.js';
import { samePlace, type Place } from '../src/sphere.js';
import { unfolded } from '../src/unfolded.js';

const TRIANGLE: Place[] = [[0, 0], [0, 1], [1, 1]];
const SPIKE = Array.from({ length: 100_000 }, (_, i): Place => [i % 2, i * 1e-5]);

describe('unfolded', () => {
  it('leaves a ring that encloses something as it is', () => {
    expect(unfolded(TRIANGLE, samePlace)).toEqual(TRIANGLE);
  });

  it.each([
    ['in the ring', [[0, 0], [0, 1], [0.5, 1.2], [0.6, 1.3], [0.5, 1.2], [0, 1], [1, 1]]],
    ['at its end', [[0, 0], [0, 1], [1, 1], [0, 0], [0.5, 0.5]]],
    ['at its start', [[0.5, 0.5], [0, 0], [0, 1], [1, 1], [0, 0]]],
    ['with places twice over', [[0, 0], [0, 0], [0, 1], [1, 1], [1, 1], [0, 0]]],
  ] as [string, Place[]][])('leaves out where it runs out and back %s', (_, ring) => {
    expect(new Set(unfolded(ring, samePlace).map(String))).toEqual(new Set(TRIANGLE.map(String)));
    expect(unfolded(ring, samePlace)).toHaveLength(3);
  });

  // As a file cut along the antimeridian leads the coast of Antarctica to the pole and back.
  it('takes both sides of the antimeridian for one', () => {
    expect(unfolded([[-PI, -1], [-2, -1.1], [2, -1], [PI, -1], [PI, -1.5], [-PI, -1.5]], samePlace)).toEqual([[-PI, -1], [-2, -1.1], [2, -1]]);
  });

  // Taking the places off the front one at a time took 20 seconds for a tenth of these.
  it('takes no longer for a ring that starts at the tip of a long spike', () => {
    expect(unfolded([...SPIKE, [-1, 1], [-1, 0.5], ...[...SPIKE].reverse().slice(0, -1)], samePlace)).toEqual([SPIKE.at(-1), [-1, 1], [-1, 0.5]]);
  });

  it('leaves less than a ring of one that encloses nothing', () => {
    expect(unfolded([[0, 0], [0, 1], [1, 1], [0, 1]], samePlace).length).toBeLessThan(3);
  });
});
