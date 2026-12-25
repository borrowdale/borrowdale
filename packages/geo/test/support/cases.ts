import type { LayoutPanelsOptions, PanelsSpec } from '@borrowdale/charts';
import { layoutMap, type GeoJson, type MapSpec, type Plan, type Topology } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import corpus from '../golden/corpus.json' with { type: 'json' };
import maps from '../golden/maps.json' with { type: 'json' };
import panels from '../golden/panels.json' with { type: 'json' };

/** What a golden holds of a map. */
export type Golden = { svg: string; missing: string[] };

/** The maps the corpus names: the country map the package ships, and small invented ones. */
export const MAPS = { countries, ...maps } as unknown as Record<string, GeoJson | Topology | Plan>;

/** Every corpus case, its map in place of the map's name. */
export const cases = corpus.map(({ name, map, spec }) => ({ name, spec: { ...spec, map: MAPS[map]! } as unknown as MapSpec }));

/** A map of the bundled countries in a figure of several charts: its spec without the map, and without what the figure gives it. */
type MapInFigure = Omit<MapSpec, 'map' | 'width' | 'height' | 'seed' | 'fontSize'>;

/** Every recorded figure that holds maps, with the maps its spec names. The goldens hold them after the maps. */
export const figures = panels as unknown as { name: string; spec: PanelsSpec; drawings: Record<string, MapInFigure> }[];

/** The functions that draw these maps, as `layoutPanels` takes them. */
export const drawn = (drawings: Record<string, MapInFigure>): LayoutPanelsOptions['drawings'] =>
  new Map(Object.entries(drawings).map(([name, map]) => [name, (box) => layoutMap({ map: countries, ...map, ...box })]));
