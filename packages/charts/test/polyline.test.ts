import { expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { measured, pointAt } from '../src/polyline.js';

it('measures a line by the length of each of its segments', () => {
  expect(measured([[0, 0], [3, 4], [3, 10]])).toMatchObject({ lengths: [0, 5, 11], length: 11 });
});

// Down the page from 10 across: the normal on its left points to larger x.
it('takes the normal at a corner from the segment after it', () => {
  expect(pointAt(measured([[0, 0], [10, 0], [10, 10]]), 10)).toEqual({ point: [10, 0], normal: [1, -0] });
});
