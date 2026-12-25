import { describe, expect, it } from 'vitest';
import { InvalidChartError, layoutPanels, type ChartLayout, type DrawingBox, type PanelSpec, type PanelsSpec } from '@borrowdale/charts';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { titles } from './support/layout.js';

const north: Omit<MapSpec, 'width' | 'height'> = {
  map: countries, borders: 'coast', projection: { type: 'conicEqualArea', rotate: [-17, 0], parallels: [56, 68] }, fit: { west: 4, south: 54, east: 32, north: 71.5 },
  style: { roughness: 0 }, series: [{ type: 'regions', name: 'Baltic states', data: ['EST', 'LVA', 'LTU'] }],
};
/** A chart whose one band fills its plot, whatever room its labels take. */
const filled: PanelSpec = {
  axes: { x: { type: 'linear', min: 0, max: 10, title: 'x' }, y: { type: 'linear', min: 0, max: 10, title: 'y', format: { suffix: ' units' } } },
  annotations: [{ type: 'band', axis: 'x', from: 0, to: 10 }], series: [{ type: 'scatter', name: 'A', data: [[5, 5]] }],
};

/** A figure of these panels, and what it asked of the map. */
function drawnWith(panels: PanelsSpec['panels'], map: object = north): { layout: ChartLayout; box: DrawingBox } {
  const asked: DrawingBox[] = [];
  const north = (box: DrawingBox) => {
    asked.push(box);
    return layoutMap({ ...(map as MapSpec), ...box });
  };
  const layout = layoutPanels({ width: 820, height: 480, legend: 'none', style: { roughness: 0 }, panels }, { drawings: new Map([['north', north]]) });
  return { layout, box: asked[0]! };
}

const groups = ({ nodes }: ChartLayout) => nodes.flatMap((node) => (node.kind === 'group' ? [node] : []));
/** The left, right, top and bottom of a path in a group. */
const edges = (d: string, { x, y }: { x: number; y: number }): number[] => {
  const numbers = d.match(/-?\d+(?:\.\d+)?/g)!.map(Number);
  const [xs, ys] = [numbers.filter((_, i) => i % 2 === 0), numbers.filter((_, i) => i % 2 === 1)];
  return [Math.min(...xs) + x, Math.max(...xs) + x, Math.min(...ys) + y, Math.max(...ys) + y];
};
/** The edges of the first shape that a panel draws outside its marks: the band of a chart. */
const bandOf = (group: ReturnType<typeof groups>[number]) => edges(group.nodes.flatMap((node) => (node.kind === 'sketch' ? [node.sketch.paths[0]!.d] : []))[0]!, group);
/** The edges of the frame of a map, which is its last outline. */
const frameOf = (group: ReturnType<typeof groups>[number]) => edges(group.nodes.flatMap((node) => (node.kind === 'sketch' ? [node.sketch.paths[0]!.d] : [])).at(-1)!, group);

describe('a map in a figure', () => {
  it('is the map that layoutMap draws in that size, stroke by stroke', () => {
    const { layout, box } = drawnWith([{ drawing: 'north' }, { column: 1, ...filled }]);

    expect(groups(layout)[0]!.nodes).toEqual(layoutMap({ ...north, ...box }).nodes);
  });

  it('has its frame within 3 units of the plot beside it, above and below', () => {
    const [map, chart] = groups(drawnWith([{ drawing: 'north' }, { column: 1, ...filled }]).layout);
    const [[, , top, bottom], [, , plotTop, plotBottom]] = [frameOf(map!), bandOf(chart!)];

    expect(Math.abs(top! - plotTop!)).toBeLessThan(3);
    expect(Math.abs(bottom! - plotBottom!)).toBeLessThan(3);
  });

  it('has its frame within 3 units of the plot under it, on the left and the right', () => {
    const [map, chart] = groups(drawnWith([{ drawing: 'north' }, { row: 1, ...filled }]).layout);
    const [[left, right], [plotLeft, plotRight]] = [frameOf(map!), bandOf(chart!)];

    expect(Math.abs(left! - plotLeft!)).toBeLessThan(3);
    expect(Math.abs(right! - plotRight!)).toBeLessThan(3);
  });

  it('gives the figure its labels', () => {
    expect(drawnWith([{ drawing: 'north' }], { ...north, labels: 'name' }).layout.labels).toContain('Sweden');
  });

  it('keeps its tooltips', () => {
    const { layout, box } = drawnWith([{ drawing: 'north' }]);

    expect(titles({ ...layout, nodes: groups(layout)[0]!.nodes })).toEqual(titles(layoutMap({ ...north, ...box })));
  });

  it('names its place in the figure for a mistake in the map', () => {
    expect(() => drawnWith([filled, { column: 1, drawing: 'north' }], { ...north, series: [{ type: 'regions', name: 'R', data: ['XXX'] }] })).toThrow(InvalidChartError);
    expect(() => drawnWith([filled, { column: 1, drawing: 'north' }], { ...north, series: [{ type: 'regions', name: 'R', data: ['XXX'] }] })).toThrow(/^Invalid chart: panels\[1\]\.drawing is "north", which cannot be drawn: series\[0\]\.data\[0\] /);
  });

  // Every region is a mark, those of which the map says nothing too.
  it('may lie under a chart, unless the spec refuses it', () => {
    expect(() => drawnWith([{ drawing: 'north', insets: [{ left: 0.5, bottom: 0.5, ...filled }] }])).not.toThrow();
    expect(() => drawnWith([{ drawing: 'north', insets: [{ left: 0.5, bottom: 0.5, covered: 'refuse', ...filled }] }])).toThrow(/^Invalid chart: panels\[0\]\.insets\[0\] covers \d+ marks of panels\[0\], such as "/);
  });
});
