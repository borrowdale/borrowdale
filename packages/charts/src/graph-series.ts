// A graph: named nodes joined by edges, drawn as a sankey of flows, a chord diagram around a circle,
// an arc diagram along a line, a network placed by a force layout or a tangled tree in levels. Every
// edge is read, and its ends found, as the spec is read, so that each error names the entry it comes
// from.
import type { CheckedChartBase } from './chart-base.js';
import { MAX_NAME } from './check-axis.js';
import { DIRECTIONS, type Direction } from './direction.js';
import { PALETTE_PAIRS } from './palette.js';
import { color, fail, fields, list, MAX_VALUE, MIN_TOTAL, number, oneOf, show, text, unique, uniqueBy, type Check, type Fields } from './read.js';
import { readDisplay, unhandled, type Choices } from './statistics/types.js';
import type { SeriesBase } from './types.js';
import type { SeriesOf } from './validate.js';

/**
 * The most nodes each display draws, given in `nodes` or found as the ends of the edges, and the most
 * edges. Measured with the default options, on an 800 × 600 and a 1600 × 1200 chart, with seeds 1 to
 * 10: the densest graphs of several shapes up to these counts fit the drawing budget, with room to
 * spare. A sankey's bands all crossing between two columns of 50 nodes first fail at 135; a chord
 * diagram's ribbons, each node sending to its next 10, at 200; an arc diagram's arcs across nearly the
 * whole line, between 300 nodes, fit at 484 and fail at 625. A network's limit is set by time instead: its
 * densest shape fits the budget to 1,500 nodes, and the force layout of a 300-node network, laid out and
 * written, took at most 273 ms in Node, Chromium, Firefox and WebKit. A tangled tree's matches the
 * network's: its densest shapes fit the budget to 1,000 nodes, and a wide fan, two full levels of 150
 * joined by 600 edges and 20 levels with 315 edges skipping 9 to 13 of them took at most 35 ms.
 */
const MAX_NODES = { sankey: 100, chord: 100, arc: 500, network: 300, tangledTree: 300 } as const satisfies Record<GraphDisplay, number>;
const MAX_EDGES = { sankey: 100, chord: 150, arc: 400, network: 600, tangledTree: 600 } as const satisfies Record<GraphDisplay, number>;
/** The most room, in units, between the nodes of a sankey column, or around a chord diagram's ring. */
const MAX_PADDING = 50;
/** The room between nodes when the spec gives none: d3-sankey's, and a little less around a ring. */
export const DEFAULT_PADDING = { sankey: 8, chord: 4 } as const;

/** How a sankey places each node along the flow, as d3-sankey's `nodeAlign` does. */
const ALIGNS = ['justify', 'start', 'center', 'end'] as const;
export type SankeyAlign = (typeof ALIGNS)[number];
/** How a chord diagram joins two nodes. */
const CHORD_LINKS = ['ribbon', 'arrow', 'line'] as const;
export type ChordLinks = (typeof CHORD_LINKS)[number];
/** The way an arc diagram's line of nodes runs. */
const ORIENTATIONS = ['horizontal', 'vertical'] as const;
export type GraphOrientation = (typeof ORIENTATIONS)[number];
/** How a network draws its edges. */
const NETWORK_LINKS = ['line', 'arrow'] as const;
export type NetworkLinks = (typeof NETWORK_LINKS)[number];

/** A node of a graph: a name its edges use, and what it is drawn in. */
export interface GraphNode {
  /** At most 100 characters, unique among the nodes. */
  name: string;
  /** The colour of this node and of the edges from it. */
  color?: string | undefined;
  /**
   * At most 100 characters. Nodes of one group share a colour and one entry in the legend, unless
   * they have their own `color`. A group may not take the name of a node outside every group.
   */
  group?: string | undefined;
}

/** An edge of a graph, from the node named `source` to the node named `target`. */
export interface GraphEdge {
  /** The name of a node in `nodes`, or, without `nodes`, any name: the nodes are then the ends of the edges. */
  source: string;
  target: string;
  /** How much flows from source to target: 0 to 1e15. An edge of 0 is named in its tooltip but not drawn. */
  value?: number | undefined;
}

interface GraphOptions {
  /**
   * The nodes, in the order they are drawn in, each named once. Without them, the nodes are the ends
   * of the edges, in the order the edges first name them, and take no `color` or `group`: each takes a
   * palette colour, so there can be at most 28 of them.
   */
  nodes?: readonly GraphNode[] | undefined;
  /** The way a sankey's flows or a tangled tree's levels run: `right` (the default), `down`, `left` or `up`. */
  direction?: Direction | undefined;
  /**
   * Where a sankey places each node along the flow: `justify` (the default) moves the nodes no edge
   * leaves to the last column; `start` places each node by the edges before it, `end` by the edges
   * after it, and `center` as `start` except that a node no edge reaches sits just before the first
   * node it flows to.
   */
  align?: SankeyAlign | undefined;
  /**
   * The room between nodes, in units: 0 to 50. Between the nodes of a sankey column, 8 by default,
   * at most half the tallest column in all; around a chord diagram's ring, 4 by default, at most
   * half the ring in all.
   */
  padding?: number | undefined;
  /**
   * How a chord diagram joins two nodes: `ribbon` (the default), one ribbon for each pair of nodes,
   * as wide at each end as what that end's node sends the other; `arrow`, one ribbon for each edge,
   * with an arrowhead at its target, each node's arc holding what it sends and receives; or `line`,
   * one line for each edge, between the middles of its ends, the arcs as for `arrow`. With `ribbon`,
   * a node that only receives has an arc of no length, and its ribbons narrow to a point there.
   */
  links?: ChordLinks | undefined;
  /** An arc diagram's line of nodes: `horizontal` (the default), arcs above it, or `vertical`, arcs to its right. */
  orientation?: GraphOrientation | undefined;
  /** Writes each node's value after its name, where it has one and the name is written. */
  dataLabels?: boolean | undefined;
}

/** The options each display whose edges each give a value, drawn in proportion to it, takes. */
const VALUED_DISPLAYS = {
  sankey: ['nodes', 'direction', 'align', 'padding', 'dataLabels'],
  chord: ['nodes', 'links', 'padding', 'dataLabels'],
} as const satisfies Record<string, readonly (keyof GraphOptions)[]>;

/** The options each display whose edges give values on every edge or on none takes. */
const OPTIONALLY_VALUED_DISPLAYS = {
  arc: ['nodes', 'orientation', 'dataLabels'],
  tangledTree: ['nodes', 'direction', 'dataLabels'],
} as const satisfies Record<string, readonly (keyof GraphOptions)[]>;

/** A network's options: the graph's, its `links` a network's own two styles. */
interface NetworkOptions extends Omit<GraphOptions, 'links'> {
  /**
   * How a network draws its edges: `line` (the default), each a straight line, no two joining the same
   * two nodes either way; or `arrow`, each ending in an arrowhead at its target, the two edges that join
   * the same two nodes both ways bowing apart, each to its own side.
   */
  links?: NetworkLinks | undefined;
}

/** The network, its edges giving values on every edge or on none. */
const NETWORK_DISPLAYS = {
  network: ['nodes', 'links', 'dataLabels'],
} as const satisfies Record<string, readonly (keyof NetworkOptions)[]>;

const { arc, tangledTree } = OPTIONALLY_VALUED_DISPLAYS;
/** The options each display takes, the displays in the order the README lists them. */
export const GRAPH_DISPLAYS = { ...VALUED_DISPLAYS, arc, ...NETWORK_DISPLAYS, tangledTree } as const;

export type GraphDisplay = keyof typeof GRAPH_DISPLAYS;

/**
 * Named nodes joined by edges, `data` the edges, one graph to a chart. `display` picks the drawing:
 * a `sankey`, flows from left to right (or in another `direction`) between columns of nodes, each
 * edge as wide as its value, and no edge leading back to a node it came from; a `chord` diagram,
 * the nodes as arcs around a ring joined by ribbons, each arc as long as what its node sends, or by
 * arrows or lines, each arc then holding what its node sends and receives; an `arc` diagram, the nodes
 * in order along a line, joined by arcs; a `network`, the nodes placed by a force layout and joined by
 * lines or arrows; or a `tangledTree`, nodes in levels by their longest path from a root, each edge
 * running from a parent to a child, a node of several parents drawn once. A sankey's and a chord
 * diagram's edges each give a `value`; the other displays' give one on every edge, the edges then as
 * wide as their values, or on none. No edge joins a node to itself, and no two join the same nodes the
 * same way (an arc diagram's and a network of lines' either way); a sankey's and a tangled tree's
 * edges never lead back to a node they came from. Each node takes its own colour, else its group's,
 * else a palette colour of its own, and each edge its source's; the legend lists the groups and the
 * nodes outside them.
 */
export type GraphSeries = SeriesBase & { type: 'graph' } & (
    | (Choices<'display', GraphOptions, typeof VALUED_DISPLAYS> & { data: readonly (GraphEdge & { value: number })[] })
    | (Choices<'display', GraphOptions, typeof OPTIONALLY_VALUED_DISPLAYS> & { data: readonly GraphEdge[] })
    | (Choices<'display', NetworkOptions, typeof NETWORK_DISPLAYS> & { data: readonly GraphEdge[] })
  );

/** A node as read, and where it is in the spec: `nodes[i]`, or the end of the edge that first names it. */
export interface CheckedGraphNode {
  name: string;
  color: string | undefined;
  group: string | undefined;
  path: string;
}

/** An edge as read: its ends as places in the nodes, and its value, a number where its display needs one. */
export interface CheckedEdge<V extends number | undefined = number | undefined> {
  source: number;
  target: number;
  value: V;
  path: string;
}

export interface CheckedGraphChart extends CheckedChartBase {
  system: 'graph';
  series: SeriesOf<'graph'>[];
}

/**
 * How an edge's ends are read and found: `read` checks an end as the spec gives it, a name or a path of
 * names, and `resolve` finds the node it names, as a place in `nodes`, or fails at `path`. `nodes`
 * holds the nodes given, or those the edges have named so far.
 */
export interface EndpointResolver<E = string, N extends { name: string } = CheckedGraphNode> {
  read: Check<E>;
  resolve: (end: E, path: string) => number;
  nodes: readonly N[];
}

const requiredValue = (edge: Fields): number => edge.required('value', number(0, MAX_VALUE));
export const optionalValue = (edge: Fields): number | undefined => edge.optional('value', number(0, MAX_VALUE));

export function readGraph(r: Fields, path: string, reserve: (count: number) => void) {
  const display = readDisplay(r, GRAPH_DISPLAYS);
  const given = r.optional('nodes', list(1, MAX_NODES[display], readNode, reserve));
  if (given !== undefined) {
    unique(given.map((node) => node.name), (i) => `${path}.nodes[${i}].name`);
    checkGroups(given);
  }
  const ends = given === undefined ? endsOf(reserve) : namedIn(given);
  const readEdges = <V extends number | undefined>(readValue: (edge: Fields) => V, oneBetween?: string) =>
    readEdgeList(r, 'data', MAX_EDGES[display], readValue, ends, path, reserve, oneBetween);
  switch (display) {
    case 'sankey': {
      const { edges } = readEdges(requiredValue);
      checkAcyclic(ends.nodes, edges, "a sankey's flows must run one way");
      return {
        display,
        nodes: ends.nodes,
        edges,
        direction: r.optional('direction', oneOf(DIRECTIONS)) ?? 'right',
        align: r.optional('align', oneOf(ALIGNS)) ?? 'justify',
        padding: r.optional('padding', number(0, MAX_PADDING)) ?? DEFAULT_PADDING.sankey,
      };
    }
    case 'chord': {
      const { edges } = readEdges(requiredValue);
      return {
        display,
        nodes: ends.nodes,
        edges,
        links: r.optional('links', oneOf(CHORD_LINKS)) ?? 'ribbon',
        padding: r.optional('padding', number(0, MAX_PADDING)) ?? DEFAULT_PADDING.chord,
      };
    }
    case 'arc': {
      const { edges, valued } = readEdges(optionalValue, 'an arc diagram draws one arc between two nodes');
      return {
        display,
        nodes: ends.nodes,
        edges,
        valued,
        orientation: r.optional('orientation', oneOf(ORIENTATIONS)) ?? 'horizontal',
      };
    }
    case 'network': {
      const links = r.optional('links', oneOf(NETWORK_LINKS)) ?? 'line';
      const { edges, valued } = readEdges(optionalValue, links === 'line' ? 'a network of lines draws one line between two nodes' : undefined);
      return { display, nodes: ends.nodes, edges, valued, links };
    }
    case 'tangledTree': {
      const { edges, valued } = readEdges(optionalValue);
      checkAcyclic(ends.nodes, edges, "a tangled tree's edges must run from parent to child");
      return {
        display,
        nodes: ends.nodes,
        edges,
        valued,
        direction: r.optional('direction', oneOf(DIRECTIONS)) ?? 'right',
      };
    }
    default:
      return unhandled(display);
  }
}

function readNode(path: string, raw: unknown): CheckedGraphNode {
  const node = fields(path, raw);
  node.allow(['name', 'color', 'group']);
  return {
    name: node.required('name', text(MAX_NAME)),
    color: node.optional('color', color),
    group: node.optional('group', text(MAX_NAME)),
    path,
  };
}

/**
 * Reads the list of edges at `key`, 1 to `most` of them, each counted before it is read: each edge's
 * value by `readValue` and its ends by `ends`, no two the same way (nor either way, where `oneBetween`
 * says why not), and their values given on every edge or none. The one reader of edges, whatever names
 * their ends: a graph's nodes or a hierarchy's leaves. `valued` says whether the edges give values.
 */
export function readEdgeList<E, V extends number | undefined>(
  r: Fields,
  key: string,
  most: number,
  readValue: (edge: Fields) => V,
  ends: EndpointResolver<E, { name: string }>,
  path: string,
  reserve: (count: number) => void,
  oneBetween?: string,
): { edges: CheckedEdge<V>[]; valued: boolean } {
  const edges = r.required(key, list(1, most, (at, raw) => readEdge(at, raw, readValue, ends), reserve));
  checkPairs(edges, ends.nodes, oneBetween, key);
  return { edges, valued: checkValues(edges, path, key) };
}

/** Reads an edge, its value by `readValue` and its ends by `ends`. */
function readEdge<E, V extends number | undefined>(
  path: string,
  raw: unknown,
  readValue: (edge: Fields) => V,
  ends: Pick<EndpointResolver<E, { name: string }>, 'read' | 'resolve'>,
): CheckedEdge<V> {
  const edge = fields(path, raw);
  edge.allow(['source', 'target', 'value']);
  const sourceEnd = edge.required('source', ends.read);
  const targetEnd = edge.required('target', ends.read);
  const value = readValue(edge);
  const source = ends.resolve(sourceEnd, `${path}.source`);
  const target = ends.resolve(targetEnd, `${path}.target`);
  if (source === target) {
    fail(`${path}.target`, `is ${show(targetEnd)}, the edge's own source: an edge joins two different nodes`);
  }
  return { source, target, value, path };
}

/** Finds each end among the nodes given. */
function namedIn(nodes: readonly CheckedGraphNode[]): EndpointResolver {
  const places = new Map(nodes.map((node, i) => [node.name, i]));
  return { nodes, read: text(MAX_NAME), resolve: (name, path) => places.get(name) ?? fail(path, `is ${show(name)}, which names no node in nodes`) };
}

/**
 * Makes each end a node the first time an edge names it, each counting as a point. Such a node has no
 * colour or group, so each takes one of the palette's pairs; every display draws more nodes than
 * there are pairs, so the palette is the limit, and the node past it fails where it is named.
 */
function endsOf(reserve: (count: number) => void): EndpointResolver {
  const nodes: CheckedGraphNode[] = [];
  const places = new Map<string, number>();
  const resolve = (name: string, path: string): number => {
    const known = places.get(name);
    if (known !== undefined) return known;
    if (nodes.length === PALETTE_PAIRS) {
      fail(path, `is ${show(name)}, a node past the ${PALETTE_PAIRS} the palette has colours for: list the nodes in nodes, giving a color or a group to those past ${PALETTE_PAIRS}`);
    }
    reserve(1);
    places.set(name, nodes.length);
    nodes.push({ name, color: undefined, group: undefined, path });
    return nodes.length - 1;
  };
  return { nodes, read: text(MAX_NAME), resolve };
}

/**
 * No two edges join the same nodes the same way: a second would draw over the first. An arc diagram
 * and a network of lines draw their edges without a direction, so there, where `oneBetween` says why,
 * an edge back the other way is the same pair. `key` is the list the edges are in.
 */
function checkPairs(edges: readonly CheckedEdge[], nodes: readonly { name: string }[], oneBetween: string | undefined, key: string): void {
  uniqueBy(
    edges,
    ({ source, target }) => (oneBetween !== undefined && target < source ? `${target} ${source}` : `${source} ${target}`),
    (i, first) => {
      const { source, target, path } = edges[i]!;
      const [a, b] = [show(nodes[source]!.name), show(nodes[target]!.name)];
      return fail(path, oneBetween !== undefined
        ? `joins ${a} and ${b}, as ${key}[${first}] does: ${oneBetween}`
        : `runs from ${a} to ${b}, as ${key}[${first}] does: give each source and target one edge`);
    },
  );
}

/**
 * Where the edges give values, they give them all, and not all 0: the values size the edges, and
 * nothing of 0 can be drawn. They add up to at least MIN_TOTAL, as a hierarchy's do: a sankey and a
 * chord diagram divide the plot by them, and a smaller total overflows. `key` is the list the edges are
 * in. Says whether they give values.
 */
function checkValues(edges: readonly CheckedEdge[], path: string, key: string): boolean {
  const valued = edges[0]!.value !== undefined;
  edges.forEach((edge) => {
    if ((edge.value !== undefined) !== valued) {
      fail(`${edge.path}.value`, valued ? `is missing, but ${key}[0] gives a value: give every edge one, or none` : `is given, but ${key}[0] gives none: give every edge one, or none`);
    }
  });
  if (!valued) return false;
  const total = edges.reduce((sum, edge) => sum + edge.value!, 0);
  if (total === 0) fail(`${path}.${key}`, 'gives every edge a value of 0, so nothing can be drawn: at least one must be above 0');
  if (total < MIN_TOTAL) fail(`${path}.${key}`, `has values adding up to ${total}, too little to draw: they must add up to at least ${MIN_TOTAL}`);
  return true;
}

/**
 * A group shares the legend with the nodes outside every group, so it cannot take one of their names.
 * It is refused even for a group whose nodes all have colours, which takes no entry: taking the
 * colour off one of them would otherwise make the two share an entry, and the node's colour the group's.
 */
function checkGroups(nodes: readonly CheckedGraphNode[]): void {
  const ungrouped = new Map(nodes.flatMap((node, i): [string, number][] => (node.group === undefined ? [[node.name, i]] : [])));
  nodes.forEach((node) => {
    const clash = node.group === undefined ? undefined : ungrouped.get(node.group);
    if (clash !== undefined) {
      fail(`${node.path}.group`, `is ${show(node.group)}, the name of ${nodes[clash]!.path}, a node in no group: a group and such a node need different names`);
    }
  });
}

/**
 * A sankey's flows and a tangled tree's edges run one way, as `oneWay` says. Walks from each node in
 * turn, along its edges in the order given, and fails at the first edge that leads back to a node on the
 * way to it. The walk goes at most as deep as the graph has nodes.
 */
function checkAcyclic(nodes: readonly CheckedGraphNode[], edges: readonly CheckedEdge[], oneWay: string): void {
  const out = nodes.map((): CheckedEdge[] => []);
  edges.forEach((edge) => out[edge.source]!.push(edge));
  // 0: not reached; 1: on the way to the node being walked from; 2: every edge after it walked.
  const state = nodes.map(() => 0);
  const walk = (node: number): void => {
    state[node] = 1;
    for (const edge of out[node]!) {
      if (state[edge.target] === 1) {
        fail(edge.path, `leads from ${show(nodes[edge.source]!.name)} back to ${show(nodes[edge.target]!.name)}, closing a circle: ${oneWay}`);
      }
      if (state[edge.target] === 0) walk(edge.target);
    }
    state[node] = 2;
  };
  nodes.forEach((_, start) => {
    if (state[start] === 0) walk(start);
  });
}

export function checkGraphChart(r: Fields, base: CheckedChartBase, series: SeriesOf<'graph'>[]): CheckedGraphChart {
  if (r.has('axes')) fail('axes', 'must be left out: a graph has no axes');
  if (series.length > 1) fail('series', `of a graph must be one graph series, got ${series.length}`);
  return { ...base, system: 'graph', series };
}
