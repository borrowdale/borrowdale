// The density of the places of a map: how close together they lie on the drawing, as bands or lines at shares of its peak.
import { colorAxisOf, contourLines, contoursOf, fail, ringsPath, type Drawing } from '@borrowdale/charts/internal';
import type { Point, SketchStyle } from '@borrowdale/core';
import { exp } from '@borrowdale/core/math';
import type { Edge } from './edge.js';
import type { SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import type { Projected } from './projection.js';
import type { Frame } from './shapes.js';

// How many steps of the lattice a bandwidth takes, and how many bandwidths away a place still counts: it is under 0.04% of
// its own density there.
const STEPS = 3;
const REACH = 4;
// The most crossings of the lattice: adding up 100,000 places on it and tracing twelve bands takes about a second.
const MAX_CROSSINGS = 400_000;
// The bandwidth where a series does not say, as a share of the drawing's shorter side.
const DEFAULT_BANDWIDTH = 1 / 32;

/** What the legend calls the colours of a density where the spec does not say. */
export const DENSITY_TITLE = 'Share of the peak';

// Whatever the style, bands are solid and even: hatched, or with edges drawn by hand, they would show through one another.
const CRISP: SketchStyle = { fillStyle: 'solid', stroke: 'none', roughness: 0 };

/** Draws the density of the places in view, cut at the `edge` of the map and in its colours, whose values are percents of the peak. */
export function drawDensity(drawing: Drawing, map: CheckedMap, series: SeriesOf<'density'>, projected: Projected, frame: Frame, edge: Edge): void {
  const { path, name, places, shares, values: percents, display, style, bandwidth: given } = series;
  const color = colorAxisOf(map.color, path);
  const points = places.flatMap(({ at }) => projected.at(at) ?? []);
  if (points.length === 0) return;
  const bandwidth = given ?? Math.min(map.width, map.height) * DEFAULT_BANDWIDTH;
  const step = bandwidth / STEPS;
  const [columns, rows] = [Math.ceil((frame.right - frame.left) / step) + 1, Math.ceil((frame.bottom - frame.top) / step) + 1];
  if (columns * rows > MAX_CROSSINGS) {
    const problem = `too narrow for a map this large: its density would be worked out at ${columns * rows} points, more than ${MAX_CROSSINGS}`;
    if (given === undefined) fail(path, `has the default bandwidth, ${bandwidth}, which is ${problem}`);
    fail(`${path}.bandwidth`, `is ${bandwidth}, ${problem}`);
  }
  const lattice = densities(points, bandwidth, step, columns, rows, frame);
  const contours = contoursOf({ columns, rows, values: lattice });
  const peak = lattice.reduce((most, value) => Math.max(most, value), 0);
  const placed = (corners: readonly { column: number; row: number }[]): Point[] => corners.map(({ column, row }) => [frame.left + column * step, frame.top + row * step]);
  shares.forEach((share, i) => {
    const [low, high] = [percents[i]!, percents[i + 1]];
    const shade = color.color(low);
    const key = [name, low];
    const found = contours.rings(share * peak);
    if (display === 'lines') {
      // A ring runs on along the edge of the map, where the density does not change: a line does not.
      const lines = found.flatMap(contourLines).flatMap(({ corners, closed }) => edge.line({ points: placed(corners), closed }));
      if (lines.length === 0) return;
      drawing.mark(`${low}% of the peak density`, lines.map(({ points, closed }, k) =>
        drawing.outline({ kind: closed ? 'polygon' : 'linearPath', points }, { stroke: shade, strokeWidth: 1.5 }, [...key, k], style)));
      return;
    }
    const rings = found.map((ring) => edge.ring(placed(ring))).filter((ring) => ring.length > 2);
    if (rings.length === 0) return;
    drawing.mark(high === undefined ? `${low}% of the peak density or more` : `${low}% to ${high}% of the peak density`, [
      drawing.shape({ kind: 'path', d: ringsPath(rings) }, { fill: shade }, key, CRISP),
    ]);
  });
}

/** The density at each crossing of the lattice: a bell curve about each place, added up. `points` holds x and y in turns. */
function densities(points: readonly number[], bandwidth: number, step: number, columns: number, rows: number, { left, top }: Frame): Float64Array {
  const values = new Float64Array(columns * rows);
  const reach = REACH * bandwidth;
  /** The first line of the lattice near a place, and how much of the place's own density is left at each from there on. */
  const near = (at: number, count: number): { first: number; weights: number[] } => {
    const [first, last] = [Math.max(0, Math.ceil((at - reach) / step)), Math.min(count - 1, Math.floor((at + reach) / step))];
    const weights = Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => {
      const z = ((first + i) * step - at) / bandwidth;
      return exp((-z * z) / 2);
    });
    return { first, weights };
  };
  for (let i = 0; i < points.length; i += 2) {
    const [x, y] = [near(points[i]! - left, columns), near(points[i + 1]! - top, rows)];
    y.weights.forEach((weight, row) => {
      const start = (y.first + row) * columns + x.first;
      for (let column = 0; column < x.weights.length; column++) values[start + column]! += weight * x.weights[column]!;
    });
  }
  return values;
}
