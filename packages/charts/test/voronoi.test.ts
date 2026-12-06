import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartSpec, type VoronoiDisplay, type VoronoiSeries } from '@borrowdale/charts';
import { legendEntries } from '../src/layout.js';
import { checkChart } from '../src/validate.js';
import { laying, shapesOf, titles } from './support/layout.js';

// Every chart here is 400 by 300, on axes of 0 to 100 across and 0 to 60 up.
const AXES = { x: { type: 'linear', min: 0, max: 100 }, y: { type: 'linear', min: 0, max: 60 } };
function voronoi(data: readonly (readonly [number, number])[], options: object = {}): ChartSpec {
  return { width: 400, height: 300, legend: 'none', axes: AXES, series: [{ type: 'voronoi', name: 'S', data, ...options }] } as ChartSpec;
}
const THREE = [[10, 10], [50, 50], [90, 20]] as const;
// Drawn about a third of a unit from each neighbour, the middle point's cell is thinner than a hachure gap.
const CROWDED = [[49.9, 30], [50, 30], [50.1, 30]] as const;
/** How many paths each shape of the mark titled `title` is drawn with: a hatched shape has two. */
const pathCounts = (spec: ChartSpec, title: string) =>
  shapesOf(layoutChart(spec), title).map((node) => (node.kind === 'sketch' ? node.sketch.paths.length : 0));
const legendLines = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.line);
// Typed by the public names, so the check fails without their exports.
const HULL: VoronoiDisplay = 'hull';
const HULLS: VoronoiSeries = { type: 'voronoi', name: 'B', display: HULL, data: THREE };
// 1,000 points spread over the axes, none on another: x steps through every tenth, y through 600 spots.
const THOUSAND = Array.from({ length: 1000 }, (_, i) => [((i * 7919) % 1000) / 10, ((i * 104729) % 600) / 10] as const);

describe('voronoi series', () => {
  it('draws each point with its cell, as one mark', () => {
    expect(titles(layoutChart(voronoi(THREE)))).toEqual(['S: 10, 10', 'S: 50, 50', 'S: 90, 20']);
  });

  it('hatches a cell and fills its point', () => {
    expect(pathCounts(voronoi(THREE), 'S: 50, 50')).toEqual([2, 2]);
  });

  it('outlines a cell thinner than the gap between hachure lines', () => {
    expect(pathCounts(voronoi(CROWDED), 'S: 50, 30')).toEqual([1, 2]);
  });

  it('draws the mesh as one mark, before the points', () => {
    expect(titles(layoutChart(voronoi(THREE, { display: 'mesh' })))).toEqual(['S', 'S: 10, 10', 'S: 50, 50', 'S: 90, 20']);
  });

  it('draws the hull of two points as a line', () => {
    expect(pathCounts(voronoi([[10, 10], [90, 50]], { display: 'hull' }), 'S')).toEqual([1]);
  });

  it('gives one point the whole plot', () => {
    expect(laying(voronoi([[30, 30]]))).not.toThrow();
  });

  it('draws no marks for no points', () => {
    expect(titles(layoutChart(voronoi([])))).toEqual([]);
  });

  it('shows filled cells as a box in the legend, and edges as a line', () => {
    expect(legendLines({ ...voronoi(THREE), series: [{ type: 'voronoi', name: 'A', data: THREE }, HULLS] } as ChartSpec)).toEqual([false, true]);
  });

  it('rejects two points drawn at the same spot', () => {
    expect(laying(voronoi([[1, 1], [5, 5], [1, 1]]))).toThrow(
      'Invalid chart: series[0].data[2] is drawn at the same spot as data[0], and a Voronoi diagram needs its points apart');
  });

  it('rejects a display it does not draw', () => {
    expect(laying(voronoi(THREE, { display: 'web' }))).toThrow('Invalid chart: series[0].display must be one of cells, mesh, delaunay, hull, got "web"');
  });

  // The README's measure: 1,000 points' cells fit the drawing budget.
  it('draws the cells of 1,000 points on an 800 × 600 chart', () => {
    expect(laying({ ...voronoi(THOUSAND), width: 800, height: 600 })).not.toThrow();
  });

  it('rejects more than 1,000 points', () => {
    expect(laying(voronoi(Array(1001).fill([1, 1])))).toThrow('Invalid chart: series[0].data must have 0 to 1000 entries, got 1001');
  });
});
