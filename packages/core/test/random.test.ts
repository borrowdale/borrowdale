import { expect, it } from 'vitest';
import { Random } from '../src/internal.js';

// The other packages seed their layouts with this generator, so its stream is part of every drawing
// they make: these are mulberry32's first three values for the seed 1.
it('draws the same stream for a seed, in every package that imports it', () => {
  const random = new Random(1);
  expect([random.next(), random.next(), random.next()]).toEqual([0.6270739405881613, 0.002735721180215478, 0.5274470399599522]);
});
