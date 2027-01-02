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
/** What is written on the regions of a map, beside the places of a series or in the middle of its lines: nothing, their names, or their values. */
export type MapLabels = (typeof LABELS)[number];

/** What every series of a map has. */
export interface MapSeriesBase {
  /**
   * Unique in the map, at most 100 characters. Names a `regions` series in the legend and in tooltips. The name of a
   * `choropleth` is not shown, as the legend shows its colour axis: say what the values are in `colorAxis.title`. Nor is
   * that of a `bivariate` series, whose two values have a title each, nor of a `cartogram` or a series of places or lines whose
   * rows have a value, nor of a `hexbin` or a `density`, nor of a `pie`, whose parts are named. That of a `cartogram` of
   * sizes alone is in the legend, where one is asked for.
   */
  name: string;
  /**
   * What becomes of a row whose id no region has. Defaults to `refuse`, an error that names the row; `leave-out`
   * is for a table that covers more than the map does.
   */
  unmatched?: UnmatchedRows | undefined;
  /**
   * Core style options for the series' regions, places or lines, over the map's `style`. That of regions takes no `stroke`, as
   * outlines are drawn in the style of the map. Where a value colours them it takes no `fill`, and that of a
   * `spike`, of a `route` or of a `density` in lines no `stroke`.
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
 * Where a row of places stands: at a `longitude` and a `latitude`, or on a plan at `x` and `y`; or in the middle of the
 * region whose `id` it gives. A row that gives both stands at its own place and is called after the region. One out of
 * view is left out.
 */
export interface MapPlace {
  /** In degrees, from -180 to 180, east positive. */
  longitude?: number | undefined;
  /** In degrees, from -90 to 90, north positive. */
  latitude?: number | undefined;
  /** On a plan only, in its units: how far to the right. */
  x?: number | undefined;
  /** On a plan only, in its units: how far down. */
  y?: number | undefined;
  /** The id of a region. The id `1` is the same as `'1'`. */
  id?: string | number | undefined;
  /** On one line, for its tooltip and its label. Without one, or with an empty one: the name of the region, else its id. */
  name?: string | undefined;
  /**
   * What colours it, through the colour axis: in every row of the series or in none. One of `null` is drawn in grey. The
   * colour axis serves series of one type at a time.
   */
  value?: number | null | undefined;
}

/** A place with a size. It needs a `name`, or the `id` of a region. */
export interface SizedPlace extends MapPlace {
  /** 0 or more. A place whose size is 0 or `null` is not drawn. */
  size: number | null;
}

/** What every series of places has. */
export interface PlaceSeriesBase extends MapSeriesBase {
  /** Overrides the colour picked from the palette. Not for a series whose rows have a value. */
  color?: string | undefined;
  /**
   * What is written beside each place, on the first side with room, the largest first: its `name`, or with `value` its
   * size, its `value` or both. A side that is clear of the ends of lines comes before the others. One without room keeps its
   * tooltip. Defaults to `none`.
   */
  labels?: MapLabels | undefined;
}

/** Places as dots of one size. */
export interface PointsSeries extends PlaceSeriesBase {
  type: 'points';
  data: readonly MapPlace[];
  /** How wide a dot is, from 2 to 60 units. Defaults to 5. */
  symbolSize?: number | undefined;
}

/** Places as circles whose areas follow their sizes, the larger under the smaller. */
export interface BubbleSeries extends PlaceSeriesBase {
  type: 'bubble';
  data: readonly SizedPlace[];
}

/** Places as spikes whose heights follow their sizes. */
export interface SpikeSeries extends PlaceSeriesBase {
  type: 'spike';
  data: readonly SizedPlace[];
}

/** One of the parts that the pies of a series are divided into. */
export interface PiePart {
  /** For the legend and the tooltips: at most 100 characters, unique in the series. */
  name: string;
  /** Overrides the colour picked from the palette. */
  color?: string | undefined;
}

/** A place with a value for each part of its pie. It needs a `name`, or the `id` of a region. */
export interface PiePlace extends Omit<MapPlace, 'value'> {
  /**
   * One for each of the series' `parts`, in their order, each 0 or more, or `null`. A pie is not drawn where all of them
   * are 0, or where one of them or `values` itself is `null`: the shares of its parts are then not known.
   */
  values: readonly (number | null)[] | null;
}

export const PIE_AREAS = ['same', 'total'] as const;
/** How large pies are: all the `same`, or with areas that follow the `total` of their values. */
export type PieArea = (typeof PIE_AREAS)[number];

/** A small pie on each place. A map has at most one such series. */
export interface PieSeries extends Omit<PlaceSeriesBase, 'color'> {
  type: 'pie';
  /** What the pies are divided into, from the top clockwise: 2 to 12 parts, each with its colour in the legend. */
  parts: readonly PiePart[];
  data: readonly PiePlace[];
  /** Defaults to `same`. With `total` they are on the size axis, as bubbles are. */
  area?: PieArea | undefined;
  /** How wide pies of the same area are, from 10 to 200 units. Defaults to 30. Not for an `area` of `total`. */
  symbolSize?: number | undefined;
}

/** A place where a line starts, stops or ends, as a row of `points` gives one. */
export type LinePlace = Omit<MapPlace, 'value'>;

/** A line from one place to another. */
export interface MapLine {
  /** Where it starts. */
  from: LinePlace;
  /**
   * Where it ends. Like each stop, it is neither at the place before it nor just opposite that on the globe, where every way
   * is as short. With a stop in `via`, a line can end where it starts.
   */
  to: LinePlace;
  /**
   * The stops on its way, in order: at most 1,000. Each counts as a row. A flow can pass by one that is nearer to another
   * place on its way than about half its width, or than 3.5 units where it is narrow.
   */
  via?: readonly LinePlace[] | undefined;
  /** On one line, for its tooltip and its label. Without one, or with an empty one: its two ends, as in `Budapest to London`. */
  name?: string | undefined;
  /**
   * What colours it, through the colour axis: in every row of the series or in none. One of `null` is drawn in grey. The
   * colour axis serves series of one type at a time.
   */
  value?: number | null | undefined;
}

/** A line with a size. */
export interface SizedLine extends MapLine {
  /** 0 or more. A line whose size is 0 or `null` is not drawn. */
  size: number | null;
}

export const LINKS = ['line', 'arrow'] as const;
/** What a line ends in: nothing, or an arrowhead. */
export type LineLinks = (typeof LINKS)[number];

/** What every series of lines has. They take the shortest way over the globe and the straight one on a plan, but for their `bend`. */
export interface LineSeriesBase extends MapSeriesBase {
  /** Overrides the colour picked from the palette. Not for a series whose rows have a value. */
  color?: string | undefined;
  /** What is written in the middle of each line, where it has room: its `name`, or with `value` its size, its `value` or both. Defaults to `none`. */
  labels?: MapLabels | undefined;
  /** Whether each line ends in an arrowhead. Defaults to `line` for a `route`, and to `arrow` for a `flow`. */
  links?: LineLinks | undefined;
  /**
   * How far the middle of each line is pushed to its right, as a share of its length from -0.5 to 0.5: below 0 to its left.
   * A line with stops is bent from each place to the next, by that share of each length. A wide and short line would fold
   * over itself, so the share is at most its length divided by eight times its width. Defaults to 0 for a `route`, and to
   * 0.15 for a `flow`, so that the way there and the way back part.
   */
  bend?: number | undefined;
}

/** Lines of one width, 1.8 units or as the `strokeWidth` of a `style` says. */
export interface RouteSeries extends LineSeriesBase {
  type: 'route';
  data: readonly MapLine[];
}

/** Lines as bands whose widths follow their sizes, the wider under the narrower. */
export interface FlowSeries extends LineSeriesBase {
  type: 'flow';
  data: readonly SizedLine[];
}

/** What every series that counts places has. It is only for maps that keep areas in proportion, as a `cartogram` is. */
export interface CountedSeriesBase extends MapSeriesBase {
  /** The places. Their names are not shown, and only a `hexbin` whose `reduce` is `sum` or `mean` uses their `value`. */
  data: readonly MapPlace[];
}

export const REDUCERS = ['count', 'sum', 'mean'] as const;
/** What colours a hexagon: how many places it holds, or the sum or the mean of their values. */
export type HexbinReducer = (typeof REDUCERS)[number];

/**
 * How many places lie where, as hexagons on the drawing, each coloured through the colour axis. Those without a place are
 * left out.
 */
export interface HexbinSeries extends CountedSeriesBase {
  type: 'hexbin';
  /** How wide a hexagon is from corner to corner, from 4 to 1,000 units of the drawing. Defaults to 16. */
  binWidth?: number | undefined;
  /** Defaults to `count`. The others need a `value` in the rows, and pass over one of `null`. */
  reduce?: HexbinReducer | undefined;
}

export const DENSITY_DISPLAYS = ['filled', 'lines'] as const;
/** How a density is drawn: as filled bands, or as a line at each share. */
export type DensityDisplay = (typeof DENSITY_DISPLAYS)[number];

/** How close together places lie, at shares of the highest density in view, in the colours of the colour axis. */
export interface DensitySeries extends CountedSeriesBase {
  type: 'density';
  /** Defaults to `filled`. */
  display?: DensityDisplay | undefined;
  /**
   * How far around itself a place counts, as the standard deviation of a bell curve, from 2 to 1,000 units of the drawing: a
   * larger one is smoother. Defaults to a 32nd of the drawing's shorter side.
   */
  bandwidth?: number | undefined;
  /**
   * The shares of the peak where bands begin or lines run: 2 to 12 numbers from 0.001 to 0.999, read to six decimals, each
   * above the one before. Defaults to `[0.05, 0.1, 0.2, 0.4, 0.6, 0.8]`.
   */
  shares?: readonly number[] | undefined;
}

/** How sizes become bubbles, spikes, pies or flows: one scale for the whole map, so that equal sizes are drawn equal in every series. */
export interface SizeAxis {
  /** What a size is, as in `People`: at most 100 characters. Required where the rows have a value too, as tooltips name both. */
  title?: string | undefined;
  /** How it is written in tooltips, in labels and in the legend. */
  format?: NumberFormat | undefined;
  /**
   * How wide the bubble, the pie or the flow, or how high the spike, of the largest size is, from 4 to 400 units. Defaults
   * to an eighth of the drawing's shorter side, at most 40, for a spike to a quarter of it, at most 80, and for a flow to
   * a 25th of it, at most 16.
   */
  largest?: number | undefined;
}

/**
 * A series of a map. A region stands in one series of regions at most. Releases add types: code that switches over them
 * needs a default branch.
 */
export type MapSeries = ChoroplethSeries | RegionsSeries | BivariateSeries | CartogramSeries | PointsSeries | BubbleSeries | SpikeSeries | PieSeries
  | RouteSeries | FlowSeries | HexbinSeries | DensitySeries;
export type MapSeriesType = MapSeries['type'];

/**
 * A map: its regions on a globe laid flat, or on a plan, as outlines, coloured by value or in groups, or as large as a
 * value, and what is shown of places on it and of the ways between them.
 */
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
   * of `regions` series, of places, of flows, of the parts of pies and of a `cartogram` of sizes alone, and is an error where values colour
   * regions, places or lines, or places are counted. A `fillStyle` other than `solid` hatches the regions. It takes no `seed`.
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
  /** The colour of land in no series. Defaults to a pale green. It is an error on a map whose regions show values. */
  color?: string | undefined;
  /** What the map shows: from 1 to 100 series, of at most 100,000 rows in all. Left out, a map shows its regions alone. */
  series?: readonly MapSeries[] | undefined;
  /**
   * How values become colours. Needs a `choropleth`, or a `cartogram` or a series of places or lines whose rows have a value, or
   * a `hexbin` or a `density`. For a `density` it takes, beside its `type`, a `title` and a `scheme` or `stops`, and no
   * more: its classes are the shares.
   */
  colorAxis?: ColorAxis | undefined;
  /** How sizes become bubbles, spikes, pies or flows. Needs a `bubble`, a `spike` or a `flow` series, or a `pie` whose `area` is `total`. */
  sizeAxis?: SizeAxis | undefined;
  /**
   * Where the legend stands: above the map, below it or on the right, or `none`. Defaults to `right` with a
   * `bivariate`, a `bubble`, a `spike` or a `flow` series or pies by their `total`, unless a colour axis is too wide for that
   * side, to `top` with a colour axis, or with two or more groups, series of places or lines and parts of pies to name, and to `none`
   * otherwise. Anything but `none` needs `series`.
   */
  legend?: LegendPosition | undefined;
  /**
   * What is written on each region, where it fits clear of its borders: its `name` (its id where it has none), or
   * its `value`, or both of its values, which needs a `choropleth`, a `bivariate` or a `cartogram`. Defaults to `name`
   * on a plan and to `none` otherwise. A region too small for it keeps its tooltip. A label keeps clear of bubbles,
   * spikes and pies and of the ends of lines, and lies over routes and flows. On any map but that of a `cartogram` it
   * looks at its own region alone, so a region drawn over it can cover it.
   */
  labels?: MapLabels | undefined;
}

export interface LayoutMapOptions {
  /** The font every label is measured and drawn in, the title and the legend included. Defaults to Excalifont. */
  font?: Font | undefined;
}
