// The density of observations over two axes, as lines at shares of its peak: an exact Gaussian kernel in
// each axis' data units, traced through a lattice fine enough for its bandwidth.
import { contoursOf, placeAlong } from '../contour-geometry.js';
import { fail } from '../read.js';
import { formatShare } from '../scale.js';
import { defaultBandwidth, exp, grid, increasing, line, type LineGlyph, type XY } from './geometry.js';

/**
 * How many bandwidths past the outermost observations the lattice reaches: the density is under 0.04% of one
 * observation's own there.
 */
const REACH = 4;
/** How many steps of the lattice a bandwidth takes. */
const STEPS = 3;
/** The most columns, and rows, of the lattice. */
const MAX_LATTICE_LINES = 240;

/** One axis of the lattice: where its lines are, and each observation's kernel at each of them. */
interface Kernel {
  places: number[];
  weights: Float64Array[];
}

function kernelOn(path: string, observations: readonly number[], given: number | undefined, axis: 'x' | 'y'): Kernel {
  const bandwidth = given ?? defaultBandwidth(observations);
  const problem = (text: string): never => given === undefined
    ? fail(path, `has the default bandwidth on ${axis}, ${bandwidth}, which is ${text}`)
    : fail(`${path}.bandwidth[${axis === 'x' ? 0 : 1}]`, `is ${bandwidth}, ${text}`);
  const [low, high] = [Math.min(...observations) - REACH * bandwidth, Math.max(...observations) + REACH * bandwidth];
  const count = Math.ceil(((high - low) / bandwidth) * STEPS) + 1;
  if (!(count <= MAX_LATTICE_LINES)) problem(`too narrow for the observations' range: its density needs ${Number.isFinite(count) ? count : 'endlessly many'} lines of its lattice, more than ${MAX_LATTICE_LINES}`);
  const places = grid(low, high, count);
  // A bandwidth lost in rounding leaves the lattice no width at all.
  if (!(high > low) || !increasing(places)) problem("too small to resolve at the observations' coordinates");
  return {
    places,
    weights: observations.map((at) => Float64Array.from(places, (place) => {
      const z = (place - at) / bandwidth;
      return exp((-z * z) / 2);
    })),
  };
}

/** The lines where the density reaches each share of its peak, each closed on its first point. */
export function densityLines(
  path: string, data: readonly (readonly [number, number])[], bandwidth: readonly [number, number] | undefined, shares: readonly number[],
  reserve: (count: number) => void,
): LineGlyph[] {
  const x = kernelOn(path, data.map(([value]) => value), bandwidth?.[0], 'x');
  const y = kernelOn(path, data.map(([, value]) => value), bandwidth?.[1], 'y');
  const [columns, rows] = [x.places.length, y.places.length];
  // Every crossing of the lattice counts toward the point budget before the sum, the costly part.
  reserve(columns * rows);
  const values = new Float64Array(columns * rows);
  data.forEach((_, i) => {
    for (let row = 0; row < rows; row++) {
      const weight = y.weights[i]![row]!;
      for (let column = 0; column < columns; column++) values[row * columns + column]! += x.weights[i]![column]! * weight;
    }
  });
  const peak = values.reduce((most, value) => Math.max(most, value), 0);
  const contours = contoursOf({ columns, rows, values });
  return shares.flatMap((share) => contours.rings(share * peak).map((ring) => {
    const points = ring.map(({ column, row }): XY => [placeAlong(x.places, column), placeAlong(y.places, row)]);
    return line(`${formatShare(share)}% of the peak density`, [...points, points[0]!]);
  }));
}
