// Finds what a box drawn over a chart would hide from its reader: marks, labels, and the parts that a drawing notes.
import { Budget, type Point, type SketchPath } from '@borrowdale/core';
import { readPath } from '@borrowdale/core/internal';
import { textBounds } from '@borrowdale/text';
import type { Rect } from './frame.js';
import { hasArea, overlaps } from './label-room.js';
import { unknownNode } from './nodes.js';
import { polygonContains } from './polygon.js';
import type { ChartNode } from './types.js';

/** Whether something drawn has a part in a box. */
type Touches = (box: Rect) => boolean;

/** Something that a chart shows and its reader would miss. */
export interface Visible {
  kind: 'mark' | 'label' | 'noted';
  /** A mark's tooltip, a label's text, or what the drawing calls the part. */
  name: string;
  touches: Touches;
}

// How near a curve the lines are that stand for it, in user units: far less than a stroke is wide.
const FLATNESS = 0.1;

/**
 * What these nodes show that has to stay in sight: marks, labels, and what `noted` names. The rest of a drawing is
 * there to read those by: gridlines, the lines and ticks of axes, tracks, and annotations across the whole plot. Every path is
 * read once, when a box is first tried, for any number of boxes.
 */
export function visibleIn(nodes: readonly ChartNode[], noted: ReadonlyMap<ChartNode, string>): Visible[] {
  return nodes.flatMap((node): Visible[] => {
    const name = noted.get(node);
    if (name !== undefined) return [{ kind: 'noted', name, touches: touching(node) }];
    switch (node.kind) {
      case 'mark':
        return [{ kind: 'mark', name: node.title, touches: touching(node) }];
      case 'image':
        return [{ kind: 'mark', name: node.asset, touches: touching(node) }];
      case 'text':
        return [{ kind: 'label', name: node.text.text, touches: touching(node) }];
      case 'group':
        return visibleIn(node.nodes, noted).map((one) => ({ ...one, touches: movedBy(node, one.touches) }));
      case 'clip':
        return visibleIn(node.nodes, noted).map((one) => ({ ...one, touches: cutTo(node, one.touches) }));
      case 'sketch':
      case 'gradient':
        return [];
      default:
        return unknownNode(node);
    }
  });
}

function touching(node: ChartNode): Touches {
  switch (node.kind) {
    case 'sketch':
    case 'gradient':
      return anyOf(node.sketch.paths.map(pathTouching));
    case 'text':
      return boxTouching(textBounds(node.text));
    case 'image':
      return boxTouching(node);
    case 'mark':
      return anyOf(node.nodes.map(touching));
    case 'group':
      return movedBy(node, anyOf(node.nodes.map(touching)));
    case 'clip':
      return cutTo(node, anyOf(node.nodes.map(touching)));
    default:
      return unknownNode(node);
  }
}

const anyOf = (each: readonly Touches[]): Touches => (box) => each.some((touches) => touches(box));

const edgesOf = ({ x, y, width, height }: { x: number; y: number; width: number; height: number }): Rect => ({ left: x, top: y, right: x + width, bottom: y + height });

function boxTouching(place: Parameters<typeof edgesOf>[0]): Touches {
  const edges = edgesOf(place);
  // An empty text has a height and no width.
  return hasArea(edges) ? (box) => overlaps(edges, box) : () => false;
}

const movedBy = ({ x, y }: Extract<ChartNode, { kind: 'group' }>, touches: Touches): Touches =>
  ({ left, top, right, bottom }) => touches({ left: left - x, top: top - y, right: right - x, bottom: bottom - y });

/** What shows through a clip: nothing of its nodes is drawn outside it. */
function cutTo({ box: window }: Extract<ChartNode, { kind: 'clip' }>, touches: Touches): Touches {
  const { left, top, right, bottom } = edgesOf(window);
  return (box) => {
    const seen: Rect = { left: Math.max(left, box.left), top: Math.max(top, box.top), right: Math.min(right, box.right), bottom: Math.min(bottom, box.bottom) };
    return hasArea(seen) && touches(seen);
  };
}

/** Whether the stroke of a path runs through a box, or its fill lies in it. A dash counts as a whole line, and hatching as its strokes. */
function pathTouching({ d, stroke, strokeWidth, fill, fillRule }: SketchPath): Touches {
  const [stroked, filled] = [stroke !== 'none', fill !== 'none'];
  if (!stroked && !filled) return () => false;
  const outlines = once(() => outlinesOf(d));
  const reach = stroked ? strokeWidth / 2 : 0;
  return ({ left, top, right, bottom }) => {
    const box: Rect = { left: left - reach, top: top - reach, right: right + reach, bottom: bottom + reach };
    const near = outlines().filter(({ extent }) => overlaps(extent, box));
    if (near.some(({ points }) => runsThrough(points(), box, filled))) return true;
    if (!filled) return false;
    // No edge runs through the box, so the fill holds all of it or nothing. Only the even-odd rule leaves holes: a circle
    // drawn with a wobble is filled from two outlines, one in the other, and is solid.
    const middle: Point = [(left + right) / 2, (top + bottom) / 2];
    const around = near.filter(({ points }) => polygonContains(points(), middle)).length;
    return fillRule === 'evenodd' ? around % 2 === 1 : around > 0;
  };
}

/** One outline of a path: how far it reaches, and points on it close enough to stand for its curves. */
interface Outline {
  extent: Rect;
  points: () => readonly Point[];
}

function outlinesOf(d: string): Outline[] {
  // What is read here was drawn within the limits of a drawing, so reading it needs none of its own.
  const budget = new Budget(Number.MAX_SAFE_INTEGER);
  return readPath(d, budget).map(({ extent: [left, right, top, bottom], flattened }) => ({ extent: { left, right, top, bottom }, points: once(() => flattened(FLATNESS)) }));
}

/** Whether a line through these points has a part in the box. The outline of a fill is `closed`, whether the path says so or not. */
function runsThrough(points: readonly Point[], box: Rect, closed: boolean): boolean {
  if (points.length === 1 || closed) return points.some((point, i) => crosses(points.at(i - 1)!, point, box));
  return points.some((point, i) => i > 0 && crosses(points[i - 1]!, point, box));
}

/** Whether the line between two points has a part in the box: what is left of it once it is cut at each edge. */
function crosses([x0, y0]: Point, [x1, y1]: Point, { left, top, right, bottom }: Rect): boolean {
  const [startX, endX] = within(x0, x1, left, right);
  const [startY, endY] = within(y0, y1, top, bottom);
  return Math.max(startX, startY, 0) < Math.min(endX, endY, 1);
}

/** From which to which share of the way from `a` to `b` lies between `low` and `high`. */
function within(a: number, b: number, low: number, high: number): readonly [number, number] {
  if (a === b) return a > low && a < high ? [-Infinity, Infinity] : [Infinity, -Infinity];
  const [toLow, toHigh] = [(low - a) / (b - a), (high - a) / (b - a)];
  return toLow < toHigh ? [toLow, toHigh] : [toHigh, toLow];
}

/** What `make` makes, made when it is first asked for. */
export function once<T>(make: () => T): () => T {
  let made: { value: T } | undefined;
  return () => (made ??= { value: make() }).value;
}
