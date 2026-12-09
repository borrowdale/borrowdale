// The sankey layout: nodes in columns along the flow, each as tall as the larger of what flows in and
// out of it, and each edge a band as wide as its value. A port of d3-sankey 0.12.3 (Copyright 2015,
// Mike Bostock, BSD-3-Clause; see THIRD_PARTY_NOTICES.md), from src/sankey.js and src/align.js, with
// d3-array's `min`, `max` and `sum` written out. It lays out from left to right in its own frame; the
// caller turns that frame to the flow's direction. Its relaxation scales each round by 0.99 to the
// power of the round, which d3 takes from `Math.pow`; an engine is free to round that differently,
// so the six factors are written here as V8 computes them. Otherwise it uses + − × ÷ and Math's exact
// min, max and floor, so every engine places the same nodes. One departure: the room between a column's
// nodes takes at most half of the tallest column, where d3's would take all of it.
import type { SankeyAlign } from './graph-series.js';

/** A node as the layout places it: across columns from x0 to x1, and down a column from y0 to y1. */
export interface SankeyNode {
  index: number;
  value: number;
  depth: number;
  height: number;
  layer: number;
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  sourceLinks: SankeyLink[];
  targetLinks: SankeyLink[];
}

/** An edge as the layout places it: a band `width` wide, its middle at y0 where it leaves and y1 where it arrives. */
export interface SankeyLink {
  index: number;
  source: SankeyNode;
  target: SankeyNode;
  value: number;
  width: number;
  y0: number;
  y1: number;
}

/** What the layout takes: the nodes' count, the edges between them, and the box to fill. */
export interface SankeyInput {
  nodes: number;
  links: readonly { source: number; target: number; value: number }[];
  align: SankeyAlign;
  /** The box, left, top, right and bottom. */
  extent: readonly [number, number, number, number];
  /** How wide each node is across the columns. */
  nodeWidth: number;
  /** The room between the nodes of a column, shrunk where the tallest column has no room for it. */
  nodePadding: number;
  /**
   * d3-sankey's `iterations`: how many rounds move nodes towards the nodes they join: none, which keeps each
   * column in the order its nodes are given, or the 6 d3-sankey runs by default, one per entry of ALPHAS.
   */
  iterations?: 0 | 6;
}

/**
 * `Math.pow(0.99, i)` for each of the 6 relaxation rounds d3-sankey runs by default, as V8 computes
 * it. Multiplying by 0.99 round by round would not do: it gives 0.9702989999999999 for the fourth,
 * where `Math.pow` gives 0.970299.
 */
const ALPHAS = [1, 0.99, 0.9801, 0.970299, 0.96059601, 0.9509900498999999] as const;
const ITERATIONS = ALPHAS.length;

/** The column of a node among `n`, by each alignment: d3's `justify`, `left`, `center` and `right`. */
const ALIGNMENTS = {
  justify: (node, n) => (node.sourceLinks.length ? node.depth : n - 1),
  start: (node) => node.depth,
  center: (node) => (node.targetLinks.length ? node.depth : node.sourceLinks.length ? least(node.sourceLinks, (link) => link.target.depth)! - 1 : 0),
  end: (node, n) => n - 1 - node.height,
} as const satisfies Record<SankeyAlign, (node: SankeyNode, n: number) => number>;

/** Places the nodes and edges in the box. The edges must not run in a circle. */
export function sankey(
  { nodes: count, links: input, align, extent, nodeWidth: dx, nodePadding: dy, iterations = ITERATIONS }: SankeyInput,
): { nodes: SankeyNode[]; links: SankeyLink[] } {
  const [x0, y0, x1, y1] = extent;
  let py = dy;
  const nodes: SankeyNode[] = Array.from({ length: count }, (_, index) => ({
    index, value: 0, depth: 0, height: 0, layer: 0, x0: 0, x1: 0, y0: 0, y1: 0, sourceLinks: [], targetLinks: [],
  }));
  const links: SankeyLink[] = input.map((link, index) => ({
    index, source: nodes[link.source]!, target: nodes[link.target]!, value: link.value, width: 0, y0: 0, y1: 0,
  }));
  for (const link of links) {
    link.source.sourceLinks.push(link);
    link.target.targetLinks.push(link);
  }
  computeNodeValues();
  computeNodeDepths();
  computeNodeHeights();
  computeNodeBreadths();
  computeLinkBreadths();
  return { nodes, links };

  function computeNodeValues(): void {
    for (const node of nodes) {
      node.value = Math.max(sum(node.sourceLinks, value), sum(node.targetLinks, value));
    }
  }

  function computeNodeDepths(): void {
    const n = nodes.length;
    let current = new Set(nodes);
    let next = new Set<SankeyNode>();
    let x = 0;
    while (current.size) {
      for (const node of current) {
        node.depth = x;
        for (const { target } of node.sourceLinks) next.add(target);
      }
      // Unreachable for a checked graph, whose edges never run in a circle; it keeps the walk finite.
      if (++x > n) throw new Error('circular link');
      current = next;
      next = new Set();
    }
  }

  function computeNodeHeights(): void {
    const n = nodes.length;
    let current = new Set(nodes);
    let next = new Set<SankeyNode>();
    let x = 0;
    while (current.size) {
      for (const node of current) {
        node.height = x;
        for (const { source } of node.targetLinks) next.add(source);
      }
      if (++x > n) throw new Error('circular link');
      current = next;
      next = new Set();
    }
  }

  function computeNodeLayers(): SankeyNode[][] {
    const x = greatest(nodes, (d) => d.depth)! + 1;
    const kx = (x1 - x0 - dx) / (x - 1);
    const columns: SankeyNode[][] = new Array(x);
    for (const node of nodes) {
      const i = Math.max(0, Math.min(x - 1, Math.floor(ALIGNMENTS[align](node, x))));
      node.layer = i;
      node.x0 = x0 + i * kx;
      node.x1 = node.x0 + dx;
      if (columns[i]) columns[i].push(node);
      else columns[i] = [node];
    }
    return columns;
  }

  function initializeNodeBreadths(columns: SankeyNode[][]): void {
    const ky = least(columns, (c) => (y1 - y0 - (c.length - 1) * py) / sum(c, value))!;
    for (const column of columns) {
      let y = y0;
      for (const node of column) {
        node.y0 = y;
        node.y1 = y + node.value * ky;
        y = node.y1 + py;
        for (const link of node.sourceLinks) {
          link.width = link.value * ky;
        }
      }
      y = (y1 - y + py) / (column.length + 1);
      for (let i = 0; i < column.length; ++i) {
        const node = column[i]!;
        node.y0 += y * (i + 1);
        node.y1 += y * (i + 1);
      }
      reorderLinks(column);
    }
  }

  function computeNodeBreadths(): void {
    const columns = computeNodeLayers();
    // d3 shrinks the room between a column's nodes until it fills the tallest column, which leaves
    // every node of the chart no height. Here it takes at most half of the column; where it fits, as
    // d3 has it.
    py = Math.min(dy, (y1 - y0) / 2 / (greatest(columns, (c) => c.length)! - 1));
    initializeNodeBreadths(columns);
    for (let i = 0; i < iterations; ++i) {
      const alpha = ALPHAS[i]!;
      const beta = Math.max(1 - alpha, (i + 1) / iterations);
      relaxRightToLeft(columns, alpha, beta);
      relaxLeftToRight(columns, alpha, beta);
    }
  }

  // Moves each node towards the edges that reach it.
  function relaxLeftToRight(columns: SankeyNode[][], alpha: number, beta: number): void {
    for (let i = 1, n = columns.length; i < n; ++i) {
      const column = columns[i]!;
      for (const target of column) {
        let y = 0;
        let w = 0;
        for (const { source, value } of target.targetLinks) {
          const v = value * (target.layer - source.layer);
          y += targetTop(source, target) * v;
          w += v;
        }
        if (!(w > 0)) continue;
        const shift = (y / w - target.y0) * alpha;
        target.y0 += shift;
        target.y1 += shift;
        reorderNodeLinks(target);
      }
      column.sort(ascendingBreadth);
      resolveCollisions(column, beta);
    }
  }

  // Moves each node towards the edges that leave it.
  function relaxRightToLeft(columns: SankeyNode[][], alpha: number, beta: number): void {
    for (let n = columns.length, i = n - 2; i >= 0; --i) {
      const column = columns[i]!;
      for (const source of column) {
        let y = 0;
        let w = 0;
        for (const { target, value } of source.sourceLinks) {
          const v = value * (target.layer - source.layer);
          y += sourceTop(source, target) * v;
          w += v;
        }
        if (!(w > 0)) continue;
        const shift = (y / w - source.y0) * alpha;
        source.y0 += shift;
        source.y1 += shift;
        reorderNodeLinks(source);
      }
      column.sort(ascendingBreadth);
      resolveCollisions(column, beta);
    }
  }

  function resolveCollisions(column: SankeyNode[], alpha: number): void {
    const i = column.length >> 1;
    const subject = column[i]!;
    resolveCollisionsBottomToTop(column, subject.y0 - py, i - 1, alpha);
    resolveCollisionsTopToBottom(column, subject.y1 + py, i + 1, alpha);
    resolveCollisionsBottomToTop(column, y1, column.length - 1, alpha);
    resolveCollisionsTopToBottom(column, y0, 0, alpha);
  }

  // Pushes any overlapping nodes down.
  function resolveCollisionsTopToBottom(column: SankeyNode[], y: number, i: number, alpha: number): void {
    for (; i < column.length; ++i) {
      const node = column[i]!;
      const shift = (y - node.y0) * alpha;
      if (shift > 1e-6) {
        node.y0 += shift;
        node.y1 += shift;
      }
      y = node.y1 + py;
    }
  }

  // Pushes any overlapping nodes up.
  function resolveCollisionsBottomToTop(column: SankeyNode[], y: number, i: number, alpha: number): void {
    for (; i >= 0; --i) {
      const node = column[i]!;
      const shift = (node.y1 - y) * alpha;
      if (shift > 1e-6) {
        node.y0 -= shift;
        node.y1 -= shift;
      }
      y = node.y0 - py;
    }
  }

  function reorderNodeLinks({ sourceLinks, targetLinks }: SankeyNode): void {
    for (const { source } of targetLinks) source.sourceLinks.sort(ascendingTargetBreadth);
    for (const { target } of sourceLinks) target.targetLinks.sort(ascendingSourceBreadth);
  }

  function reorderLinks(column: readonly SankeyNode[]): void {
    for (const { sourceLinks, targetLinks } of column) {
      sourceLinks.sort(ascendingTargetBreadth);
      targetLinks.sort(ascendingSourceBreadth);
    }
  }

  // The target.y0 that would give an ideal link from source to target.
  function targetTop(source: SankeyNode, target: SankeyNode): number {
    let y = source.y0 - ((source.sourceLinks.length - 1) * py) / 2;
    for (const { target: node, width } of source.sourceLinks) {
      if (node === target) break;
      y += width + py;
    }
    for (const { source: node, width } of target.targetLinks) {
      if (node === source) break;
      y -= width;
    }
    return y;
  }

  // The source.y0 that would give an ideal link from source to target.
  function sourceTop(source: SankeyNode, target: SankeyNode): number {
    let y = target.y0 - ((target.targetLinks.length - 1) * py) / 2;
    for (const { source: node, width } of target.targetLinks) {
      if (node === source) break;
      y += width + py;
    }
    for (const { target: node, width } of source.sourceLinks) {
      if (node === target) break;
      y -= width;
    }
    return y;
  }

  function computeLinkBreadths(): void {
    for (const node of nodes) {
      let top = node.y0;
      let bottom = top;
      for (const link of node.sourceLinks) {
        link.y0 = top + link.width / 2;
        top += link.width;
      }
      for (const link of node.targetLinks) {
        link.y1 = bottom + link.width / 2;
        bottom += link.width;
      }
    }
  }
}

function value(item: { value: number }): number {
  return item.value;
}

function ascendingBreadth(a: SankeyNode, b: SankeyNode): number {
  return a.y0 - b.y0;
}

function ascendingSourceBreadth(a: SankeyLink, b: SankeyLink): number {
  return ascendingBreadth(a.source, b.source) || a.index - b.index;
}

function ascendingTargetBreadth(a: SankeyLink, b: SankeyLink): number {
  return ascendingBreadth(a.target, b.target) || a.index - b.index;
}

/** d3-array's `sum`: the values added, 0 and `NaN` left out. */
function sum<T>(items: readonly T[], of: (item: T) => number): number {
  let total = 0;
  for (const item of items) {
    const v = of(item);
    if (v) total += v;
  }
  return total;
}

/** d3-array's `min`: the least value, `NaN` passed over; none for no values. */
function least<T>(items: readonly T[], of: (item: T) => number): number | undefined {
  let found: number | undefined;
  for (const item of items) {
    const v = of(item);
    if (found === undefined ? v >= v : found > v) found = v;
  }
  return found;
}

/** d3-array's `max`: the greatest value, `NaN` passed over; none for no values. */
function greatest<T>(items: readonly T[], of: (item: T) => number): number | undefined {
  let found: number | undefined;
  for (const item of items) {
    const v = of(item);
    if (found === undefined ? v >= v : found < v) found = v;
  }
  return found;
}
