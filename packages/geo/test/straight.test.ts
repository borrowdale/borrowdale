import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { Added } from '../src/added.js';
import type { LonLat } from '../src/shapes.js';
import { straightened } from '../src/straight.js';

const straight = (places: readonly LonLat[], closed: boolean, step?: number) => straightened(places, closed, new Added(), step);
const reversed = (places: readonly LonLat[]): LonLat[] => [...places].reverse();

// Uneven numbers, whose steps do not come out the same when counted from the other end.
const WEST: LonLat = [-123.3, 48.99];
const EAST: LonLat = [-95.17, 49.38];

describe('straightened', () => {
  it('adds places at even steps of at most 2° of longitude', () => {
    expect(straight([[0, 10], [5, 13]], false)).toEqual([[0, 10], [5 / 3, 11], [10 / 3, 12], [5, 13]]);
  });

  // Halfway up it, the great circle is 0.21° further west.
  it('adds places at even steps of at most 2° of latitude', () => {
    expect(straight([[10, 40], [12, 44]], false)).toEqual([[10, 40], [11, 42], [12, 44]]);
    expect(straight([[10, 40], [12, 60]], false)).toContainEqual([11, 50]);
    expect(straight([[12, 60], [10, 40]], false)).toEqual(reversed(straight([[10, 40], [12, 60]], false)));
  });

  it('adds them nearer when it is told to, never further', () => {
    expect(straight([[10, 40], [12, 40]], false, 0.5)).toEqual([[10, 40], [10.5, 40], [11, 40], [11.5, 40], [12, 40]]);
    expect(straight([[10, 40], [16, 40]], false, 9)).toEqual([[10, 40], [12, 40], [14, 40], [16, 40]]);
  });

  it.each([
    ['2° long each way', [[0, 0], [2, 2]]],
    ['along a meridian', [[7, -60], [7, 80]]],
  ] as [string, LonLat[]][])('leaves an edge %s as it is', (_, edge) => {
    expect(straight(edge, false)).toEqual(edge);
  });

  it('gives the same places whichever way an edge runs', () => {
    expect(straight([EAST, WEST], false)).toEqual(reversed(straight([WEST, EAST], false)));
    expect(straight([WEST, EAST], false)).toHaveLength(16);
  });

  it('joins the last place to the first when closed', () => {
    expect(straight([[0, 0], [0, 4], [4, 4]], true)).toEqual([[0, 0], [0, 4], [2, 4], [4, 4], [2, 2]]);
    expect(straight([[0, 0], [0, 4], [4, 4]], false)).toEqual([[0, 0], [0, 4], [2, 4], [4, 4]]);
  });

  // A file that is not cut at the antimeridian writes a coast across it so.
  it('takes an edge of more than 180° the short way, over the antimeridian', () => {
    const across: LonLat[] = [[177, 0], [179, 2], [-179, 4], [-177, 6]];
    expect(straight([[177, 0], [-177, 6]], false)).toEqual(across);
    expect(straight([[-177, 6], [177, 0]], false)).toEqual(reversed(across));
  });

  it('takes an edge of 180° along its parallel', () => {
    expect(straight([[-90, 50], [90, 50]], false)).toHaveLength(91);
    expect(straight([[-90, 50], [90, 50]], false)[45]).toEqual([0, 50]);
  });

  it('takes an edge from -180° to 180° all the way round', () => {
    expect(straight([[-180, 23], [180, 23]], false)).toHaveLength(181);
    expect(straight([[-180, 23], [180, 23]], false)[90]).toEqual([0, 23]);
  });

  // From pole to pole a great circle could run along any meridian.
  it('adds a place on the equator to an edge from pole to pole', () => {
    expect(straight([[30, -90], [30, 90]], false)).toEqual([[30, -90], [30, 0], [30, 90]]);
  });

  // Without room for rounding, steps of a little more than 2° would be divided once more.
  it('leaves places that have been through it as they are', () => {
    const once = straight([[-63.7, 0.1], [4.3, 0.2]], false);
    expect(once).toHaveLength(35);
    expect(straight(once, false)).toEqual(once);
  });
});
