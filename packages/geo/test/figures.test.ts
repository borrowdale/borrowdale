import { describe, expect, it } from 'vitest';
import type { ChartLayout, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { askedOf, figure, groupsOf, layingPanels, linePanel, plotsOf } from '../../charts/test/support/panels.js';
import { reach, shapes } from './support/layout.js';

const north: Omit<MapSpec, 'width' | 'height'> = {
  map: countries, borders: 'coast', projection: { type: 'conicEqualArea', rotate: [-17, 0], parallels: [56, 68] }, fit: { west: 4, south: 54, east: 32, north: 71.5 },
  style: { roughness: 0 }, series: [{ type: 'regions', name: 'Baltic states', data: ['EST', 'LVA', 'LTU'] }],
};
const size = { width: 820, height: 480, legend: 'none' } as const;
const map: PanelsSpec['panels'][number] = { drawing: 'north' };
/** A chart whose labels take room on its left and below it. */
const chart: PanelSpec = linePanel('A', { title: 'x' }, { title: 'y', format: { suffix: ' units' } });

/** The finished drawing of this map in the box it is asked for. */
const northAs = (spec: object) => ({ north: (box: object) => layoutMap({ ...(spec as MapSpec), ...box }) });
const figureWith = (panels: PanelsSpec['panels'], spec: object = north) => figure(panels, size, northAs(spec));
const layingWith = (panels: unknown[], spec: object = north) => layingPanels(panels, size, northAs(spec));

/** The edges of the frame of a map, which is its last shape, in the figure. */
function frameOf(layout: ChartLayout): { left: number; right: number; top: number; bottom: number } {
  const { x, y, nodes } = groupsOf(layout)[0]!;
  const [left, top, right, bottom] = reach([shapes({ ...layout, nodes }).at(-1)!]);
  return { left: left + x, right: right + x, top: top + y, bottom: bottom + y };
}
/** The plot of the chart, which comes after the map. */
const plotOf = (layout: ChartLayout) => plotsOf({ ...layout, nodes: groupsOf(layout).slice(1) })[0]!;

const unknown = { ...north, series: [{ type: 'regions', name: 'R', data: ['XXX'] }] };

describe('a map in a figure', () => {
  it('is the map that layoutMap draws in that size, stroke by stroke', () => {
    const panels = [map, { column: 1, ...chart }];
    const [box] = askedOf(panels, ['north'], size);

    expect(groupsOf(figureWith(panels))[0]!.nodes).toEqual(layoutMap({ ...north, ...box! }).nodes);
  });

  it('has its frame within 3 units of the plot beside it, above and below', () => {
    const layout = figureWith([map, { column: 1, ...chart }]);

    expect(Math.abs(frameOf(layout).top - plotOf(layout).top)).toBeLessThan(3);
    expect(Math.abs(frameOf(layout).bottom - plotOf(layout).bottom)).toBeLessThan(3);
  });

  it('has its frame within 3 units of the plot under it, on the left and the right', () => {
    const layout = figureWith([map, { row: 1, ...chart }]);

    expect(Math.abs(frameOf(layout).left - plotOf(layout).left)).toBeLessThan(3);
    expect(Math.abs(frameOf(layout).right - plotOf(layout).right)).toBeLessThan(3);
  });

  it('gives the figure its labels', () => {
    expect(figureWith([map], { ...north, labels: 'name' }).labels).toContain('Sweden');
  });

  it('names its place in the figure for a mistake in the map', () => {
    expect(layingWith([chart, { column: 1, ...map }], unknown)).toThrow(/^Invalid chart: panels\[1\]\.drawing is "north", which cannot be drawn: series\[0\]\.data\[0\] /);
  });

  // Every region is a mark, those of which the map says nothing too.
  it('may lie under a chart, unless the spec refuses it', () => {
    expect(layingWith([{ ...map, insets: [{ left: 0.5, bottom: 0.5, ...chart }] }])).not.toThrow();
    expect(layingWith([{ ...map, insets: [{ left: 0.5, bottom: 0.5, covered: 'refuse', ...chart }] }])).toThrow(/^Invalid chart: panels\[0\]\.insets\[0\] covers \d+ marks of panels\[0\], such as "/);
  });
});
