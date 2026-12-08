// Draws a network: its nodes placed by d3-force's layout (`force.ts`), then fitted into the plot by one
// scale for both axes, filling it in its tighter direction, and centred, so the layout's distances keep
// their proportions; dots, edges and names keep their own sizes. Each edge is a straight line or, with
// `links: 'arrow'`, a line ending in an arrowhead at its target's dot; the two edges that join the same
// nodes both ways bow apart, each to its own side, so neither hides the other. With values, an edge is
// as wide as its value is of the largest. Each node is a dot, its name beside it, to the right or else
// to the left, where it fits clear of the other names and dots. Every node is laid out and drawn, one
// with no edge to draw too: the forces place it as d3's do, where the other graph displays draw such a
// node not at all.
import type { Point, Shape } from '@borrowdale/core';
import { coordinate } from './curves.js';
import type { Drawing } from './drawing.js';
import { forceLayout } from './force.js';
import type { Rect } from './frame.js';
import { DOT_REACH, markEdges, MAX_EDGE_WIDTH, NAME_GAP, nodeLabels, type GraphOf } from './graph-nodes.js';
import type { CheckedEdge } from './graph-series.js';
import { LabelRoom, markNode, type Spot } from './label-room.js';
import { POINT_SIZE, solid } from './marks.js';
import type { Paint } from './palette.js';

/** Half the least distance the collide force keeps between two nodes' centres: a dot and half a gap. */
export const COLLIDE_RADIUS = POINT_SIZE / 2 + NAME_GAP / 2;
/** An arrowhead's length along its edge, and its width beyond the edge's own, in units. */
const ARROW_LENGTH = 8;
const ARROW_WIDTH = 6;
/** How far a bowed edge stands off the straight line at its middle, as a share of the line's length. */
const BOW = 1 / 8;
/** Units added to the fit's margins against rounding: below the hundredths that drawings are written to. */
const FIT_SLACK = 0.01;
/** A name written level with its node, as both of its spots write it. */
const LEVEL = { anchor: 'start', baseline: 'middle' } as const;

export function layoutNetwork(drawing: Drawing, series: GraphOf<'network'>, rect: Rect, paints: readonly Paint[]): void {
  const { nodes, edges } = series;
  const shown = edges.filter((edge) => edge.value !== 0);
  const laid = forceLayout(nodes.length, shown, COLLIDE_RADIUS);
  const pairs = new Set(shown.map((edge) => `${edge.source} ${edge.target}`));
  const bowed = (edge: CheckedEdge): boolean => series.links === 'arrow' && pairs.has(`${edge.target} ${edge.source}`);
  // A bowed edge reaches out to the middle of its curve, which the fit must keep on the plot too.
  const reaches = shown.filter(bowed).map((edge) => bowTop(laid[edge.source]!, laid[edge.target]!));
  // Each node's name as written, and how far the names reach above and below a node, level with it.
  const { names, titles } = nodeLabels(series);
  const level = Math.max(...names.map((name) => {
    const { up, down } = drawing.extent(name, LEVEL);
    return Math.max(up, down);
  }));
  // Room at the plot's edges: half a dot, or of the widest edge or arrowhead, which can run along an
  // edge of the plot, and above and below the names' reach, each a hundredth more, as the fit's
  // arithmetic can round a node at an edge a hair past it.
  const widest = series.links === 'arrow' ? MAX_EDGE_WIDTH + ARROW_WIDTH : MAX_EDGE_WIDTH;
  const across = Math.max(POINT_SIZE, widest) / 2 + FIT_SLACK;
  const places = fit(laid, reaches, rect, across, Math.max(across, level + FIT_SLACK));
  markEdges(drawing, series, (edge, width, i) => {
    const paint = paints[edge.source]!;
    const [from, to] = [places[edge.source]!, places[edge.target]!];
    const key = [series.name, 'edge', i];
    if (series.links === 'line') {
      return [drawing.outline({ kind: 'linearPath', points: [from, to] }, { stroke: paint.color, strokeWidth: width }, key, series.style)];
    }
    const arrow = arrowShapes(from, to, width, bowed(edge));
    return arrow === undefined ? [] : [
      drawing.outline(arrow.shaft, { stroke: paint.color, strokeWidth: width }, key, series.style),
      drawing.shape(arrow.head, solid(paint.color), [...key, 'head'], series.style),
    ];
  });
  const labels = new LabelRoom(drawing.lineHeight());
  // Every dot takes its room first, so that no name is written across another node's dot.
  for (const [x, y] of places) labels.add({ left: x - POINT_SIZE / 2, top: y - POINT_SIZE / 2, right: x + POINT_SIZE / 2, bottom: y + POINT_SIZE / 2 });
  nodes.forEach((node, i) => {
    const [x, y] = places[i]!;
    const shape = drawing.shape({ kind: 'circle', cx: x, cy: y, diameter: POINT_SIZE }, solid(paints[i]!.color), [series.name, node.name], series.style);
    const spots: Spot[] = [
      { x: x + DOT_REACH, y, ...LEVEL, room: rect.right - x - DOT_REACH },
      { x: x - DOT_REACH, y, anchor: 'end', baseline: 'middle', room: x - DOT_REACH - rect.left },
    ];
    markNode(drawing, titles[i]!, shape, names[i]!, spots, rect, labels);
  });
}

/**
 * The layout's points scaled into `rect` by one factor, so that they and `reaches` lie `marginX` in from
 * its sides and `marginY` in from its top and bottom, the tighter direction filled, and centred. An axis
 * along which everything lies at one place takes its scale from the other; a single point sits at the
 * centre.
 */
function fit(points: readonly Point[], reaches: readonly Point[], rect: Rect, marginX: number, marginY: number): Point[] {
  const all = [...points, ...reaches];
  const xs = all.map(([x]) => x);
  const ys = all.map(([, y]) => y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const room = [rect.right - rect.left - 2 * marginX, rect.bottom - rect.top - 2 * marginY];
  const scale = Math.max(0, Math.min(x1 > x0 ? room[0]! / (x1 - x0) : Infinity, y1 > y0 ? room[1]! / (y1 - y0) : Infinity));
  const [cx, cy] = [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2];
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2];
  // A lone point has no extent at all, so no scale: it sits at the centre.
  const s = Number.isFinite(scale) ? scale : 0;
  return points.map(([x, y]): Point => [cx + (x - mx) * s, cy + (y - my) * s]);
}

/** The middle of the curve that bows the edge from `from` to `to`, half its control point's stand-off. */
function bowTop(from: Point, to: Point): Point {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  return [(from[0] + to[0]) / 2 + (dy * BOW) / 2, (from[1] + to[1]) / 2 - (dx * BOW) / 2];
}

/**
 * An arrow from `from` to `to`: its shaft, straight or, `bowed`, a quadratic curve standing off to the
 * left of its way, and its head, a triangle whose tip touches the target's dot. Where the room between
 * the two dots is shorter than a head, the head shrinks to it, its width beyond the shaft's with it, so
 * the shaft never runs back past its source; where the dots touch or overlap, there is nothing to draw.
 */
export function arrowShapes(from: Point, to: Point, width: number, bowed: boolean): { shaft: Shape; head: Shape } | undefined {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.sqrt(dx * dx + dy * dy);
  const room = length - POINT_SIZE;
  if (room <= 0) return undefined;
  const share = Math.min(1, room / ARROW_LENGTH);
  // The control point of a bowed shaft, off the middle to the left of the way from `from` to `to`.
  const control: Point | undefined = bowed ? [(from[0] + to[0]) / 2 + dy * BOW, (from[1] + to[1]) / 2 - dx * BOW] : undefined;
  // The head points along the shaft's last direction: from the control point, or from `from`.
  const [ux, uy] = control === undefined ? [dx / length, dy / length] : unit(control, to);
  const tip: Point = [to[0] - (ux * POINT_SIZE) / 2, to[1] - (uy * POINT_SIZE) / 2];
  const base: Point = [tip[0] - ux * ARROW_LENGTH * share, tip[1] - uy * ARROW_LENGTH * share];
  const half = (ARROW_WIDTH * share + width) / 2;
  const head: Shape = {
    kind: 'polygon',
    points: [tip, [base[0] - uy * half, base[1] + ux * half], [base[0] + uy * half, base[1] - ux * half]],
  };
  const point = ([x, y]: Point): string => `${coordinate(x)} ${coordinate(y)}`;
  const shaft: Shape = control === undefined
    ? { kind: 'linearPath', points: [from, base] }
    : { kind: 'path', d: `M${point(from)} Q${point(control)} ${point(base)}` };
  return { shaft, head };
}

/** The unit vector from `a` toward `b`. */
function unit(a: Point, b: Point): Point {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.sqrt(dx * dx + dy * dy);
  return [dx / length, dy / length];
}
