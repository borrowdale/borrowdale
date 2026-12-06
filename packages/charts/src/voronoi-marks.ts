// A Voronoi series: points with the cells, edges or hull of their diagram. The diagram is worked out
// from the points where they are drawn, after the scales, so it is the one a reader sees on any axis.
import type { Point } from '@borrowdale/core';
import type { CheckedLinearAxis } from './check-axis.js';
import { Delaunay, Voronoi, type Segment } from './delaunay.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { POINT_SIZE, solid } from './marks.js';
import { hatched, LINE_WIDTH, type Paint } from './palette.js';
import { HACHURE_GAP, thickness } from './polygon.js';
import { fail } from './read.js';
import { formatAxisValue, type PlacedScale } from './scale.js';
import { unhandled } from './statistics/types.js';
import { markerNode } from './symbols.js';
import type { ChartNode } from './types.js';
import type { SeriesOf } from './validate.js';

type VoronoiSeries = Extract<SeriesOf<'cartesian'>, { type: 'voronoi' }>;
interface Context { drawing: Drawing; x: PlacedScale | undefined; xAxis: CheckedLinearAxis | undefined; frame: { plot: Rect } }
interface Placed<T> { entry: T; scale: PlacedScale; axis: CheckedLinearAxis }

export function drawVoronoi({ drawing, x, xAxis, frame }: Context, { entry, scale, axis }: Placed<VoronoiSeries>, paint: Paint): void {
  const points = entry.data.map(([px, py]): Point => [x!.at(px), scale.at(py)]);
  apart(points, entry.path);
  const delaunay = new Delaunay(new Float64Array(points.flat()));
  const { plot } = frame;
  const voronoi = new Voronoi(delaunay, [plot.left, plot.top, plot.right, plot.bottom]);
  const pointNode = (i: number): ChartNode =>
    markerNode(drawing, entry.symbol, points[i]!, POINT_SIZE, solid(paint.color), [entry.name, i], entry.style);
  const titleOf = (i: number): string => {
    const [px, py] = entry.data[i]!;
    return `${entry.name}: ${formatAxisValue(px, xAxis!)}, ${formatAxisValue(py, axis)}`;
  };
  const edge = ([x1, y1, x2, y2]: Segment, i: number, part: string): ChartNode =>
    drawing.outline({ kind: 'line', x1, y1, x2, y2 }, { stroke: paint.color }, [entry.name, part, i], entry.style);
  switch (entry.display) {
    case 'cells':
      // Each cell goes with its point, as one mark. A cell thinner than the gap between hachure lines
      // would show none, so it is outlined.
      return points.forEach((_, i) => {
        const cell = voronoi.cellPolygon(i);
        const style = cell !== undefined && thickness(cell) >= HACHURE_GAP ? hatched(paint) : { stroke: paint.color, fill: 'none' };
        const shape = cell && drawing.shape({ kind: 'polygon', points: cell }, style, [entry.name, 'cell', i], entry.style);
        drawing.mark(titleOf(i), [...(shape ? [shape] : []), pointNode(i)]);
      });
    case 'mesh':
      if (points.length > 1) drawing.mark(entry.name, voronoi.edges().map((segment, i) => edge(segment, i, 'edge')));
      break;
    case 'delaunay':
      if (points.length > 1) drawing.mark(entry.name, [...delaunay.innerEdges().map((segment, i) => edge(segment, i, 'edge')), hullNode()]);
      break;
    case 'hull':
      if (points.length > 1) drawing.mark(entry.name, [hullNode()]);
      break;
    default:
      return unhandled(entry.display);
  }
  points.forEach((_, i) => drawing.mark(titleOf(i), [pointNode(i)]));

  /** The hull's outline: a line for two points. */
  function hullNode(): ChartNode {
    const hull = delaunay.hullPolygon();
    const style = { stroke: paint.color, strokeWidth: LINE_WIDTH };
    if (hull.length === 2) {
      const [[x1, y1], [x2, y2]] = hull as [Point, Point];
      return drawing.outline({ kind: 'line', x1, y1, x2, y2 }, style, [entry.name, 'hull'], entry.style);
    }
    return drawing.outline({ kind: 'polygon', points: hull }, style, [entry.name, 'hull'], entry.style);
  }
}

/** Fails at the first point drawn at the same spot as an earlier one, which would have no cell. */
function apart(points: readonly Point[], path: string): void {
  const seen = new Map<string, number>();
  points.forEach(([px, py], i) => {
    const spot = `${px} ${py}`;
    const earlier = seen.get(spot);
    if (earlier !== undefined) fail(`${path}.data[${i}]`, `is drawn at the same spot as data[${earlier}], and a Voronoi diagram needs its points apart`);
    seen.set(spot, i);
  });
}
