// Lays out an edge bundling: the tree as a radial cluster, every leaf on one circle and the inner
// nodes not drawn, and each edge as d3's bundle curve through the path along the tree from its source
// to its target, by their nearest common ancestor. Edges go down first, each in its source's branch
// colour and, with values, as wide as its value is of the largest; an edge and one the other way
// between the same leaves draw one curve, named by both. Then each leaf, a dot in its branch's colour
// with its path as its tooltip, and its name written along the radius beyond it, turned to read left to
// right, where the next leaves on either side leave it a line of room.
import type { Point, Shape } from '@borrowdale/core';
import { BUNDLE_BETA, bundleCurve } from './bundle-curve.js';
import { pathThrough } from './curves.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { isWholeTurn, RADIANS } from './geometry.js';
import { markEdges } from './graph-nodes.js';
import type { CheckedEdge } from './graph-series.js';
import type { BundlingDisplay, CheckedHierarchyChart, CheckedTreeNode } from './hierarchy-series.js';
import { NAME_OFFSET, ringOf } from './hierarchy-tree.js';
import { branches, eachBefore } from './hierarchy-walk.js';
import { POINT_SIZE, solid } from './marks.js';
import { valueLabel } from './named-values.js';
import type { Paint } from './palette.js';
import { cluster, placedTree, radialSeparation, type PlacedNode } from './tree-geometry.js';
import type { ChartNode } from './types.js';

export type BundlingSeries = Extract<CheckedHierarchyChart['series'][number], { display: BundlingDisplay }>;
type PlacedTreeNode = PlacedNode<CheckedTreeNode>;

/** `paintOf` gives each branch below the root its legend entry's paint. */
export function layoutEdgeBundling(drawing: Drawing, series: BundlingSeries, rect: Rect, paintOf: ReadonlyMap<string, Paint>): void {
  const { startAngle, endAngle } = series;
  const root = placedTree(series.root, series.sort);
  const placedOf = new Map<CheckedTreeNode, PlacedTreeNode>();
  eachBefore(root, (node) => placedOf.set(node.item, node));
  const below = branches(root, paintOf);
  const paintOfNode = new Map(below.map(({ node, paint }) => [node, paint]));
  const leaves = below.filter(({ node }) => node.children.length === 0);
  const name = ({ item: { name, value } }: PlacedTreeNode) =>
    series.dataLabels && value !== undefined ? valueLabel({ name, value }) : name;
  const line = drawing.lineHeight();
  const ring = ringOf(drawing, rect, startAngle, endAngle, leaves.map(({ node }) => name(node)));
  const { kept, rim, point } = ring;
  cluster(root, radialSeparation, 1, rim);
  const angle = (node: PlacedTreeNode) => ring.angle(node.x);
  const at = (node: PlacedTreeNode) => point(angle(node), node.y);
  const leafOf = (i: number) => placedOf.get(series.leaves[i]!.node)!;

  markEdges(drawing, { nodes: series.leaves, edges: series.edges }, (edge, width, i) => {
    const { start, commands } = bundleCurve(pathBetween(leafOf(edge.source), leafOf(edge.target)).map(at), BUNDLE_BETA);
    const stroke = paintOfNode.get(leafOf(edge.source))!.color;
    const curve: Shape = { kind: 'path', d: pathThrough(start, commands) };
    return [drawing.outline(curve, { stroke, strokeWidth: width }, [series.name, 'edge', i], series.style)];
  }, pairsOf(series.edges));

  const angles = leaves.map(({ node }) => angle(node));
  const last = angles.length - 1;
  // Round a whole circle the last leaf and the first are neighbours too.
  const wrap = isWholeTurn(startAngle, endAngle) && last > 0 ? angles[0]! + 360 - angles[last]! : Infinity;
  leaves.forEach(({ node, paint, path }, i) => {
    // The angle to the nearer neighbouring leaf, in radians.
    const nearest = Math.min(i > 0 ? angles[i]! - angles[i - 1]! : wrap, i < last ? angles[i + 1]! - angles[i]! : wrap) * RADIANS;
    const [x, y] = at(node);
    // A dot whose circle is no wider than the arc to its nearer neighbour.
    const diameter = Math.min(POINT_SIZE, nearest * rim);
    const dot: Shape = { kind: 'circle', cx: x, cy: y, diameter };
    const nodes: ChartNode[] = [drawing.shape(dot, solid(paint.color), [series.name, node.item.path], series.style)];
    // A name needs a line of room from its neighbours where the names start.
    const fitted = nearest * (rim + NAME_OFFSET) >= line ? drawing.fittedName(name(node), kept) : undefined;
    if (fitted !== undefined) nodes.push(drawing.text(fitted, nameSpot(point, angle(node), node.y + NAME_OFFSET)));
    drawing.mark(node.item.value === undefined ? path : valueLabel({ name: path, value: node.item.value }), nodes);
  });
}

/**
 * Where a leaf's name goes, `distance` from the centre at `degrees`: along the radius, outward, turned
 * so that it reads left to right on both halves of the circle.
 */
function nameSpot(point: (degrees: number, distance: number) => Point, degrees: number, distance: number) {
  const [x, y] = point(degrees, distance);
  const turn = ((degrees % 360) + 360) % 360;
  return turn < 180
    ? { x, y, anchor: 'start' as const, baseline: 'middle' as const, rotate: turn - 90 }
    : { x, y, anchor: 'end' as const, baseline: 'middle' as const, rotate: turn - 270 };
}

/**
 * The edges' places in groups: each edge with any edge the other way between the same leaves, which
 * draws the same curve, the first given leading.
 */
function pairsOf(edges: readonly CheckedEdge[]): number[][] {
  const pairs = new Map<string, number[]>();
  edges.forEach((edge, i) => {
    const key = edge.source < edge.target ? `${edge.source} ${edge.target}` : `${edge.target} ${edge.source}`;
    const pair = pairs.get(key);
    if (pair) pair.push(i);
    else pairs.set(key, [i]);
  });
  return [...pairs.values()];
}

/**
 * The nodes from `a` up to its nearest common ancestor with `b`, then down to `b`, as d3's `node.path`
 * gives them.
 */
function pathBetween(a: PlacedTreeNode, b: PlacedTreeNode): PlacedTreeNode[] {
  const above = (node: PlacedTreeNode): PlacedTreeNode[] => (node.parent === undefined ? [node] : [node, ...above(node.parent)]);
  const fromB = above(b);
  const shared = new Set(fromB);
  const fromA = above(a);
  const meet = fromA.findIndex((node) => shared.has(node));
  return [...fromA.slice(0, meet + 1), ...fromB.slice(0, fromB.indexOf(fromA[meet]!)).reverse()];
}
