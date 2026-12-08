// Draws an arc diagram: the nodes as dots spaced evenly along a line, in order, with room beside the
// line for their names, and each edge as half an ellipse from one node to the other. One factor sets
// every arc's height from its span, so the arcs keep their order and are half circles where the plot
// has room for the longest. Each arc is drawn as two quarters that meet at its top, so its side of the
// line never rests on a single arc of exactly half a turn. With values, an arc is as wide as its value
// is of the largest.
import type { Shape } from '@borrowdale/core';
import { coordinate } from './curves.js';
import type { Drawing } from './drawing.js';
import type { Rect } from './frame.js';
import { edgeTitle, NAME_GAP, nodeName, type GraphOf } from './graph-nodes.js';
import { LabelRoom, markNode, MOST_NAME_ROOM, widest, type Spot } from './label-room.js';
import { POINT_SIZE, solid } from './marks.js';
import { valueLabel } from './named-values.js';
import { LINE_WIDTH, type Paint } from './palette.js';

/** How wide the arc of the largest value is, in units. */
const MAX_ARC_WIDTH = 8;
/** How far a node's name is from its centre: past its dot, and the gap. */
const REACH = POINT_SIZE / 2 + NAME_GAP;

export function layoutArcDiagram(drawing: Drawing, series: GraphOf<'arc'>, rect: Rect, paints: readonly Paint[]): void {
  const { nodes, edges, valued } = series;
  const horizontal = series.orientation === 'horizontal';
  const [along, across] = horizontal ? [rect.right - rect.left, rect.bottom - rect.top] : [rect.bottom - rect.top, rect.right - rect.left];
  // Each node's edges' values added up, where the edges give values.
  const totals = nodes.map(() => 0);
  edges.forEach((edge) => {
    totals[edge.source]! += edge.value ?? 0;
    totals[edge.target]! += edge.value ?? 0;
  });
  const names = nodes.map((node, i) => nodeName(node, valued ? totals[i] : undefined, series.dataLabels));
  const room = Math.min(widest(drawing, names) + NAME_GAP + POINT_SIZE / 2, across * MOST_NAME_ROOM);
  const step = along / nodes.length;
  const positions = nodes.map((_, i) => (horizontal ? rect.left : rect.top) + step * (i + 0.5));
  // The line: up from the bottom of a horizontal diagram, in from the left of a vertical one.
  const line = horizontal ? rect.bottom - room : rect.left + room;
  const largest = Math.max(...edges.map((edge) => edge.value ?? 0));
  const shown = edges.filter((edge) => edge.value !== 0);
  // A node with no edge above 0 has no dot and no name, only its tooltip.
  const joined = new Set(shown.flatMap((edge) => [edge.source, edge.target]));
  const longest = Math.max(...shown.map((edge) => Math.abs(positions[edge.target]! - positions[edge.source]!)));
  // The arcs' height is their half-span times this, so the highest fits, its stroke and all.
  const factor = Math.max(0, Math.min(1, (across - room - MAX_ARC_WIDTH / 2) / (longest / 2)));
  edges.forEach((edge, i) => {
    const title = edgeTitle(nodes, edge);
    if (edge.value === 0) {
      drawing.mark(title, []);
      return;
    }
    const [s, t] = [positions[edge.source]!, positions[edge.target]!];
    const [a, b] = [Math.min(s, t), Math.max(s, t)];
    const width = edge.value === undefined ? LINE_WIDTH : (MAX_ARC_WIDTH * edge.value) / largest;
    const paint = paints[edge.source]!;
    const shape = arcShape(a, b, line, factor, horizontal);
    drawing.mark(title, [drawing.outline(shape, { stroke: paint.color, strokeWidth: width }, [series.name, 'edge', i], series.style)]);
  });
  const labels = new LabelRoom(drawing.lineHeight());
  nodes.forEach((node, i) => {
    const [x, y] = horizontal ? [positions[i]!, line] : [line, positions[i]!];
    const drawn = joined.has(i);
    const shape = drawn ? drawing.shape({ kind: 'circle', cx: x, cy: y, diameter: POINT_SIZE }, solid(paints[i]!.color), [series.name, node.name], series.style) : undefined;
    // A horizontal diagram's names read up from below the line; a vertical one's end before it.
    const spot: Spot = horizontal
      ? { x, y: y + REACH, anchor: 'end', baseline: 'middle', rotate: -90, room: room - REACH }
      : { x: x - REACH, y, anchor: 'end', baseline: 'middle', room: room - REACH };
    markNode(drawing, valued ? valueLabel({ name: node.name, value: totals[i]! }) : node.name, shape, names[i]!, drawn ? spot : undefined, rect, labels);
  });
}

/**
 * Half an ellipse from `a` to `b` along the line at `line`, above a horizontal line or to the right of
 * a vertical one, its height across the line its half-span times `factor`.
 */
function arcShape(a: number, b: number, line: number, factor: number, horizontal: boolean): Shape {
  const half = (b - a) / 2;
  const middle = (a + b) / 2;
  const height = half * factor;
  const point = (along: number, off: number): string =>
    horizontal ? `${coordinate(along)} ${coordinate(line - off)}` : `${coordinate(line + off)} ${coordinate(along)}`;
  const radii = horizontal ? `${coordinate(half)} ${coordinate(height)}` : `${coordinate(height)} ${coordinate(half)}`;
  // Clockwise on the plot: from the start up over the top (or out to the right) and down to the end.
  return { kind: 'path', d: `M${point(a, 0)} A${radii} 0 0 1 ${point(middle, height)} A${radii} 0 0 1 ${point(b, 0)}` };
}
