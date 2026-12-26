// The edges of GeoJSON (RFC 7946) are straight in longitude and latitude, and those of the projections here
// great circles: between two places on the 49th parallel, the great circle runs well north of it. Places
// added along an edge keep it where the file has it.
import type { Added } from './added.js';
import type { LonLat } from './shapes.js';

// The most degrees of longitude, and of latitude, between two places, however small the map is drawn.
const STEP = 2;
// Steps that rounding has made longer are not divided again.
const ROUNDING = 1e-9;

/**
 * The places, joined by edges that are straight in longitude and latitude: with more places along each edge
 * longer than `step` degrees of either, 2° or less, at even steps of at most that. An edge along a meridian is straight as it is, and gets
 * one on the equator when it runs from pole to pole. `closed` says whether the last place is joined to the first,
 * and `added` counts the new places over the whole map. An edge gives the same places, to the bit, whichever way it
 * runs, and places that have been through here once come back as they are.
 *
 * An edge that spans more than 180° goes the short way, over the antimeridian: that is how a file writes a
 * coast that crosses it without being cut there. Only one from -180° to 180°, which the short way would
 * leave without a length, goes all the way round.
 */
export function straightened(places: readonly LonLat[], closed: boolean, added: Added, step = STEP): LonLat[] {
  return places.flatMap((place, i) => {
    const next = places[i + 1] ?? (closed ? places[0]! : place);
    return [place, ...between(place, next, added, Math.min(step, STEP))];
  });
}

/** The places to add between two, in order. */
function between(a: LonLat, b: LonLat, added: Added, step: number): LonLat[] {
  // Worked out from the same end whichever way the edge runs.
  const backwards = b[0] < a[0];
  let [from, to] = backwards ? [b, a] : [a, b];
  const over = to[0] - from[0] > 180 && to[0] - from[0] < 360;
  if (over) [from, to] = [to, [from[0] + 360, from[1]]];
  const [span, rise] = [to[0] - from[0], to[1] - from[1]];
  const stepsOf = (degrees: number): number => Math.max(1, Math.ceil(degrees / step - ROUNDING));
  // From pole to pole every meridian is as short, so the edge needs a place on its own.
  const steps = span === 0 ? (Math.abs(rise) === 180 ? 2 : 1) : Math.max(stepsOf(span), stepsOf(Math.abs(rise)));
  added.take(steps - 1);
  const places: LonLat[] = [];
  for (let i = 1; i < steps; i++) {
    const longitude = from[0] + (span * i) / steps;
    places.push([longitude > 180 ? longitude - 360 : longitude, from[1] + (rise * i) / steps]);
  }
  return backwards !== over ? places.reverse() : places;
}
