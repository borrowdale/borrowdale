// Finds what a box drawn over a chart would hide from its reader: marks, labels, and the parts that a drawing notes.
import { Budget, type Point, type SketchPath } from '@borrowdale/core';
import { readPath, type Curve } from '@borrowdale/core/internal';
import { textBounds } from '@borrowdale/text';
import type { Steps } from './drawing.js';
import type { Rect } from './frame.js';
import { hasArea, overlaps } from './label-room.js';
import { unknownNode } from './nodes.js';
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

// How near a curve the line is that stands for a part of it, in user units: far less than a stroke is wide.
const FLATNESS = 0.1;

/**
 * What these nodes show that has to stay in sight: marks, labels, and what `noted` names. The rest of a drawing is
 * there to read those by: gridlines, the lines and ticks of axes, tracks, and annotations across the whole plot. Every path is
 * read once, when a box is first tried, for any number of boxes. What each box tries of it is counted in `tried`.
 */
export function visibleIn(nodes: readonly ChartNode[], noted: ReadonlyMap<ChartNode, string>, tried: Steps): Visible[] {
  return nodes.flatMap((node): Visible[] => {
    const name = noted.get(node);
    if (name !== undefined) return [{ kind: 'noted', name, touches: touching(node, tried) }];
    switch (node.kind) {
      case 'mark':
        return [{ kind: 'mark', name: node.title, touches: touching(node, tried) }];
      case 'image':
        return [{ kind: 'mark', name: node.asset, touches: touching(node, tried) }];
      case 'text':
        return [{ kind: 'label', name: node.text.text, touches: touching(node, tried) }];
      case 'group':
        return visibleIn(node.nodes, noted, tried).map((one) => ({ ...one, touches: movedBy(node, one.touches) }));
      case 'clip':
        return visibleIn(node.nodes, noted, tried).map((one) => ({ ...one, touches: cutTo(node, one.touches) }));
      case 'sketch':
      case 'gradient':
        return [];
      default:
        return unknownNode(node);
    }
  });
}

function touching(node: ChartNode, tried: Steps): Touches {
  switch (node.kind) {
    case 'sketch':
    case 'gradient':
      return anyOf(node.sketch.paths.map((path) => pathTouching(path, tried)));
    case 'text':
      return boxTouching(textBounds(node.text));
    case 'image':
      return boxTouching(node);
    case 'mark':
      return anyOf(node.nodes.map((one) => touching(one, tried)));
    case 'group':
      return movedBy(node, anyOf(node.nodes.map((one) => touching(one, tried))));
    case 'clip':
      return cutTo(node, anyOf(node.nodes.map((one) => touching(one, tried))));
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
function pathTouching({ d, stroke, strokeWidth, fill, fillRule }: SketchPath, tried: Steps): Touches {
  const [stroked, filled] = [stroke !== 'none' && strokeWidth > 0, fill !== 'none'];
  if (!stroked && !filled) return () => false;
  const outlines = once(() => outlinesOf(d, filled));
  const reach = stroked ? strokeWidth / 2 : 0;
  return ({ left, top, right, bottom }) => {
    const box: Rect = { left: left - reach, top: top - reach, right: right + reach, bottom: bottom + reach };
    tried.take(outlines().length);
    if (outlines().some(({ extent, parts }) => overlaps(extent, box) && parts.some((part) => runsThrough(part, box, tried)))) return true;
    if (!filled) return false;
    // No edge runs through the box, so the fill holds all of it or nothing. Only the even-odd rule leaves holes: a circle
    // drawn with a wobble is filled from two outlines, one in the other, and is solid.
    const middle: Point = [(left + right) / 2, (top + bottom) / 2];
    const around = outlines().filter(({ extent, parts }) => overlaps(extent, box) && runsAround(parts, middle, tried)).length;
    return fillRule === 'evenodd' ? around % 2 === 1 : around > 0;
  };
}

type Line = readonly [Point, Point];

/** One outline of a path: how far it reaches, and its lines and curves. */
interface Outline {
  extent: Rect;
  parts: (Line | Curve)[];
}

/** The outlines of a path. That of a fill is closed, whether the path says so or not. */
function outlinesOf(d: string, filled: boolean): Outline[] {
  // Each path is read once, and what is read was drawn within the limits of a drawing: only what boxes try of it is counted.
  return readPath(d, new Budget(Number.MAX_SAFE_INTEGER)).map(({ extent: [left, right, top, bottom], curves }) => {
    const parts = curves().map(straightened);
    const [start, end] = [parts[0]?.[0], parts.at(-1)?.at(-1)];
    if (filled && start && end) parts.push([end, start]);
    return { extent: { left, right, top, bottom }, parts };
  });
}

/** A curve as the line between its ends, where it is nowhere further than FLATNESS from that: it is not, where neither control point is. */
function straightened(curve: Curve): Line | Curve {
  const [start, first, second, end] = curve;
  return distanceTo(first, start, end) <= FLATNESS && distanceTo(second, start, end) <= FLATNESS ? [start, end] : curve;
}

/** How far a point is from the line between two others, which ends at them. */
function distanceTo([x, y]: Point, [x0, y0]: Point, [x1, y1]: Point): number {
  const [across, down] = [x1 - x0, y1 - y0];
  const length = across * across + down * down;
  const along = length === 0 ? 0 : Math.max(0, Math.min(1, ((x - x0) * across + (y - y0) * down) / length));
  const [dx, dy] = [x - x0 - along * across, y - y0 - along * down];
  return Math.sqrt(dx * dx + dy * dy);
}

/** The two halves of a curve, by de Casteljau's construction, each a line where it is straight. */
function halvesOf([a, b, c, d]: Curve): (Line | Curve)[] {
  const [ab, bc, cd] = [between(a, b), between(b, c), between(c, d)];
  const [abc, bcd] = [between(ab, bc), between(bc, cd)];
  const middle = between(abc, bcd);
  return [straightened([a, ab, abc, middle]), straightened([middle, bcd, cd, d])];
}

const between = ([x0, y0]: Point, [x1, y1]: Point): Point => [(x0 + x1) / 2, (y0 + y1) / 2];

/** The box round the ends and the control points of a curve, which holds all of it. */
const boxRound = ([a, b, c, d]: Curve): Rect => ({
  left: Math.min(a[0], b[0], c[0], d[0]), top: Math.min(a[1], b[1], c[1], d[1]), right: Math.max(a[0], b[0], c[0], d[0]), bottom: Math.max(a[1], b[1], c[1], d[1]),
});

const isLine = (part: Line | Curve): part is Line => part.length === 2;

/** Whether a line or a curve has a part in the box. Only where a curve comes near it is it halved: a long one has thousands of parts, and few matter to a box. */
function runsThrough(part: Line | Curve, box: Rect, tried: Steps): boolean {
  tried.take(1);
  if (isLine(part)) return crosses(part, box);
  return overlaps(boxRound(part), box) && halvesOf(part).some((half) => runsThrough(half, box, tried));
}

/** Whether a closed outline runs around a point: whether a line from it to the right meets the outline an odd number of times. */
const runsAround = (parts: Outline['parts'], point: Point, tried: Steps): boolean =>
  parts.reduce((met, part) => met + timesMet(part, point, tried), 0) % 2 === 1;

/** How often a line from a point to the right meets a line or a curve. */
function timesMet(part: Line | Curve, point: Point, tried: Steps): number {
  tried.take(1);
  const [x, y] = point;
  if (isLine(part)) {
    const [[x0, y0], [x1, y1]] = part;
    return y0 > y !== y1 > y && x < x1 + ((x0 - x1) * (y - y1)) / (y0 - y1) ? 1 : 0;
  }
  const { top, right, bottom } = boxRound(part);
  if (top > y || bottom <= y || right <= x) return 0;
  return halvesOf(part).reduce((met, half) => met + timesMet(half, point, tried), 0);
}

/** Whether a line has a part in the box: what is left of it once it is cut at each edge. */
function crosses([[x0, y0], [x1, y1]]: Line, { left, top, right, bottom }: Rect): boolean {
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
