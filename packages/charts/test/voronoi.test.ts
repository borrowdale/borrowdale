import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartLayout, type ChartSpec, type VoronoiDisplay, type VoronoiSeries } from '@borrowdale/charts';
import { legendEntries } from '../src/layout.js';
import { checkChart } from '../src/validate.js';
import { firstPath, laying, pathCounts, shapesOf, titles } from './support/layout.js';

// Every chart here is 400 by 300, on axes of 0 to 100 across and 0 to 60 up.
const AXES = { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 60 } };
function voronoi(data: readonly (readonly [number, number])[], options: object = {}): ChartSpec {
  return { width: 400, height: 300, legend: 'none', axes: AXES, series: [{ type: 'voronoi', name: 'S', data, ...options }] } as ChartSpec;
}
const THREE = [[10, 10], [50, 50], [90, 20]] as const;
// Drawn about a third of a unit from each neighbour, the middle point's cell is thinner than a hachure gap.
const CROWDED = [[49.9, 30], [50, 30], [50.1, 30]] as const;
const legendLines = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.line);
// Typed by the public names, so the check fails without their exports.
const HULL: VoronoiDisplay = 'hull';
const HULLS: VoronoiSeries = { type: 'voronoi', name: 'B', display: HULL, data: THREE };
// The linear twins of the log and time axes below: the same three points at 0, 1 and 2 across.
const LINEAR_TWIN = { type: 'linear', min: 0, max: 2, hidden: true };
const TWIN = { log: [[0, 10], [1, 30], [2, 50]], time: [[0, 10], [1, 30], [2, 50]] } as const;
const TWIN_TITLE = { log: 'S: 1, 30', time: 'S: 1, 30' };
// 1,000 points spread over the axes, none on another: x steps through every tenth, y through 600 spots.
const THOUSAND = Array.from({ length: 1000 }, (_, i) => [((i * 7919) % 1000) / 10, ((i * 104729) % 600) / 10] as const);
// The first point's cell runs from the plot's edge to the bisector at 0.75, under 4 units wide.
const BY_THE_EDGE = [[0.5, 30], [1, 30], [60, 30]] as const;
// A 3 by 3 grid: four cells meet at each corner inside it, where rounding leaves edges a few units in
// the last place long.
const GRID = [[20, 12], [20, 30], [20, 48], [50, 12], [50, 30], [50, 48], [80, 12], [80, 30], [80, 48]] as const;
// Four points whose triangulation has one edge inside its hull.
const FOUR = [[10, 10], [50, 50], [90, 20], [50, 5]] as const;
// Nearly on one line, and a few millionths apart: each once gave a cell of 2 corners.
const AXES_100 = { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 100 } } as const;
const ALMOST_IN_LINE = [[10, 10], [20, 20], [30, 30.0000000000003], [55, 55]] as const;
const HUDDLED = [[50, 50], [50.000001, 50], [50.000002, 50], [50.000001, 50.000001], [10, 10]] as const;
/** How many points are drawn with a cell: their marks hold the cell and the point. */
const withCells = (layout: ChartLayout) => layout.nodes.filter((node) => node.kind === 'mark' && node.nodes.length === 2).length;
/** The path data of the last shape of the mark titled `title`. */
const lastPath = (layout: ChartLayout, title: string) => {
  const last = shapesOf(layout, title).at(-1);
  return last?.kind === 'sketch' ? last.sketch.paths[0]!.d : '';
};

describe('voronoi series', () => {
  it('draws each point with its cell, as one mark', () => {
    expect(titles(layoutChart(voronoi(THREE)))).toEqual(['S: 10, 10', 'S: 50, 50', 'S: 90, 20']);
  });

  it('hatches a cell and fills its point', () => {
    expect(pathCounts(layoutChart(voronoi(THREE)), 'S: 50, 50')).toEqual([2, 2]);
  });

  it('outlines a cell thinner than the gap between hachure lines', () => {
    expect(pathCounts(layoutChart(voronoi(CROWDED)), 'S: 50, 30')).toEqual([1, 2]);
  });

  it('draws each point with its own cell', () => {
    expect(pathCounts(layoutChart(voronoi(BY_THE_EDGE)), 'S: 0.5, 30')).toEqual([1, 2]);
    expect(pathCounts(layoutChart(voronoi(BY_THE_EDGE)), 'S: 60, 30')).toEqual([2, 2]);
  });

  it.each([
    ['nearly on one line', ALMOST_IN_LINE],
    ['a few millionths apart', HUDDLED],
  ])('draws the cells of points %s', (_, data) => {
    expect(withCells(layoutChart({ ...voronoi(data), height: 400, axes: AXES_100 }))).toBe(data.length);
  });

  it('draws the mesh as one mark, before the points', () => {
    expect(titles(layoutChart(voronoi(THREE, { display: 'mesh' })))).toEqual(['S', 'S: 10, 10', 'S: 50, 50', 'S: 90, 20']);
  });

  it('draws a mesh edge for each pair of cells that meet, and no cells', () => {
    expect(pathCounts(layoutChart(voronoi(FOUR, { display: 'mesh' })), 'S')).toEqual([1, 1, 1, 1, 1]);
    expect(pathCounts(layoutChart(voronoi(FOUR, { display: 'mesh' })), 'S: 50, 50')).toEqual([2]);
  });

  it('draws the 12 edges of a 3 by 3 grid\'s mesh', () => {
    expect(pathCounts(layoutChart(voronoi(GRID, { display: 'mesh' })), 'S')).toHaveLength(12);
  });

  it('draws the edges inside the hull, then the hull, and no cells', () => {
    expect(pathCounts(layoutChart(voronoi(FOUR, { display: 'delaunay' })), 'S')).toEqual([1, 1]);
    expect(lastPath(layoutChart(voronoi(FOUR, { display: 'delaunay' })), 'S')).toBe(firstPath(layoutChart(voronoi(FOUR, { display: 'hull' })), 'S'));
    expect(pathCounts(layoutChart(voronoi(FOUR, { display: 'delaunay' })), 'S: 50, 50')).toEqual([2]);
  });

  it('triangulates two points as the line between them', () => {
    expect(pathCounts(layoutChart(voronoi([[10, 10], [90, 50]], { display: 'delaunay' })), 'S')).toEqual([1]);
  });

  it('draws no hull for one point', () => {
    expect(titles(layoutChart(voronoi([[30, 30]], { display: 'hull' })))).toEqual(['S: 30, 30']);
  });

  it('draws the hull of two points as a line', () => {
    expect(pathCounts(layoutChart(voronoi([[10, 10], [90, 50]], { display: 'hull' })), 'S')).toEqual([1]);
  });

  it('draws one point with its cell', () => {
    expect(pathCounts(layoutChart(voronoi([[30, 30]])), 'S: 30, 30')).toEqual([2, 2]);
  });

  it('draws no marks for no points', () => {
    expect(titles(layoutChart(voronoi([])))).toEqual([]);
  });

  it('shows filled cells as a box in the legend, and edges as a line', () => {
    expect(legendLines({ ...voronoi(THREE), series: [{ type: 'voronoi', name: 'A', data: THREE }, HULLS] } as ChartSpec)).toEqual([false, true]);
  });

  it('rejects two points drawn at the same spot', () => {
    expect(laying(voronoi([[1, 1], [5, 5], [1, 1]]))).toThrow(
      'Invalid chart: series[0].data[2] is drawn at the same spot as data[0]: a Voronoi diagram needs its points apart');
  });

  // Neither copy comes first across the plot.
  it('rejects two points drawn at the same spot after another', () => {
    expect(laying(voronoi([[5, 5], [1, 1], [5, 5]]))).toThrow(
      'Invalid chart: series[0].data[2] is drawn at the same spot as data[0]: a Voronoi diagram needs its points apart');
  });

  it('rejects a display it does not draw', () => {
    expect(laying(voronoi(THREE, { display: 'web' }))).toThrow('Invalid chart: series[0].display must be one of cells, mesh, delaunay, hull, got "web"');
  });

  // The README's measure: 1,000 points' cells fit the drawing budget.
  it.each([[800, 600], [1600, 1200]])('draws the cells of 1,000 points on a %i × %i chart', (width, height) => {
    expect(laying({ ...voronoi(THOUSAND), width, height })).not.toThrow();
  });

  // A log axis places 1, 10 and 100 where a linear one places 0, 1 and 2, and a time axis three days
  // as a linear one places 0, 1 and 2 days in milliseconds: with the axes hidden, the cells are alike.
  it.each([
    ['log', { type: 'log', min: 1, max: 100, hidden: true }, [[1, 10], [10, 30], [100, 50]], 'S: 10, 30'],
    ['time', { type: 'time', min: '2026-01-01', max: '2026-01-03', hidden: true }, [['2026-01-01', 10], ['2026-01-02', 30], ['2026-01-03', 50]], 'S: 2026-01-02, 30'],
  ] as const)('places its cells where a %s axis draws the points', (_, x, data, title) => {
    expect(firstPath(layoutChart({ ...voronoi([]), axes: { ...AXES, x }, series: [{ type: 'voronoi', name: 'S', data }] } as ChartSpec), title))
      .toBe(firstPath(layoutChart({ ...voronoi([]), axes: { ...AXES, x: LINEAR_TWIN }, series: [{ type: 'voronoi', name: 'S', data: TWIN[x.type] }] } as ChartSpec), TWIN_TITLE[x.type]));
  });

  it('rejects more than 1,000 points', () => {
    expect(laying(voronoi(Array(1001).fill([1, 1])))).toThrow('Invalid chart: series[0].data must have 0 to 1000 entries, got 1001');
  });
});
