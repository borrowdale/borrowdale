// What every graph display shares about its nodes and edges: the paint and legend entry of each
// node, and the names and tooltips the drawers write.
import type { CheckedEdge, CheckedGraphChart, CheckedGraphNode, GraphDisplay } from './graph-series.js';
import { valueLabel } from './named-values.js';
import { ownPaint, type Paint } from './palette.js';

/** A checked graph series drawn as `D`. */
export type GraphOf<D extends GraphDisplay> = Extract<CheckedGraphChart['series'][number], { display: D }>;

/** The room between a node and its name, in units. */
export const NAME_GAP = 4;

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
export function edgeTitle(nodes: readonly CheckedGraphNode[], edge: CheckedEdge): string {
  const name = `${nodes[edge.source]!.name} → ${nodes[edge.target]!.name}`;
  return edge.value === undefined ? name : valueLabel({ name, value: edge.value });
}

/** A node's name as written, with its value after it for `dataLabels` where it has one. */
export function nodeName(node: CheckedGraphNode, value: number | undefined, dataLabels: boolean): string {
  return dataLabels && value !== undefined ? valueLabel({ name: node.name, value }) : node.name;
}
