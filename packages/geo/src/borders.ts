// The borders of a map's regions, each drawn once: where two regions meet, and where one meets no other.
import type { LonLat, Path, Region } from './shapes.js';

/**
 * What an edge is: `coast`, of one region alone; `shared`, of two or more, counted once; or `hidden`, which is no border.
 * Hidden are the edges inside one region, which has them twice where a file cuts it into pieces, and those along the
 * antimeridian, where a file cuts what runs across it. Where two regions meet there, one writing it as 180° and the
 * other as -180°, the first of the two edges is shared and the other hidden.
 */
type Kind = 'coast' | 'shared' | 'hidden';

/** Where two flat fills meet, and the colour of one of them. */
export interface Seam {
  fill: string;
  line: Path;
}

/** The edges of a map by the borders they belong to, and the places they run between. */
export interface MapEdges {
  byKind: Record<Kind, readonly Edge[]>;
  places: readonly LonLat[];
}

/** An edge between two places, by their numbers, in the direction it is first used. */
interface Edge {
  from: number;
  to: number;
  /** The first region to use it, by its index. */
  region: number;
  /** The first other region to use it, or to meet it across the antimeridian. */
  other: number | undefined;
  /** Whether a region uses it again. */
  again: boolean;
  /** Whether another region runs along it the other way, and so lies on its other side. */
  between: boolean;
}

/**
 * The edges of `regions`, which match where both positions are exactly equal, in either direction. On the `globe` their
 * rings are turned, each with its area to its right, and an edge along a pole is left out: every longitude is one place
 * there, so the edge has no length. A plan has rings that run either way, no pole and no antimeridian. Takes time in
 * proportion to the number of positions.
 */
export function mapEdges(regions: readonly Region[], globe: boolean): MapEdges {
  const { places, edges, edgeAt } = edgesOf(regions);
  const byKind: Record<Kind, Edge[]> = { coast: [], shared: [], hidden: [] };
  const kindOf = globe ? onGlobe(places, edgeAt) : borderOf;
  for (const edge of edges) {
    const kind = kindOf(edge);
    if (kind !== undefined) byKind[kind].push(edge);
  }
  return { byKind, places };
}

/**
 * The edges of a kind, joined into the longest paths: one ends only where other than two edges of its kind meet, and
 * a closed one repeats its first position at the end. They are in the order the regions first use an edge of them, and
 * start out in its direction.
 */
export function pathsOf({ byKind, places }: MapEdges, kind: Kind): Path[] {
  return joined(byKind[kind], places).map(({ path }) => path);
}

/**
 * The edges of `kinds` between two flat fills, joined into paths of one colour each: that of the region that uses the
 * edge first. `fillOf` gives a region's fill by its index, or `undefined` for one that is not flat.
 */
export function seamsOf({ byKind, places }: MapEdges, kinds: readonly ('hidden' | 'shared')[], fillOf: (region: number) => string | undefined): Seam[] {
  return kinds.flatMap((kind) => {
    const between = byKind[kind].flatMap(({ from, to, region, other }) => {
      const fill = other !== undefined && fillOf(other) === undefined ? undefined : fillOf(region);
      return fill === undefined ? [] : [{ from, to, fill }];
    });
    return joined(between, places).map(({ first, path }) => ({ fill: first.fill, line: path }));
  });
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
          edges.set(keyOf(from, to), { from, to, region, other: undefined, again: false, between: false });
        } else {
          edge.again = true;
          if (edge.region !== region) edge.other ??= region;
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

/** Which borders an edge belongs to. */
const borderOf = ({ other, again }: Edge): Kind => (other !== undefined ? 'shared' : again ? 'hidden' : 'coast');

/** The same on the globe, if any. It is asked of each edge once, in order. */
function onGlobe(places: readonly LonLat[], edgeAt: Edges['edgeAt']): (edge: Edge) => Kind | undefined {
  const met = new Set<Edge>();
  return (edge) => {
    const [from, to] = [places[edge.from]!, places[edge.to]!];
    if (from[1] === to[1] && Math.abs(from[1]) === 90) return undefined;
    if (from[0] !== to[0] || Math.abs(from[0]) !== 180) return borderOf(edge);
    // Along the antimeridian, with another region on the other side: the edge used first is their border.
    const across = edgeAt([-from[0], from[1]], [-to[0], to[1]]);
    if (across !== undefined && across.region !== edge.region) {
      edge.other ??= across.region;
      if (!met.has(across)) {
        met.add(edge);
        return 'shared';
      }
    }
    // Two regions that overlap and are both cut there run along it the same way.
    return edge.between ? 'shared' : 'hidden';
  };
}

/**
 * Joins edges end to end into paths, each edge in one of them, and gives each with the first of its edges. A path ends
 * where other than two edges meet, or two of different fills.
 */
function joined<E extends { from: number; to: number; fill?: string }>(edges: readonly E[], places: readonly LonLat[]): { first: E; path: Path }[] {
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
      const next: number = indexes[end]! ^ edge;
      // Back at the edge it set out along: the path is closed.
      if (used[next] === 1 || edges[next]!.fill !== edges[edge]!.fill) break;
      edge = next;
      used[edge] = 1;
      const { from, to } = edges[edge]!;
      end = from === end ? to : from;
      through.push(end);
    }
    return through;
  };
  const paths: { first: E; path: Path }[] = [];
  edges.forEach((first, i) => {
    const { from, to } = first;
    if (used[i] === 1) return;
    used[i] = 1;
    const onwards = follow(i, to);
    const backwards = follow(i, from);
    paths.push({ first, path: [...backwards.reverse(), ...onwards].map((place) => places[place]!) });
  });
  return paths;
}
