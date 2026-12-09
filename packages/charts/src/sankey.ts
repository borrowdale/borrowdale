// Draws a sankey: d3-sankey's layout of columns of nodes, laid out from left to right in its own frame,
// along the flow and across it, and turned to the flow's direction as a tree's levels are. Each edge is
// a band from its source to its target, its sides the cubic curve d3-sankey's links follow (their
// control points halfway between the columns), and each node a bar across the flow. A node's name
// goes beside it, towards the middle of the chart.
import type { Point, Shape } from '@borrowdale/core';
import { coordinate } from './curves.js';
import { axesOf, runsForward, toward, type Direction } from './direction.js';
import type { Drawing } from './drawing.js';
import { rectangle, type Rect } from './frame.js';
import { edgeTitle, NAME_GAP, nodeName, type GraphOf } from './graph-nodes.js';
import { LabelRoom, markNode, type Spot } from './label-room.js';
import { valueLabel } from './named-values.js';
import { hatchable, hatched, hatchedLightly, type Paint } from './palette.js';
import { sankey, type SankeyNode } from './sankey-geometry.js';

/** How wide each node is along the flow, in units: d3-sankey's. */
const NODE_WIDTH = 24;

/** Where the layout's frame lies on the plot, and what a node's name needs to know of it. */
interface Frame {
  direction: Direction;
  /** Whether the flow runs across the chart, left or right. */
  horizontal: boolean;
  /** How far the flow runs. */
  along: number;
  /** The spacing of the columns, from one column's start to the next one's. */
  step: number;
  padding: number;
  /** The plot's point `across` the flow and `along` it, in the layout's frame. */
  project: (across: number, along: number) => Point;
}

export function layoutSankey(drawing: Drawing, series: GraphOf<'sankey'>, rect: Rect, paints: readonly Paint[]): void {
  const { direction } = series;
  const { horizontal, across, along } = axesOf(direction, rect);
  const layout = sankey({
    nodes: series.nodes.length,
    links: series.edges,
    align: series.align,
    extent: [0, 0, along, across],
    nodeWidth: NODE_WIDTH,
    nodePadding: series.padding,
  });
  const project = (acrossAt: number, alongAt: number): Point => toward(direction, rect, acrossAt, alongAt);
  for (const link of layout.links) {
    const title = edgeTitle(series.nodes, series.edges[link.index]!);
    if (!(link.width > 0)) {
      drawing.mark(title, []);
      continue;
    }
    const paint = paints[link.source.index]!;
    const { shape, corners } = band({ from: link.source.x1, to: link.target.x0, y0: link.y0, y1: link.y1, width: link.width }, project);
    const style = hatchable(corners) ? hatchedLightly(paint) : { stroke: paint.color, fill: 'none' };
    drawing.mark(title, [drawing.shape(shape, style, [series.name, 'edge', link.index], series.style)]);
  }
  // As the layout spaces its columns: every alignment puts a node in the last column, where the flow
  // ends, so the last layer is the last column.
  const layers = Math.max(...layout.nodes.map((node) => node.layer)) + 1;
  const frame: Frame = { direction, horizontal, along, step: (along - NODE_WIDTH) / (layers - 1), padding: series.padding, project };
  const room = new LabelRoom(drawing.lineHeight());
  layout.nodes.forEach((node, i) => {
    const item = series.nodes[i]!;
    // A node of no value has no bar and no name, only its tooltip.
    const drawn = node.value > 0;
    const box = boxOf(project(node.y0, node.x0), project(node.y1, node.x1));
    const shape = drawn ? drawing.shape(rectangle(box), hatched(paints[i]!), [series.name, item.name], series.style) : undefined;
    const name = nodeName(item, node.value, series.dataLabels);
    markNode(drawing, valueLabel({ name: item.name, value: node.value }), shape, name, drawn ? nameSpot(node, frame) : undefined, rect, room);
  });
}

/**
 * Where a band runs, in a layout's frame: from `from` to `to` along the flow, its middle at `y0` across
 * it at the start and at `y1` at the end, `width` across. A sankey's edge runs from its source's end to
 * its target's start; a parallel sets ribbon from one dimension's bar to the next one's.
 */
export interface Band {
  from: number;
  to: number;
  y0: number;
  y1: number;
  width: number;
}

/**
 * A band: its two sides each the cubic curve d3-sankey's link follows, from its start to its end with
 * both control points halfway between, its width apart. The corners say how thick it is.
 */
export function band({ from, to, y0, y1, width }: Band, project: (across: number, along: number) => Point): { shape: Shape; corners: Point[] } {
  const middle = (from + to) / 2;
  const half = width / 2;
  const [top0, top1, bottom0, bottom1] = [y0 - half, y1 - half, y0 + half, y1 + half];
  const at = (across: number, along: number): string => {
    const [x, y] = project(across, along);
    return `${coordinate(x)} ${coordinate(y)}`;
  };
  const d =
    `M${at(top0, from)} C${at(top0, middle)} ${at(top1, middle)} ${at(top1, to)}` +
    ` L${at(bottom1, to)} C${at(bottom1, middle)} ${at(bottom0, middle)} ${at(bottom0, from)} Z`;
  return { shape: { kind: 'path', d }, corners: [project(top0, from), project(top1, to), project(bottom1, to), project(bottom0, from)] };
}

function boxOf([x0, y0]: Point, [x1, y1]: Point): Rect {
  return { left: Math.min(x0, x1), top: Math.min(y0, y1), right: Math.max(x0, x1), bottom: Math.max(y0, y1) };
}

/**
 * Where a node's name goes: after the node along the flow in the first half of the chart, before it
 * in the second, so names lie between the columns, as far as the next column. Across a flow that runs
 * left or right it is level with the node's middle; across one that runs down or up it is centred on
 * the node, as wide as the node and the padding after it.
 */
function nameSpot(node: SankeyNode, { direction, horizontal, along, step, padding, project }: Frame): Spot {
  const after = (node.x0 + node.x1) / 2 < along / 2;
  const [x, y] = project((node.y0 + node.y1) / 2, after ? node.x1 + NAME_GAP : node.x0 - NAME_GAP);
  // Whether the name runs towards the end of the flow, on screen.
  const ahead = after === runsForward(direction);
  if (horizontal) {
    return { x, y, anchor: ahead ? 'start' : 'end', baseline: 'middle', room: step - NODE_WIDTH - 2 * NAME_GAP };
  }
  return { x, y, anchor: 'middle', baseline: ahead ? 'top' : 'bottom', room: node.y1 - node.y0 + padding };
}
