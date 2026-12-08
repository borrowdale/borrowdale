// Draws a tangled tree: each node in a level by its longest path from a root (a node no edge reaches)
// over the edges above 0, as an edge of 0 draws nothing; the levels evenly spaced along `direction`; and
// each edge a curve from a parent to a child, as a sankey's band runs, so a node of several parents is
// drawn once with an edge from each. Within each level the nodes are ordered by a fixed number of
// barycentre sweeps, alternately down the levels (each node at the mean of its parents' places) and up
// them (at the mean of its children's), keeping the order with the fewest crossings seen, the input
// order included: a crossing is two edges between the same two adjacent levels whose ends lie in
// opposite orders, and an edge that skips a level is not counted. The sweeps set the order only: each
// level spreads its nodes evenly across the flow. An edge that skips a level and would pass over a node
// of a level between bends aside, away from it. Each node is a short stroke across the flow with its name
// after it; the last level keeps room at the end of the flow for its names. New code: there is no
// licensed layout to port.
import type { Point, Shape } from '@borrowdale/core';
import { coordinate } from './curves.js';
import { axesOf, runsForward, toward } from './direction.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { markEdges, NAME_GAP, nodeLabels, type GraphOf } from './graph-nodes.js';
import type { CheckedEdge } from './graph-series.js';
import { LabelRoom, markNode, MOST_NAME_ROOM, widest, type Spot } from './label-room.js';
import type { Paint } from './palette.js';

/**
 * How many barycentre sweeps order the levels, down and up in turn. Measured on the gallery's tangled tree
 * and six random graphs of 60 nodes in 6 levels: the fewest crossings were reached by the 12th sweep at
 * the latest, and 30 sweeps found none fewer.
 */
export const SWEEPS = 12;
/** A node's stroke: at most this long across the flow, and this thick along it, in units. */
const NODE_LENGTH = 12;
const NODE_THICKNESS = 4;
/** How far an edge bends aside for each level it skips, at most: its control points move this far, in units. */
const BEND_PER_LEVEL = 3 * NODE_LENGTH;
/** How near across the flow an edge passes a node's centre, in units, to count as passing over it. */
const CLEARANCE = NODE_LENGTH;
/** How many halvings find where an edge's curve reaches a level: to within 2⁻³⁰ of its length. */
const HALVINGS = 30;
/** Nearer than this, in units, an edge passes right over a node: below the hundredths drawings are written to. */
const OVER = 0.01;
/** How far a node's name is from its centre along the flow: past its stroke, and the gap. */
const REACH = NODE_THICKNESS / 2 + NAME_GAP;

export function layoutTangledTree(drawing: Drawing, series: GraphOf<'tangledTree'>, rect: Rect, paints: readonly Paint[]): void {
  const { nodes, edges, direction } = series;
  const shown = edges.filter((edge) => edge.value !== 0);
  const levelOf = levelsOf(nodes.length, shown);
  const levels = orderLevels(nodes.length, shown, levelOf);
  const { horizontal, across, along } = axesOf(direction, rect);
  const { names, titles } = nodeLabels(series);
  // Room at the end of the flow for the last level's names: their width across a horizontal flow, a
  // line across a vertical one, where names are written level, below or above their nodes.
  const last = levels.at(-1) ?? [];
  const nameRoom = horizontal ? widest(drawing, last.map((node) => names[node]!)) : drawing.lineHeight();
  const endRoom = Math.min(nameRoom + REACH, along * MOST_NAME_ROOM);
  const span = along - endRoom - NODE_THICKNESS;
  const step = levels.length > 1 ? span / (levels.length - 1) : 0;
  // Each node's place along the flow and across it.
  const places: Point[] = nodes.map(() => [0, 0]);
  levels.forEach((level, l) => {
    level.forEach((node, i) => {
      places[node] = [(across * (i + 0.5)) / level.length, NODE_THICKNESS / 2 + step * l];
    });
  });
  const project = ([acrossAt, alongAt]: Point): Point => toward(direction, rect, acrossAt, alongAt);
  const bends = bendsOf(edges, levelOf, levels, places, across);
  markEdges(drawing, series, (edge, width, i) => {
    const shape = curve(places[edge.source]!, places[edge.target]!, bends[i]!, project);
    return [drawing.outline(shape, { stroke: paints[edge.source]!.color, strokeWidth: width }, [series.name, 'edge', i], series.style)];
  });
  const labels = new LabelRoom(drawing.lineHeight());
  const drawn = new Set(levels.flat());
  const ahead = runsForward(direction);
  nodes.forEach((node, i) => {
    if (!drawn.has(i)) {
      markNode(drawing, titles[i]!, undefined, names[i]!, undefined, rect, labels);
      return;
    }
    const [a, b] = places[i]!;
    const level = levels[levelOf[i]!]!;
    const spacing = across / level.length;
    const half = Math.min(NODE_LENGTH, spacing / 2) / 2;
    const stroke: Shape = { kind: 'linearPath', points: [project([a - half, b]), project([a + half, b])] };
    const shape = drawing.outline(stroke, { stroke: paints[i]!.color, strokeWidth: NODE_THICKNESS }, [series.name, node.name], series.style);
    const [x, y] = project([a, b + REACH]);
    const room = levelOf[i] === levels.length - 1 ? endRoom - REACH : step - 2 * REACH;
    const spot: Spot = horizontal
      ? { x, y, anchor: ahead ? 'start' : 'end', baseline: 'middle', room }
      : { x, y, anchor: 'middle', baseline: ahead ? 'top' : 'bottom', room: spacing };
    markNode(drawing, titles[i]!, shape, names[i]!, spot, rect, labels);
  });
}

/**
 * Each node's level: 0 for a node no edge reaches, else one past its deepest parent's. Walks the nodes
 * in an order that puts every parent before its children, the edges having been checked to run one
 * way.
 */
export function levelsOf(count: number, edges: readonly CheckedEdge[]): number[] {
  const level = Array.from({ length: count }, () => 0);
  const parents = Array.from({ length: count }, () => 0);
  const children: number[][] = Array.from({ length: count }, () => []);
  for (const { source, target } of edges) {
    parents[target]!++;
    children[source]!.push(target);
  }
  const ready = parents.flatMap((n, node) => (n === 0 ? [node] : []));
  for (let k = 0; k < ready.length; k++) {
    const node = ready[k]!;
    for (const child of children[node]!) {
      level[child] = Math.max(level[child]!, level[node]! + 1);
      if (--parents[child]! === 0) ready.push(child);
    }
  }
  return level;
}

/**
 * The nodes of each level in their order, after `sweeps`: each level starts in node order, and each
 * sweep sorts a level by the mean place of each node's parents (or children) in their own levels, a node
 * with none keeping its place, a tie keeping the order before. Only nodes with an edge are placed.
 */
export function orderLevels(count: number, edges: readonly CheckedEdge[], levelOf: readonly number[], sweeps = SWEEPS): number[][] {
  const joined = [...new Set(edges.flatMap((edge) => [edge.source, edge.target]))].sort((a, b) => a - b);
  const levels: number[][] = [];
  for (const node of joined) (levels[levelOf[node]!] ??= []).push(node);
  const place = Array.from({ length: count }, () => 0);
  const settle = (level: readonly number[]): void => level.forEach((node, i) => (place[node] = i));
  levels.forEach(settle);
  const parents: number[][] = Array.from({ length: count }, () => []);
  const children: number[][] = Array.from({ length: count }, () => []);
  for (const { source, target } of edges) {
    parents[target]!.push(source);
    children[source]!.push(target);
  }
  // A node's key: the mean place of its neighbours, summed in edge order, or its own place.
  const keyOf = (node: number, neighbours: readonly number[]): number =>
    neighbours.length === 0 ? place[node]! : neighbours.reduce((sum, other) => sum + place[other]!, 0) / neighbours.length;
  const sortBy = (l: number, neighbours: readonly number[][]): void => {
    const keys = new Map(levels[l]!.map((node) => [node, keyOf(node, neighbours[node]!)]));
    levels[l]!.sort((a, b) => keys.get(a)! - keys.get(b)! || place[a]! - place[b]!);
    settle(levels[l]!);
  };
  let best = levels.map((level) => [...level]);
  let fewest = crossings(edges, levelOf, place);
  for (let sweep = 0; sweep < sweeps; sweep++) {
    if (sweep % 2 === 0) {
      for (let l = 1; l < levels.length; l++) sortBy(l, parents);
    } else {
      for (let l = levels.length - 2; l >= 0; l--) sortBy(l, children);
    }
    const now = crossings(edges, levelOf, place);
    if (now < fewest) {
      fewest = now;
      best = levels.map((level) => [...level]);
    }
  }
  return best;
}

/** How many pairs of edges between the same two adjacent levels cross: their ends lie in opposite orders. */
export function crossings(edges: readonly CheckedEdge[], levelOf: readonly number[], place: readonly number[]): number {
  const adjacent = edges.filter((edge) => levelOf[edge.target]! === levelOf[edge.source]! + 1);
  let count = 0;
  adjacent.forEach((e, i) => {
    for (const f of adjacent.slice(i + 1)) {
      if (levelOf[e.source] === levelOf[f.source] && (place[e.source]! - place[f.source]!) * (place[e.target]! - place[f.target]!) < 0) count++;
    }
  });
  return count;
}

/**
 * How far each edge bends across the flow, its curve's control points moved that far aside. An edge
 * bends only where it skips a level and its curve would pass within CLEARANCE of a node of a level
 * between: away from the nearest such node, or toward the middle across the plot where it would pass
 * right over it, or toward the start where its ends also lie about the middle. It bends BEND_PER_LEVEL
 * for each level it skips, so that a longer edge arcs over a shorter one, and at most two thirds of the
 * least spacing of the levels it spans: its curve, which moves three quarters of the bend at its middle,
 * then passes there halfway between two nodes, and stays on the plot. Places are across the flow, then
 * along it.
 */
export function bendsOf(
  edges: readonly CheckedEdge[],
  levelOf: readonly number[],
  levels: readonly (readonly number[])[],
  places: readonly Point[],
  across: number,
): number[] {
  return edges.map(({ source, target }) => {
    const [first, last] = [levelOf[source]!, levelOf[target]!];
    const [from, to] = [places[source]!, places[target]!];
    // How far the curve passes from each node of the levels between, across the flow.
    const misses = levels.slice(first + 1, last).flat().map((node) => acrossAt(from, to, places[node]![1]) - places[node]![0]);
    const nearest = misses.reduce((best, miss) => (Math.abs(miss) < Math.abs(best) ? miss : best), Infinity);
    if (!(Math.abs(nearest) < CLEARANCE)) return 0;
    const spacing = Math.min(...levels.slice(first, last + 1).map((level) => across / level.length));
    const size = Math.min((2 * spacing) / 3, BEND_PER_LEVEL * (last - first - 1));
    if (Math.abs(nearest) >= OVER) return nearest > 0 ? size : -size;
    return from[0] + to[0] < across ? size : -size;
  });
}

/**
 * Where across the flow an unbent edge's curve lies where it reaches `along`: the curve's along runs
 * 3t(1 - t)/2 + t³ of the way from its start to its end, steadily, and its across t²(3 - 2t).
 */
function acrossAt(from: Point, to: Point, along: number): number {
  const share = (along - from[1]) / (to[1] - from[1]);
  let [low, high] = [0, 1];
  for (let k = 0; k < HALVINGS; k++) {
    const t = (low + high) / 2;
    if ((3 * t * (1 - t)) / 2 + t * t * t < share) low = t;
    else high = t;
  }
  const t = (low + high) / 2;
  return from[0] + (to[0] - from[0]) * t * t * (3 - 2 * t);
}

/**
 * An edge from a parent to a child: a cubic curve leaving and arriving along the flow, as a sankey's band
 * runs, its control points moved `bend` across the flow.
 */
export function curve(from: Point, to: Point, bend: number, project: (point: Point) => Point): Shape {
  const middle = (from[1] + to[1]) / 2;
  const point = (p: Point): string => {
    const [x, y] = project(p);
    return `${coordinate(x)} ${coordinate(y)}`;
  };
  return { kind: 'path', d: `M${point(from)} C${point([from[0] + bend, middle])} ${point([to[0] + bend, middle])} ${point(to)}` };
}
