// Draws a chord diagram: d3-chord's layout of each node as an arc of a ring, with room for the names
// around it. Ribbons follow d3-chord's `ribbon` and `ribbonArrow`: each end an arc inside the ring,
// joined to the other by quadratic curves through the centre, or, directed, narrowing to an arrowhead
// at the target. Lines are laid out directed too, one for each edge, so that a node that only receives
// still has an arc, and each joins the middles of its edge's ends by the same curve. Each arc is drawn
// as two that meet at its middle, as a slice's edges are.
import type { Point, Shape } from '@borrowdale/core';
import { chordLayout, groupValues, type Chord, type ChordEnd } from './chord-geometry.js';
import { coordinate } from './curves.js';
import type { Drawing, SeedKey } from './drawing.js';
import type { Rect } from './frame.js';
import { alignTowards, polarFrame, RADIANS, sliceShape, splitArc, type PolarFrame } from './geometry.js';
import { edgeTitle, NAME_GAP, nodeName, type GraphOf } from './graph-nodes.js';
import type { ChordLinks } from './graph-series.js';
import { LabelRoom, markNode, MOST_NAME_ROOM, widest } from './label-room.js';
import { valueLabel } from './named-values.js';
import { hatchableWidth, hatched, hatchedLightly, LINE_WIDTH, type Paint } from './palette.js';
import { unhandled } from './statistics/types.js';
import type { ChartNode } from './types.js';

/** How thick the ring of node arcs is, as a share of its outer radius. */
const RING_SHARE = 0.06;
/**
 * How long an arrowhead is, in units: d3-chord's `ribbonArrow` default. Unlike d3, it is at most a
 * quarter of the ribbons' radius, so on a small ring the head never reaches past the centre.
 */
const HEAD = 10;
/** Whether each way of joining nodes is laid out as one chord to an edge: a ribbon holds both ways. */
const DIRECTED = { ribbon: false, arrow: true, line: true } as const satisfies Record<ChordLinks, boolean>;

export function layoutChord(drawing: Drawing, series: GraphOf<'chord'>, rect: Rect, paints: readonly Paint[]): void {
  const { nodes, edges } = series;
  const n = nodes.length;
  const matrix = new Float64Array(n * n);
  // Where each edge is in the matrix; -1 where no edge is.
  const edgeAt = new Int32Array(n * n).fill(-1);
  edges.forEach((edge, i) => {
    matrix[edge.source * n + edge.target] = edge.value;
    edgeAt[edge.source * n + edge.target] = i;
  });
  const center: Point = [(rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2];
  const half = Math.min(rect.right - rect.left, rect.bottom - rect.top) / 2;
  const directed = DIRECTED[series.links];
  const values = groupValues(matrix, n, directed);
  const names = nodes.map((node, i) => nodeName(node, values[i], series.dataLabels));
  // A name beside the ring takes its width; one above or below it, a line's height.
  const room = Math.min(Math.max(drawing.lineHeight(), widest(drawing, names)) + NAME_GAP, half * MOST_NAME_ROOM);
  const outer = half - room;
  const inner = outer * (1 - RING_SHARE);
  const frame = polarFrame(center, outer, inner);
  // The padding is measured along the ring's outer edge, and the pads take at most half the ring.
  const padAngle = Math.min(series.padding / outer, Math.PI / n);
  const { groups, chords } = chordLayout(matrix, n, padAngle, directed);
  const drawn = new Set<number>();
  for (const chord of chords) {
    const ids = edgesOf(chord, edgeAt, n, directed);
    ids.forEach((id) => drawn.add(id));
    const title = ids.map((id) => edgeTitle(nodes, edges[id]!)).join(', ');
    drawing.mark(title, [chordMark(drawing, chord, series, frame, paints[chord.source.index]!, [series.name, 'edge', ids[0]!])]);
  }
  edges.forEach((edge, i) => {
    if (!drawn.has(i)) drawing.mark(edgeTitle(nodes, edge), []);
  });
  const labels = new LabelRoom(drawing.lineHeight());
  groups.forEach((group, i) => {
    const node = nodes[i]!;
    const [from, to] = [group.startAngle / RADIANS, group.endAngle / RADIANS];
    // A node whose arc has no length, as one that only receives has with ribbons, keeps only its tooltip.
    const drawn = to > from;
    const middle = (from + to) / 2;
    const [x, y] = frame.point(middle, outer + NAME_GAP);
    const shape = drawn ? drawing.shape(sliceShape(center, outer, inner, from, to), hatched(paints[i]!), [series.name, node.name], series.style) : undefined;
    const spot = drawn ? { x, y, ...alignTowards(middle, true), room: room - NAME_GAP } : undefined;
    markNode(drawing, valueLabel({ name: node.name, value: group.value }), shape, names[i]!, spot, rect, labels);
  });
}

/** The edges a chord draws: its source's to its target first, then, undirected, the one back. */
function edgesOf(chord: Chord, edgeAt: Int32Array, n: number, directed: boolean): number[] {
  const [s, t] = [chord.source.index, chord.target.index];
  const ids = directed ? [edgeAt[s * n + t]!] : [edgeAt[s * n + t]!, edgeAt[t * n + s]!];
  return ids.filter((id) => id >= 0);
}

/** A chord drawn as `series.links` joins nodes, in its source's paint. */
function chordMark(drawing: Drawing, chord: Chord, series: GraphOf<'chord'>, frame: PolarFrame, paint: Paint, key: SeedKey): ChartNode {
  const shape = chordShape(chord, series.links, frame.center, frame.hole);
  if (series.links === 'line') return drawing.outline(shape, { stroke: paint.color, strokeWidth: LINE_WIDTH }, key, series.style);
  const { source, target } = chord;
  const wide = hatchableWidth(frame.hole * Math.max(source.endAngle - source.startAngle, target.endAngle - target.startAngle));
  return drawing.shape(shape, wide ? hatchedLightly(paint) : { stroke: paint.color, fill: 'none' }, key, series.style);
}

/**
 * A chord's path inside a ring of radius `r` about `center`. A ribbon or an arrow runs along the
 * source's end, across to the target and back through the centre; a line joins the middles of its
 * ends through the centre.
 */
export function chordShape({ source, target }: Chord, links: ChordLinks, center: Point, r: number): Shape {
  const frame = polarFrame(center, r, 0);
  const at = (radius: number, radians: number): string => {
    const [x, y] = frame.point(radians / RADIANS, radius);
    return `${coordinate(x)} ${coordinate(y)}`;
  };
  const curveTo = (radius: number, radians: number): string => ` Q${coordinate(center[0])} ${coordinate(center[1])} ${at(radius, radians)}`;
  const arc = (end: ChordEnd): string => splitArc(at, r, middleOf(end), end.endAngle);
  const filled = (towardTarget: string): Shape => ({
    kind: 'path',
    d: `M${at(r, source.startAngle)}${arc(source)}${towardTarget}${curveTo(r, source.startAngle)} Z`,
  });
  switch (links) {
    case 'ribbon':
      return filled(`${curveTo(r, target.startAngle)}${arc(target)}`);
    case 'arrow': {
      const head = Math.min(HEAD, r / 4);
      return filled(`${curveTo(r - head, target.startAngle)} L${at(r, middleOf(target))} L${at(r - head, target.endAngle)}`);
    }
    case 'line':
      return { kind: 'path', d: `M${at(r, middleOf(source))}${curveTo(r, middleOf(target))}` };
    default:
      return unhandled(links);
  }
}

function middleOf({ startAngle, endAngle }: ChordEnd): number {
  return (startAngle + endAngle) / 2;
}
