// Which side of a ring is its inside. On a globe either could be: a ring has no outside. GeoJSON (RFC 7946)
// asks for outer rings that run counterclockwise, many files have them the other way, and the projections
// here take what lies to the right of a ring for its inside.
import type { Added } from './added.js';
import { PI, RADIANS } from './math.js';
import type { Area, Ring } from './shapes.js';
import { MIN_AREA, sweepOf, type Sweep } from './sphere.js';
import { straightened } from './straight.js';

const HALF_GLOBE = 2 * PI;
// How much more than half the globe an area may hold: the great circles between places 2° apart along a parallel
// bulge to the pole, by half as much for a band from 30° S to 30° N.
const BULGE = 1e-3;

/** A ring of a file and what it encloses. */
interface Swept extends Sweep {
  ring: Ring;
}

/**
 * The area with its rings turned the way the projections need, whichever way the file has them: the outer
 * one so that it holds what lies inside it on a flat map of longitude and latitude, each hole the other way.
 * A ring that runs round the globe, and so has a pole on either side, holds the smaller side; an outer ring and
 * a hole that both do hold the band between them.
 *
 * Else what is wrong with it, as an error says it: which side a file means by a ring that holds more than half of
 * the globe on that flat map cannot be told, nor what it means by a hole that does not fit into its area.
 * `added` counts the places added along the edges, which are straight here as `straightened` makes them.
 */
export function wound(area: Area, added: Added): Area | string {
  // A ring's own sweep is that flat area. Measuring it takes no place inside the ring to look up on the globe,
  // which in a sliver can fall outside: the great circles of its edges bulge past one another.
  const [outer, ...holes] = area.map((ring): Swept => ({ ring, ...flatSweep(ring, added) })) as [Swept, ...Swept[]];
  const round = holes.filter(({ turns }) => turns !== 0);
  if (outer.turns !== 0 && round.length > 1) return 'has more than one hole that runs round the globe';
  const across = outer.turns === 0 ? undefined : round[0];
  const size = across === undefined ? enclosed(outer) : Math.abs(southOf(outer) - southOf(across));
  if (size > HALF_GLOBE + BULGE) {
    return 'has an area of more than half the globe, which cannot be told from the rest of it: draw the sea with sphere';
  }
  if (holes.reduce((sum, hole) => (hole === across ? sum : sum + enclosed(hole)), 0) > size + MIN_AREA) {
    return 'has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several';
  }
  // Led down the cut to the pole and back, the outer ring does not run round the globe, and the hole does.
  if (round.length > 0 && across === undefined) {
    return 'has a hole that runs round the globe in an area that does not: cut both at 180°, or neither';
  }
  return [outer, ...holes].map((swept) => {
    // Running east round the globe a ring has the south on its right. Of a band's two, the northern one does.
    const other = swept === outer ? across : swept === across ? outer : undefined;
    const rightWay = other === undefined
      ? holdsItsRight(swept) === (swept === outer)
      : swept.turns > 0 === southOf(swept) > southOf(other);
    return rightWay ? swept.ring : [...swept.ring].reverse();
  });
}

const flatSweep = (ring: Ring, added: Added): Sweep =>
  sweepOf(straightened(ring, true, added).map(([longitude, latitude]) => [longitude * RADIANS, latitude * RADIANS]));

/** How much of the globe lies south of a ring that runs round it. */
const southOf = ({ area }: Sweep): number => Math.abs(area);

/** How much of the globe a ring encloses on its own, the smaller side for one that runs round it. */
const enclosed = (sweep: Sweep): number => (sweep.turns === 0 ? Math.abs(sweep.area) : Math.min(southOf(sweep), 2 * HALF_GLOBE - southOf(sweep)));

/** Whether what a ring encloses on its own lies to its right. */
function holdsItsRight({ area, turns }: Sweep): boolean {
  if (turns === 0) return area >= 0;
  const right = turns > 0 ? area : 2 * HALF_GLOBE + area;
  return right <= HALF_GLOBE;
}
