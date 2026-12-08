// What every graph display shares about its nodes and edges: the paint and legend entry of each
// node, and the names and tooltips the drawers write; for the displays whose edges may give values,
// each node's value and each edge's width; and the marking of edges, which an edge bundling shares.
import type { Drawing } from './drawing.js';
import type { CheckedEdge, CheckedGraphChart, CheckedGraphNode, GraphDisplay } from './graph-series.js';
import { POINT_SIZE } from './marks.js';
import { valueLabel } from './named-values.js';
import { LINE_WIDTH, ownPaint, type Paint } from './palette.js';
import type { ChartNode } from './types.js';

/** A checked graph series drawn as `D`. */
export type GraphOf<D extends GraphDisplay> = Extract<CheckedGraphChart['series'][number], { display: D }>;

/** The room between a node and its name, in units. */
export const NAME_GAP = 4;
/** How far a dot's name is from the dot's centre: past the dot, and the gap. */
export const DOT_REACH = POINT_SIZE / 2 + NAME_GAP;
/** How wide the edge of the largest value is, in units, where the edges are as wide as their values. */
export const MAX_EDGE_WIDTH = 8;

/** A display whose edges give a value on every edge or on none: an arc diagram, a network or a tangled tree. */
type OptionallyValued = GraphOf<'arc' | 'network' | 'tangledTree'>;
/** Edges between named ends: a graph's nodes, or a hierarchy's leaves named by their paths. */
interface NamedEdges {
  nodes: readonly { name: string }[];
  edges: readonly CheckedEdge[];
}

/**
 * What a graph lists in the legend, in node order: each node in no group, and each group whose node
 * has no colour of its own, once for every such node; the legend keeps the first of each name.
 */
export function graphLegendItems(nodes: readonly CheckedGraphNode[]): { name: string; color: string | undefined; path: string }[] {
  return nodes.flatMap((node) => {
    if (node.group === undefined) return [{ name: node.name, color: node.color, path: node.path }];
    return node.color === undefined ? [{ name: node.group, color: undefined, path: node.path }] : [];
  });
}

/**
 * A node's paint: its own colour, else the paint of its legend entry, which `graphLegendItems` names
 * by its group, or by the node itself where it has none.
 */
export function nodePaint(node: CheckedGraphNode, paintOf: ReadonlyMap<string, Paint>): Paint {
  return node.color === undefined ? paintOf.get(node.group ?? node.name)! : ownPaint(node.color);
}

/** An edge's tooltip: its source and target, and its value where it has one. */
export function edgeTitle(nodes: readonly { name: string }[], edge: CheckedEdge): string {
  const name = `${nodes[edge.source]!.name} → ${nodes[edge.target]!.name}`;
  return edge.value === undefined ? name : valueLabel({ name, value: edge.value });
}

/** A node's name as written, with its value after it for `dataLabels` where it has one. */
export function nodeName(node: { name: string }, value: number | undefined, dataLabels: boolean): string {
  return dataLabels && value !== undefined ? valueLabel({ name: node.name, value }) : node.name;
}

/**
 * Each node's name as written, and its tooltip, where the edges may give values: a node's value is then
 * its edges' values added up, those in and those out.
 */
export function nodeLabels(series: OptionallyValued): { names: string[]; titles: string[] } {
  const totals = series.nodes.map(() => 0);
  for (const { source, target, value } of series.edges) {
    totals[source]! += value ?? 0;
    totals[target]! += value ?? 0;
  }
  return {
    names: series.nodes.map((node, i) => nodeName(node, series.valued ? totals[i] : undefined, series.dataLabels)),
    titles: series.nodes.map((node, i) => (series.valued ? valueLabel({ name: node.name, value: totals[i]! }) : node.name)),
  };
}

/**
 * Marks each edge, named by its tooltip, with what `draw` makes of it at its width: as wide as its value
 * is of the largest, the largest MAX_EDGE_WIDTH, or the line width where the edges give no values. An
 * edge of 0 draws nothing and keeps its tooltip. Edges drawn as one, as `groups` gives them by place,
 * make one mark named by all their tooltips, drawn as the first of them at the width of the largest.
 */
export function markEdges(
  drawing: Drawing,
  { nodes, edges }: NamedEdges,
  draw: (edge: CheckedEdge, width: number, i: number) => ChartNode[],
  groups: readonly (readonly number[])[] = edges.map((_, i) => [i]),
): void {
  const largest = Math.max(...edges.map((edge) => edge.value ?? 0));
  for (const group of groups) {
    const lead = edges[group[0]!]!;
    const title = group.map((i) => edgeTitle(nodes, edges[i]!)).join(', ');
    const value = lead.value === undefined ? undefined : Math.max(...group.map((i) => edges[i]!.value!));
    if (value === 0) {
      drawing.mark(title, []);
    } else {
      drawing.mark(title, draw(lead, value === undefined ? LINE_WIDTH : (MAX_EDGE_WIDTH * value) / largest, group[0]!));
    }
  }
}
