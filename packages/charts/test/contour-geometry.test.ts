import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { contourLines, contoursOf, placeAlong, type Corner } from '../src/contour-geometry.js';

const GAP = NaN;
/** The rings of `values`, `columns` to a row, at `level`: each corner as "column,row", with an "e" where the ring came to it along an edge. */
const trace = (columns: number, values: number[], level: number) =>
  contoursOf({ columns, rows: values.length / columns, values: Float64Array.from(values) }).rings(level)
    .map((ring) => ring.map((corner) => `${corner.column},${corner.row}${corner.edge ? 'e' : ''}`).join(' '));
const corner = (column: number, row: number, edge = false): Corner => ({ column, row, edge });

describe('contour rings', () => {
  // The rings d3-contour 4.0.3 traces for the same values, moved from its cells' middles to the values.
  it.each([
    ['a ring and the hole in it', 6, [
      0, 0, 0, 0, 0, 0,
      0, 2, 2, 2, 4, 0,
      0, 2, 0, 0, 2, 0,
      0, 4, 2, 2, 2, 0,
      0, 0, 0, 0, 0, 0,
    ], [
      '1,0.5 2,0.5 3,0.5 4,0.25 4.75,1 4.5,2 4.5,3 4,3.5 3,3.5 2,3.5 1,3.75 0.25,3 0.5,2 0.5,1',
      '1.5,2 2,2.5 3,2.5 3.5,2 3,1.5 2,1.5',
    ]],
    ['two high corners across a cell apart', 4, [
      0, 0, 0, 0,
      0, 2, 0, 0,
      0, 0, 4, 0,
      0, 0, 0, 0,
    ], ['1,0.5 1.5,1 1,1.5 0.5,1', '2,1.25 2.75,2 2,2.75 1.25,2']],
  ])('traces %s as d3-contour does', (_, columns, values, rings) => {
    expect(trace(columns, values, 1)).toEqual(rings);
  });

  it.each([
    ['along the edges of the values, straight', [0, 2, 4, 0, 2, 4, 0, 2, 4], 1, ['1,0e 2,0e 2,2e 0.5,2e 0.5,1 0.5,0']],
    ['round every value', [0, 2, 4, 0, 2, 4, 0, 2, 4], -Infinity, ['1,0e 2,0e 2,2e 0,2e 0,0e']],
    ['straight on through the triangle beside a gap', [GAP, 2, 4, 0, 2, 4, 0, 2, 4], 1, ['1,0e 2,0e 2,2e 0.5,2e 0.5,1 0.5,0.5']],
    ['round a triangle in each cell about a gap', [1, 1, 1, 1, GAP, 1, 1, 1, 1], -Infinity, [
      '1,0e 0,1e 0,0e', '2,0e 2,1e 1,0e', '1,2e 0,2e 0,1e', '2,2e 1,2e 2,1e',
    ]],
    ['round none of a cell with two gaps', [GAP, GAP, 4, 0, 2, 4, 0, 2, 4], 1, ['2,1e 2,2e 0.5,2e 0.5,1 1,1e 2,0e']],
    ['round one corner of three cells, where a value is the level itself', [0, 0, 0, 0, 2, 1, 0, 0, 0], 1, ['1,0.5 2,1 1,1.5 0.5,1']],
    // From (0,1) to (1,1) no cell lies above; from there the level itself runs on to (2,1).
    ['straight from an edge into a line, with a corner between', [GAP, GAP, 0, 1, 1, 1, 2, 2, 2], 1, ['2,1 2,2e 0,2e 0,1e 1,1e']],
  ])('runs %s', (_, values, level, rings) => {
    expect(trace(3, values, level)).toEqual(rings);
  });

  // The level runs along the second row, whose last value has no cell above it.
  it('keeps the end of a line that runs straight on into an edge', () => {
    expect(trace(4, [0, 0, GAP, GAP, 1, 1, 1, 1, 2, 2, 2, 2], 1)).toEqual(['1,1 2,1 3,1e 3,2e 0,2e 0,1e']);
  });

  it.each([
    ['no ring round a row of values at the level', [0, 0, 0, 1, 1, 1, 0, 0, 0], 1, []],
    ['no ring round one value at the level', [0, 0, 0, 0, 1, 0, 0, 0, 0], 1, []],
    ['no ring above every value', [0, 0, 0, 0, 1, 0, 0, 0, 0], 2, []],
    ['no ring where every value is a gap', Array<number>(9).fill(GAP), -Infinity, []],
  ])('traces %s', (_, values, level, rings) => {
    expect(trace(3, values, level)).toEqual(rings);
  });
});

describe('contour lines', () => {
  it('closes a ring that no edge interrupts', () => {
    const ring = [corner(1, 0.5), corner(1.5, 1), corner(1, 1.5), corner(0.5, 1)];
    expect(contourLines(ring)).toEqual([{ corners: ring, closed: true }]);
  });

  it('leaves out the stretches along an edge', () => {
    const [start, end] = [corner(0.5, 2, true), corner(0.5, 0)];
    expect(contourLines([corner(1, 0, true), corner(2, 0, true), corner(2, 2, true), start, corner(0.5, 1), end]))
      .toEqual([{ corners: [start, corner(0.5, 1), end], closed: false }]);
  });

  it('gives each stretch between two edges, whole where the ring starts inside one', () => {
    const [a, b, c, d] = [corner(1, 0, true), corner(1, 2), corner(3, 2, true), corner(3, 0)];
    expect(contourLines([b, c, d, a])).toEqual([{ corners: [c, d], closed: false }, { corners: [a, b], closed: false }]);
  });
});

// Of its 16 cells, the 12 round the outside are on the edge and count as 20 each.
it('counts a cell on the edge of the values as twenty looks', () => {
  expect(contoursOf({ columns: 5, rows: 5, values: new Float64Array(25) })).toMatchObject({ cells: 16, looks: 244 });
});

it('places a part of the way between two uneven places, and the last place itself', () => {
  expect([placeAlong([0, 10, 40], 0.5), placeAlong([0, 10, 40], 1.5), placeAlong([0, 10, 40], 2)]).toEqual([5, 25, 40]);
});
