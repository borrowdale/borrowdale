import type { ColorAxis, LegendPosition, NumberFormat } from '@borrowdale/charts';
import type { SketchStyle, Seed } from '@borrowdale/core';
import type { Font } from '@borrowdale/text';
import type { ProjectionType } from './projections.js';

/** A position: longitude, then latitude, in degrees. A third number, a height, is allowed and not used. */
export type Position = readonly number[];

type GeoJsonPolygons =
  | { type: 'Polygon'; coordinates: readonly (readonly Position[])[] }
  | { type: 'MultiPolygon'; coordinates: readonly (readonly (readonly Position[])[])[] };

/** The areas a region can hold, as GeoJSON writes them. A collection holds no other collection. */
export type GeoJsonGeometry = GeoJsonPolygons | { type: 'GeometryCollection'; geometries: readonly GeoJsonPolygons[] };

/** One region of a GeoJSON map. */
export interface GeoJsonFeature {
  type: 'Feature';
  id?: string | number | undefined;
  properties?: Readonly<Record<string, unknown>> | null | undefined;
  geometry: GeoJsonGeometry;
}

/** A map as GeoJSON (RFC 7946): positions in degrees of longitude and latitude, WGS 84. */
export type GeoJson = { type: 'FeatureCollection'; features: readonly GeoJsonFeature[] } | GeoJsonFeature | GeoJsonGeometry;

type TopologyPolygons =
  | { readonly type: 'Polygon'; readonly arcs: readonly (readonly number[])[] }
  | { readonly type: 'MultiPolygon'; readonly arcs: readonly (readonly (readonly number[])[])[] };

/** One region of a TopoJSON map: each of its rings is a list of arcs, `~i` for arc `i` backwards. */
export type TopologyRegion = {
  readonly id?: string | number | undefined;
  readonly properties?: Readonly<Record<string, unknown>> | null | undefined;
} & (TopologyPolygons | { readonly type: 'GeometryCollection'; readonly geometries: readonly TopologyPolygons[] });

/** One of a topology's objects: a collection of regions, or a single one. */
export type TopologyObject = { readonly type: 'GeometryCollection'; readonly geometries: readonly TopologyRegion[] } | TopologyRegion;

/** A map as TopoJSON, which writes a border two regions share once. */
export interface Topology {
  readonly type: 'Topology';
  readonly objects: Readonly<Record<string, TopologyObject>>;
  readonly arcs: readonly (readonly Position[])[];
  /** Set when the arcs are whole steps, each from the one before it. */
  readonly transform?: { readonly scale: readonly [number, number]; readonly translate: readonly [number, number] } | undefined;
}

/** One region of a plan. */
export interface PlanRegion {
  /** What a row of a series names it by. No two regions may have the same. */
  id?: string | number | undefined;
  /** Its name, for its tooltip and its label. */
  name?: string | number | undefined;
  /**
   * Its outline as SVG path data, in the units of the plan: x to the right, y down. An outline inside another is a hole,
   * and two side by side are one region in two parts. One left open is closed with a straight line.
   */
  path: string;
}

/** A map that is no globe, such as a floor or the seats of a theatre: outlines as a drawing program writes them. */
export interface Plan {
  type: 'Plan';
  regions: readonly PlanRegion[];
}

/** How the globe is laid flat. */
export interface Projection {
  /**
   * `equalEarth` (the default) and `naturalEarth` show the whole world, `equalEarth` with every area in
   * proportion; `equirectangular` and `mercator` too, on straight lines; `orthographic` a globe seen from
   * far away; `azimuthalEqualArea` and `conicEqualArea` a continent or a country, areas in proportion.
   */
  type: ProjectionType;
  /**
   * Turns the globe before it is laid flat, by degrees of longitude, latitude and roll: `[-19, -47]` brings
   * 19° E, 47° N to the middle. Each from -180 to 180. Defaults to no turn.
   */
  rotate?: readonly [longitude: number, latitude: number, roll?: number] | undefined;
  /**
   * The two latitudes a `conicEqualArea` map keeps true, from -89 to 89: for a country, a sixth of its height
   * in from its north and south ends. Added up, they must come to at least 1 degree north or south of the
   * equator. Defaults to `[29.5, 45.5]`. Only for that projection.
   */
  parallels?: readonly [number, number] | undefined;
}

/** A box on the globe, by its edges in degrees. One whose `west` is above its `east` crosses the antimeridian. */
export interface MapBox {
  /** From -180 to 180. */
  west: number;
  /** From -90 to 90. */
  south: number;
  /** From -180 to 180, and not the same as `west`. */
  east: number;
  /** From -90 to 90, and above `south`. */
  north: number;
}

export const BORDERS = ['all', 'coast', 'none'] as const;
/**
 * Which outlines of its land a map draws: `all`; the `coast` alone, where a region meets no other; or `none`. A region as
 * large as its size has an outline of its own whichever it is.
 */
export type MapBorders = (typeof BORDERS)[number];

export const UNMATCHED = ['refuse', 'leave-out'] as const;
/** What becomes of a row whose id no region of the map has: an error, or nothing. */
export type UnmatchedRows = (typeof UNMATCHED)[number];

export const LABELS = ['none', 'name', 'value'] as const;
/** What a map writes on its regions: nothing, their names, or their values. */
export type MapLabels = (typeof LABELS)[number];

/** What every series of a map has. */
export interface MapSeriesBase {
  /**
   * Unique in the map, at most 100 characters. Names a `regions` series in the legend and in tooltips. The name of a
   * `choropleth` is not shown, as the legend shows its colour axis: say what the values are in `colorAxis.title`. Nor is
   * that of a `bivariate` series, whose two values have a title each, nor of a `cartogram` whose rows have a value. That
   * of one of sizes alone is in the legend, where one is asked for.
   */
  name: string;
  /**
   * What becomes of a row whose id no region has. Defaults to `refuse`, an error that names the row; `leave-out`
   * is for a table that covers more than the map does.
   */
  unmatched?: UnmatchedRows | undefined;
  /**
   * Core style options for the series' regions, over the map's `style`. It takes no `stroke`, as outlines are drawn in
   * the style of the map, nor, where the regions are coloured by value, a `fill`.
   */
  style?: SketchStyle | undefined;
}

/** Regions coloured by a value each, through the colour axis. */
export interface ChoroplethSeries extends MapSeriesBase {
  type: 'choropleth';
  /**
   * A value for each region, by its id; `null` where there is none. A region left out has none either: both are
   * hatched in grey. The id `1` is the same as `'1'`.
   */
  data: readonly (readonly [id: string | number, value: number | null])[];
}

/** Regions that belong together, in one colour: the members of a treaty, the areas a team looks after. */
export interface RegionsSeries extends MapSeriesBase {
  type: 'regions';
  /** The ids of its regions. */
  data: readonly (string | number)[];
  /**
   * Overrides the colour picked from the palette, which has 28 pairs of colour and hatching. A `fill` in the map's
   * `style` or the series' own replaces it in turn.
   */
  color?: string | undefined;
}

/** One of the two values of a `bivariate` series. */
export interface BivariateValue {
  /** What it is, for the legend and the tooltips, as in `Life expectancy`: at most 100 characters. */
  title: string;
  /**
   * The two values that divide its three classes, the second above the first. One equal to a break is in the class
   * above it. Left out, each class holds about a third of the regions that have both values.
   */
  breaks?: readonly number[] | undefined;
  /** How it is written in tooltips, in labels and in the legend. */
  format?: NumberFormat | undefined;
}

/**
 * Regions coloured by two values each. Each value falls into one of three classes, and each pair of classes has one of
 * nine colours, which the legend shows as a square. A map has at most one such series, and no `choropleth` beside it.
 */
export interface BivariateSeries extends MapSeriesBase {
  type: 'bivariate';
  /**
   * Two values for each region, by its id; `null` where there is none. A region without both, or left out, is hatched
   * in grey.
   */
  data: readonly (readonly [id: string | number, x: number | null, y: number | null])[];
  /** The first value of a row, which grows to the right in the legend. */
  x: BivariateValue;
  /** The second value of a row, which grows upwards in the legend. */
  y: BivariateValue;
  /**
   * Nine colours in place of the default ones: from low to high in `x`, and row by row from low to high in `y`, so that
   * the first is low in both and the last high in both.
   */
  colors?: readonly string[] | undefined;
}

/** What the sizes of a `cartogram` series are. */
export interface CartogramSize {
  /** What a size is, as in `People`: at most 100 characters. Required where the rows have a value too, as tooltips name both. */
  title?: string | undefined;
  /** How it is written in tooltips and in labels. */
  format?: NumberFormat | undefined;
}

/**
 * Regions as large as a value each: shrunk where they lie, over pale outlines of their own, until their areas stand in
 * proportion to it. The one with the most to show for its area keeps its own. No other series stands beside it, and the
 * projection has to keep areas in proportion: `equalEarth`, `azimuthalEqualArea` or `conicEqualArea`. A plan does.
 */
export interface CartogramSeries extends MapSeriesBase {
  type: 'cartogram';
  /**
   * A size for each region, by its id, 0 or more, and if wanted a value that colours it through the colour axis: in every
   * row or in none. `null` stands for none of either. A region with no size, or one of 0, shows its pale outline alone,
   * and one with a size but no value is hatched in grey.
   */
  data: readonly (readonly [id: string | number, size: number | null, value?: number | null])[];
  /** What the sizes are, and how they are written. Required, with a `title`, where the rows have a value too. */
  size?: CartogramSize | undefined;
  /** Overrides the palette's first colour, for sizes without a value. A `fill` in a `style` replaces it in turn. */
  color?: string | undefined;
}

/**
 * A series of a map. A region stands in one series at most. Releases add types: code that switches over them needs a
 * default branch.
 */
export type MapSeries = ChoroplethSeries | RegionsSeries | BivariateSeries | CartogramSeries;
export type MapSeriesType = MapSeries['type'];

/** A map: its regions on a globe laid flat, or on a plan, as outlines, coloured by value or in groups, or as large as a value. */
export interface MapSpec {
  /** From 1 to 10,000. */
  width: number;
  /** From 1 to 10,000. */
  height: number;
  title?: string | undefined;
  /** Varies the strokes. A finite number, or a string of at most 100 characters. Defaults to 1. */
  seed?: Seed | undefined;
  /** For every label, in user units, from 1 to 200. The title is 4 units larger. Defaults to 12. */
  fontSize?: number | undefined;
  /**
   * Applies to everything the map draws, under each series' own `style`. Its `fill` replaces `color` and the colours
   * of `regions` series and of a `cartogram` of sizes alone, and is an error where the regions are coloured by value. A
   * `fillStyle` other than `solid` hatches the regions. It takes no `seed`.
   */
  style?: SketchStyle | undefined;
  /**
   * The regions: GeoJSON, TopoJSON or a plan, at most 100,000 positions and 5,000 regions. Those of a plan are counted
   * once its curves are lines, and reading its paths may take at most 1,000,000 units of work. A plan fills the drawing,
   * and takes no `object`, `key`, `nameKey`, `projection`, `sphere` or `graticule`, nor a `fit` but `map`.
   */
  map: GeoJson | Topology | Plan;
  /** Which of a TopoJSON map's `objects` to draw, by a name of at most 100 characters. May be left out when it has only one. */
  object?: string | undefined;
  /**
   * The property that holds a region's id, by a name of at most 100 characters. At least one region must have
   * it, and no two the same id. Left out, the id is the feature's own.
   */
  key?: string | undefined;
  /**
   * The property that holds a region's name, which its tooltip and `labels: 'name'` show, by a name of at most
   * 100 characters. At least one region must have it. Defaults to `name`, then `NAME`.
   */
  nameKey?: string | undefined;
  /** Defaults to `{ type: 'equalEarth' }`. */
  projection?: Projection | undefined;
  /**
   * What fills the drawing: the whole `sphere`, the `map`'s regions, or a box. Defaults to `map` for a
   * `conicEqualArea` projection and to `sphere` for the others.
   */
  fit?: 'sphere' | 'map' | MapBox | undefined;
  /** Defaults to `all`. */
  borders?: MapBorders | undefined;
  /** Whether the edge of the globe is drawn, and the drawing's own edge where it cuts the globe. Defaults to true. */
  sphere?: boolean | undefined;
  /**
   * Lines of longitude and latitude: `true` (the default) draws one every 10 degrees, `step` every so many
   * degrees of each, from 1 to 90. The equator and the meridians at 0°, ±90° and 180° are always among them.
   */
  graticule?: boolean | { step: readonly [longitude: number, latitude: number] } | undefined;
  /** The colour of land in no series. Defaults to a pale green. It is an error on a map that shows values. */
  color?: string | undefined;
  /** What the regions show: from 1 to 100 series, of at most 100,000 rows in all. Left out, a map shows its regions alone. */
  series?: readonly MapSeries[] | undefined;
  /** How values become colours. Needs a `choropleth`, or a `cartogram` whose rows have a value. */
  colorAxis?: ColorAxis | undefined;
  /**
   * Where the legend stands: above the map, below it or on the right, or `none`. Defaults to `right` with a
   * `bivariate` series, to `top` with a colour axis or two `regions` series, and to `none` otherwise. Anything but
   * `none` needs `series`.
   */
  legend?: LegendPosition | undefined;
  /**
   * What is written on each region, where it fits clear of its borders: its `name` (its id where it has none), or
   * its `value`, or both of its values, which needs a series that shows values. Defaults to `name` on a
   * plan and to `none` otherwise. A region too small for it keeps its tooltip. On any map but
   * that of a `cartogram`, a label looks at its own region alone, so a region drawn over it can cover it.
   */
  labels?: MapLabels | undefined;
}

export interface LayoutMapOptions {
  /** The font every label is measured and drawn in, the title and the legend included. Defaults to Excalifont. */
  font?: Font | undefined;
}
