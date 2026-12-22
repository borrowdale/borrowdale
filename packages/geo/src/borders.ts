// The borders of a map's regions, each drawn once: where two regions meet, and where one meets no other.
import type { LonLat, Path, Region } from './shapes.js';

/**
 * The edges of a map, joined into the longest paths: a path ends only where other than two edges of its
 * own kind meet, and a closed one repeats its first position at the end.
 */
export interface Borders {
  /** The edges of one region alone. */
  coast: Path[];
  /** The edges two or more regions share, each once. */
  shared: Path[];
  /**
   * The edges that are no border: those inside one region, which has them twice where a file cuts it into
   * pieces, and those along the antimeridian, where a file cuts what runs across it. Where two regions meet
   * there, one writing it as 180° and the other as -180°, the first of the two edges is shared and the other here.
   */
  hidden: Path[];
}

type Kind = keyof Borders;

/** An edge between two places, by their numbers, in the direction it is first used. */
interface Edge {
  from: number;
  to: number;
  /** The first region to use it, by its index, and whether any other does. */
  region: number;
  several: boolean;
  /** Whether a region uses it again. */
  again: boolean;
  /** Whether another region runs along it the other way, and so lies on its other side. */
  between: boolean;
}

/**
 * The borders of `regions`, whose edges match where both positions are exactly equal, in either
 * direction. Their rings are turned, each with its area to its right. The paths of each kind are in the order the regions first use an edge of them, and start
 * out in its direction. An edge along a pole is in none of them: every longitude is one place there, so
 * the edge has no length. Takes time in proportion to the number of positions.
 */
export function bordersOf(regions: readonly Region[]): Borders {
  const { places, edges, edgeAt } = edgesOf(regions);
  const byKind: Record<Kind, Edge[]> = { coast: [], shared: [], hidden: [] };
  const met = new Set<Edge>();
  for (const edge of edges) {
    const [from, to] = [places[edge.from]!, places[edge.to]!];
    let kind = kindOf(edge, from, to);
    if (alongAntimeridian(from, to)) {
      // Another region on the other side: the edge used first is their border.
      const across = edgeAt([-from[0], from[1]], [-to[0], to[1]]);
      if (across !== undefined && across.region !== edge.region && !met.has(across)) {
        met.add(edge);
        kind = 'shared';
      }
    }
    if (kind !== undefined) byKind[kind].push(edge);
  }
  return {
    coast: joined(byKind.coast, places),
    shared: joined(byKind.shared, places),
    hidden: joined(byKind.hidden, places),
  };
}

/** What the regions are made of. */
interface Edges {
  /** Every different position, in the order they are first used. */
  places: LonLat[];
  /** Every different edge, in the order they are first used. */
  edges: Edge[];
  /** The edge between two positions, in either direction, if any region has it. */
  edgeAt(from: LonLat, to: LonLat): Edge | undefined;
}

function edgesOf(regions: readonly Region[]): Edges {
  const places: LonLat[] = [];
  const numbers = new Map<string, number>();
  const nameOf = ([longitude, latitude]: LonLat): string => `${longitude},${latitude}`;
  const numberOf = (place: LonLat): number => {
    const known = numbers.get(nameOf(place));
    if (known !== undefined) return known;
    numbers.set(nameOf(place), places.length);
    return places.push(place) - 1;
  };
  const keyOf = (from: number, to: number): string => (from < to ? `${from},${to}` : `${to},${from}`);
  const edges = new Map<string, Edge>();
  regions.forEach(({ areas }, region) => {
    for (const ring of areas.flat()) {
      const around = ring.map(numberOf);
      around.forEach((from, i) => {
        const to = around[(i + 1) % around.length]!;
        const edge = edges.get(keyOf(from, to));
        if (edge === undefined) {
          edges.set(keyOf(from, to), { from, to, region, several: false, again: false, between: false });
        } else {
          edge.again = true;
          edge.several ||= edge.region !== region;
          edge.between ||= edge.region !== region && edge.from === to;
        }
      });
    }
  });
  return {
    places,
    edges: [...edges.values()],
    edgeAt(from, to) {
      const ends = [numbers.get(nameOf(from)), numbers.get(nameOf(to))] as const;
      return ends[0] === undefined || ends[1] === undefined ? undefined : edges.get(keyOf(ends[0], ends[1]));
    },
  };
}

const alongAntimeridian = ([from]: LonLat, [to]: LonLat): boolean => from === to && Math.abs(from) === 180;

/** Which borders an edge belongs to, if any. */
function kindOf({ several, again, between }: Edge, from: LonLat, to: LonLat): Kind | undefined {
  if (from[1] === to[1] && Math.abs(from[1]) === 90) return undefined;
  // Two regions that overlap and are both cut there run along it the same way.
  if (alongAntimeridian(from, to)) return between ? 'shared' : 'hidden';
  if (several) return 'shared';
  return again ? 'hidden' : 'coast';
}

/** Joins edges end to end into paths, each edge in one of them. */
function joined(edges: readonly Edge[], places: readonly LonLat[]): Path[] {
  // How many edges meet at each place, and all their indexes in one number, by exclusive or: where two
  // meet, taking away the one a path comes in by leaves the one it goes on along.
  const meeting = new Int32Array(places.length);
  const indexes = new Int32Array(places.length);
  edges.forEach(({ from, to }, i) => {
    for (const place of [from, to]) {
      meeting[place]! += 1;
      indexes[place]! ^= i;
    }
  });
  const used = new Uint8Array(edges.length);
  /** The places a path runs through from `place` on, having come in by edge `index`. */
  const follow = (index: number, place: number): number[] => {
    const through = [place];
    let [edge, end] = [index, place];
    while (meeting[end] === 2) {
      edge = indexes[end]! ^ edge;
      // Back at the edge it set out along: the path is closed.
      if (used[edge] === 1) break;
      used[edge] = 1;
      const { from, to } = edges[edge]!;
      end = from === end ? to : from;
      through.push(end);
    }
    return through;
  };
  const paths: Path[] = [];
  edges.forEach(({ from, to }, i) => {
    if (used[i] === 1) return;
    used[i] = 1;
    const onwards = follow(i, to);
    const backwards = follow(i, from);
    paths.push([...backwards.reverse(), ...onwards].map((place) => places[place]!));
  });
  return paths;
}
