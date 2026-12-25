// The shapes a map is made of, before and after projection.

/**
 * A place on the globe, in degrees: longitude, east positive, then latitude, north positive. Or a place on a plan, in its
 * own units: across, then down.
 */
export type LonLat = readonly [longitude: number, latitude: number];

/** A closed ring of places, its first not repeated at the end: at least 3. */
export type Ring = readonly LonLat[];

/** An area: its outer ring, then a ring for each hole in it. On a plan, all the rings of a path, as they come. */
export type Area = readonly Ring[];

/** Places joined in order: at least 2. */
export type Path = readonly LonLat[];

/** The box on the drawing a map is fitted into, by its four edges, y down. */
export interface Frame {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** One region of a map as read: what it is called and the areas it covers. */
export interface Region {
  /** The feature's id, as text, or `undefined` when the file gives none. */
  id: string | undefined;
  /** Its name, for its tooltip and its label, or `undefined` when the file gives none. */
  name: string | undefined;
  areas: readonly Area[];
  /** Where it is in the spec, as an error names it: `map.features[3]`. */
  path: string;
}
