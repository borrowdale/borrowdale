// Reading a plan: regions as SVG path data, in units of its own, as a drawing program writes them. Curves become lines
// here, so that all the rest of a map sees rings of places, as it does for a map of the globe.
import { fail, fields, probe, show, type Check } from '@borrowdale/charts/internal';
import { Budget } from '@borrowdale/core';
import { readPath, type PathOutline } from '@borrowdale/core/internal';
import { eachOf, label, onOneLine, openRing, type Limits } from './map-file.js';
import type { LonLat, Region, Ring } from './shapes.js';

// The work of reading the paths of a plan, in the units drawing is counted in. 100,000 places written as lines take half of it.
const MAX_WORK = 1_000_000;
// How far a curve may be from the lines drawn for it, in units of the drawing.
const WITHIN = 0.1;
// How many steps a plan has along its longer side, of the grid on which places are one. Two regions draw the curve they
// share from either end, and rounding takes its places apart by far less than a step. Their number is not a round one, so
// that no place written with a few decimals lies where one ends and the next begins.
const STEPS = 493_827_156.04;

interface Outlined extends Pick<Region, 'id' | 'name' | 'path'> {
  outlines: PathOutline[];
}

type Extent = PathOutline['extent'];
const stepOver = ([left, right, top, bottom]: Extent): number => Math.max(right - left, bottom - top) / STEPS;

/** The ring round `places`, whose last joins its first, or nothing where all of it lies within `step` of a line. */
const ringRound = (places: readonly LonLat[], step: number): Ring | undefined => openRing([...places, places[0]!], (ring) => onOneLine(ring, step));

/** Whether an outline has anything inside it, as a line, or one there and back, does not. */
const encloses = ({ corners, extent }: PathOutline): boolean => ringRound(corners(), stepOver(extent)) !== undefined;

/**
 * The regions of the plan at `path`, whose places are across and down in its own units. `size` is that of the drawing,
 * which says how finely curves are drawn. A region has one area with all the rings of its path: a place is in it where an
 * odd number of them run round it.
 */
export function readPlan(path: string, raw: unknown, size: { width: number; height: number }, limits: Limits): Region[] {
  const r = fields(path, raw);
  r.allow(['type', 'regions']);
  const work = new Budget(MAX_WORK);
  const outlined: Check<Outlined> = (at, value) => {
    const region = fields(at, value);
    region.allow(['id', 'name', 'path']);
    return {
      id: region.optional('id', label),
      name: region.optional('name', label),
      path: at,
      outlines: region.required('path', (place, d) => {
        if (typeof d !== 'string') fail(place, `must be a string of SVG path data, got ${show(d)}`);
        return probe(place, () => readPath(d, work)).filter(encloses);
      }),
    };
  };
  const read = r.required('regions', eachOf(1, 'region', outlined, limits.regions));
  // Of the outlines to be drawn alone: a stray line far away would leave the curves of the others coarse.
  const extent = read.flatMap(({ outlines }) => outlines).reduce<Extent>(
    ([l, r, t, b], { extent: [left, right, top, bottom] }) => [Math.min(l, left), Math.max(r, right), Math.min(t, top), Math.max(b, bottom)],
    [Infinity, -Infinity, Infinity, -Infinity],
  );
  const [left, right, top, bottom] = extent;
  const nothing = (): never => fail(path, 'has no region that encloses anything');
  const scale = Math.min(size.width / (right - left), size.height / (bottom - top));
  // No number scales up what is next to nothing wide.
  if (!(right > left && bottom > top && scale < Infinity)) nothing();
  const within = WITHIN / scale;
  const step = stepOver(extent);
  const places = new Map<string, LonLat>();
  const placeAt = (at: LonLat): LonLat => {
    const key = `${Math.round(at[0] / step)},${Math.round(at[1] / step)}`;
    const known = places.get(key);
    if (known === undefined) places.set(key, at);
    return known ?? at;
  };
  const regions = read.map(({ id, name, path: at, outlines }) => {
    const flat = probe(`${at}.path`, () => outlines.map((outline) => outline.flattened(within)));
    const rings = flat.map((line) => ringRound(line.map(placeAt), step)).filter((ring) => ring !== undefined);
    limits.positions(rings.reduce((sum, ring) => sum + ring.length, 0));
    return { id, name, path: at, areas: rings.length === 0 ? [] : [rings] };
  });
  return regions.some(({ areas }) => areas.length > 0) ? regions : nothing();
}
