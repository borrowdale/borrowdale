// A Voronoi series: points with the cells, edges or hull of their diagram. The diagram is worked out
// from the points where they are drawn, after the scales, so it is the one a reader sees on any axis.
// Each cell is the plot clipped by the bisector with every other point, so cells tile the plot,
// to rounding, however close the points or however nearly on one line.
import type { Point } from '@borrowdale/core';
import type { CheckedLinearAxis } from './check-axis.js';
import { Delaunay } from './delaunay.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { POINT_SIZE, solid } from './marks.js';
import { hatchable, hatched, LINE_WIDTH, type Paint } from './palette.js';
import type { Segment } from './polygon.js';
import { edgesBetween, powerDiagram } from './power-diagram.js';
import { fail } from './read.js';
import { pointTitle, type PlacedScale } from './scale.js';
import { unhandled } from './statistics/types.js';
import { markerNode } from './symbols.js';
import type { ChartNode } from './types.js';
import type { SeriesOf } from './validate.js';

type VoronoiSeries = Extract<SeriesOf<'cartesian'>, { type: 'voronoi' }>;
interface Context { drawing: Drawing; x: PlacedScale | undefined; xAxis: CheckedLinearAxis | undefined; frame: { plot: Rect } }
interface Placed<T> { entry: T; scale: PlacedScale; axis: CheckedLinearAxis }

/** Delaunator counts points within this of each other on both axes as one: 2^-52. */
const SAME_SPOT = 2.220446049250313e-16;

export function drawVoronoi({ drawing, x, xAxis, frame }: Context, { entry, scale, axis }: Placed<VoronoiSeries>, paint: Paint): void {
  const points = entry.data.map(([px, py]): Point => [x!.at(px), scale.at(py)]);
  apart(points, entry.path);
  const { plot } = frame;
  // The cells and the edges between them, worked out only for the displays that draw them.
  const box: Point[] = [[plot.left, plot.top], [plot.right, plot.top], [plot.right, plot.bottom], [plot.left, plot.bottom]];
  const voronoiCells = () => powerDiagram(points.map(([px, py]) => ({ x: px, y: py, weight: 0 })), box);
  const cells = entry.display === 'cells' ? voronoiCells() : [];
  const edge = ([x1, y1, x2, y2]: Segment, i: number): ChartNode =>
    drawing.outline({ kind: 'line', x1, y1, x2, y2 }, { stroke: paint.color }, [entry.name, 'edge', i], entry.style);
  // A hull of two points is the line between them.
  const hull = (delaunay: Delaunay): ChartNode => {
    const corners = delaunay.hullPolygon();
    return drawing.outline({ kind: corners.length === 2 ? 'linearPath' : 'polygon', points: corners },
      { stroke: paint.color, strokeWidth: LINE_WIDTH }, [entry.name, 'hull'], entry.style);
  };
  // The edges or hull, one mark before the points; a single point has neither. Cells go with their
  // points.
  const diagram = points.length < 2 ? [] : diagramOf();
  if (diagram.length > 0) drawing.mark(entry.name, diagram);
  // A cell thinner than the gap between hachure lines would show none, so it is outlined.
  points.forEach((point, i) => {
    const cell = cells[i]?.corners;
    const shape = cell && drawing.shape({ kind: 'polygon', points: cell }, hatchable(cell) ? hatched(paint) : { stroke: paint.color, fill: 'none' },
      [entry.name, 'cell', i], entry.style);
    const [px, py] = entry.data[i]!;
    drawing.mark(pointTitle(entry.name, px, py, xAxis!, axis), [
      ...(shape ? [shape] : []),
      markerNode(drawing, entry.symbol, point, POINT_SIZE, solid(paint.color), [entry.name, i], entry.style),
    ]);
  });

  function diagramOf(): ChartNode[] {
    switch (entry.display) {
      case 'cells':
        return [];
      case 'mesh':
        return edgesBetween(voronoiCells(), box).map(edge);
      case 'delaunay': {
        const delaunay = new Delaunay(new Float64Array(points.flat()));
        return [...delaunay.innerEdges().map(edge), hull(delaunay)];
      }
      case 'hull':
        return [hull(new Delaunay(new Float64Array(points.flat())))];
      default:
        return unhandled(entry.display);
    }
  }
}

/**
 * Fails at a point drawn at the same spot as another, which would have no cell of its own and which
 * the triangulation leaves out: within 2^-52 on both axes, delaunator's tolerance. Drawn positions lie at least 8 units in,
 * where doubles that close are equal, so such points are equal and sort next to each other.
 */
function apart(points: readonly Point[], path: string): void {
  const order = points.map((_, i) => i).sort((i, j) => points[i]![0] - points[j]![0] || points[i]![1] - points[j]![1] || i - j);
  order.slice(1).forEach((i, k) => {
    const j = order[k]!;
    const [[ax, ay], [bx, by]] = [points[i]!, points[j]!];
    if (Math.abs(ax - bx) <= SAME_SPOT && Math.abs(ay - by) <= SAME_SPOT) {
      fail(`${path}.data[${Math.max(i, j)}]`, `is drawn at the same spot as data[${Math.min(i, j)}]: a Voronoi diagram needs its points apart`);
    }
  });
}
