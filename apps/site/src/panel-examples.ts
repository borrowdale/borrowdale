import type { DrawingBox, PanelDrawing, PanelsSpec } from '@borrowdale/charts';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import panelCases from '../../../packages/charts/test/golden/panels.json';
import mapCases from '../../../packages/geo/test/golden/panels.json';
import { countryMap } from './map-examples';

/** A map of the bundled countries in a figure: its spec, without the map and without what the figure gives it. */
export type MapInFigure = Omit<MapSpec, 'map' | keyof DrawingBox>;
/** A figure of several charts in the collection, with the maps that its spec names. */
export type PanelExample = { name: string; spec: PanelsSpec; drawings?: Record<string, MapInFigure> };

export const panelExamples = [...panelCases, ...mapCases] as unknown as PanelExample[];

/** What lays out the maps of a figure, each in the size of its place. */
export const drawingsOf = ({ drawings = {} }: PanelExample): Map<string, PanelDrawing> =>
  new Map(Object.entries(drawings).map(([name, spec]) => {
    // Asked for before the figure is laid out, which on a canvas is too late to say that the map did not load.
    const map = countryMap();
    return [name, (box) => layoutMap({ map, ...spec, ...box })];
  }));
