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
/** Which outlines a map draws: `all`; the `coast` alone, where a region meets no other; or `none`. */
export type MapBorders = (typeof BORDERS)[number];

/** A map: the outlines of its regions, on a globe laid flat. */
export interface MapSpec {
  /** From 1 to 10,000. */
  width: number;
  /** From 1 to 10,000. */
  height: number;
  title?: string | undefined;
  /** Varies the strokes. A finite number, or a string of at most 100 characters. Defaults to 1. */
  seed?: Seed | undefined;
  /** In user units, from 1 to 200. The title is 4 units larger. Defaults to 12. */
  fontSize?: number | undefined;
  /**
   * Applies to everything the map draws. Its `fill` replaces `color`, and a `fillStyle` other than `solid`
   * hatches the land. It takes no `seed`.
   */
  style?: SketchStyle | undefined;
  /** The regions: GeoJSON or TopoJSON, at most 100,000 positions and 5,000 regions. */
  map: GeoJson | Topology;
  /** Which of a TopoJSON map's `objects` to draw, by a name of at most 100 characters. May be left out when it has only one. */
  object?: string | undefined;
  /**
   * The property that holds a region's id, by a name of at most 100 characters. At least one region must have
   * it, and no two the same id. Left out, the id is the feature's own.
   */
  key?: string | undefined;
  /**
   * The property that holds a region's name, which its tooltip shows, by a name of at most 100 characters. At
   * least one region must have it. Defaults to `name`, then `NAME`.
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
  /** The land's colour. Defaults to a pale green. */
  color?: string | undefined;
}

export interface LayoutMapOptions {
  /** The font the title is measured and drawn in. Defaults to Excalifont. */
  font?: Font | undefined;
}
