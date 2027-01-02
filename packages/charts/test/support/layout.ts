// Reading a chart layout back in tests: its marks, texts and the points its shapes pass through.
import { layoutChart, toSvgChart, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import type { Point, Sketch } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import type { ChartNode } from '../../src/types.js';
import { textBounds, type TextLayout } from '@borrowdale/text';
import { PAD } from '../../src/frame.js';
import { eachNode } from '../../src/nodes.js';

/** Every drawn node, those inside marks and clips included. */
function drawnNodes(layout: ChartLayout): ChartNode[] {
  const drawn: ChartNode[] = [];
  eachNode(layout.nodes, (node) => {
    if (node.kind !== 'mark' && node.kind !== 'clip') drawn.push(node);
  });
  return drawn;
}

/** The mark whose tooltip is `title`. */
export function mark(layout: ChartLayout, title: string): ChartNode {
  const found = layout.nodes.find((node) => node.kind === 'mark' && node.title === title);
  if (!found) {
    throw new Error(`No mark titled ${title}`);
  }
  return found;
}

/** The shapes of a mark, without its tooltip. */
export function shapesOf(layout: ChartLayout, title: string): ChartNode[] {
  const found = mark(layout, title);
  return found.kind === 'mark' ? found.nodes : [];
}

/**
 * The points the drawn shapes pass through: each path's starting points, line ends and the end of
 * each curve, not a curve's control points, which lie off the curve.
 */
export function pointsOnCurves(layout: ChartLayout): [number, number][] {
  const ds = drawnNodes(layout);
  const paths = ds.flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths.map((path) => path.d) : []));
  const onCurve = /(?:[ML]|C[^,]*,[^,]*,)\s*(-?[\d.]+)[ ,](-?[\d.]+)/g;
  return paths.flatMap((d) =>
    [...d.matchAll(onCurve)].map((match): [number, number] => [Number(match[1]), Number(match[2])]),
  );
}

/** The left, top, right and bottom of the points drawn by every mark titled `title`. */
export function boundsOf(layout: ChartLayout, title: string): number[] {
  const nodes = layout.nodes.filter((node) => node.kind === 'mark' && node.title === title);
  const points = pointsOnCurves({ ...layout, nodes });
  // Without strokes, as where no mark has the title or it holds only an image, the bounds would be infinite.
  if (points.length === 0) throw new Error(`No strokes in a mark titled ${title}`);
  const [xs, ys] = [points.map(([x]) => x), points.map(([, y]) => y)];
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

/** How many of those points lie outside the chart, or within `margin` of its edges. */
export function pointsOutside(layout: ChartLayout, margin = 0): number {
  const [right, bottom] = [layout.width - margin, layout.height - margin];
  return pointsOnCurves(layout).filter(([px, py]) => px < margin || py < margin || px > right || py > bottom).length;
}

/** How many labels reach outside the chart's padding. */
export function labelsOutside(layout: ChartLayout): number {
  const drawn = drawnNodes(layout);
  const labels = drawn.flatMap((node) => (node.kind === 'text' ? [textBounds(node.text)] : []));
  const [low, right, bottom] = [PAD - 0.01, layout.width - PAD + 0.01, layout.height - PAD + 0.01];
  return labels.filter((box) => box.x < low || box.y < low || box.x + box.width > right || box.y + box.height > bottom)
    .length;
}

/** The sketches drawn outside every mark, in drawing order: a tree's links. */
export function unmarkedSketches(layout: ChartLayout): Extract<ChartNode, { kind: 'sketch' }>[] {
  return layout.nodes.flatMap((node) => (node.kind === 'sketch' ? [node] : []));
}

/** From where to where a path that is drawn as one line runs. */
export function endsOfPath(d: string): [Point, Point] {
  const numbers = d.match(/-?[\d.]+/g)!.map(Number);
  return [[numbers[0]!, numbers[1]!], [numbers.at(-2)!, numbers.at(-1)!]];
}

/** How many paths each shape of the mark titled `title` is drawn with: an outline has one, a hatched shape two. */
export function pathCounts(layout: ChartLayout, title: string): number[] {
  return shapesOf(layout, title).map((node) => (node.kind === 'sketch' ? node.sketch.paths.length : 0));
}

/** The stroke and fill of each path of the mark titled `title`. */
export function paintsOf(layout: ChartLayout, title: string): string[][] {
  return shapesOf(layout, title).flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths.map(({ stroke, fill }) => [stroke, fill]) : []));
}

/** Every path of the shapes in marks, in drawing order. */
export function markPaths(layout: ChartLayout): Sketch['paths'] {
  return layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths : []));
}

/** The path data of the first path of the first shape of the mark titled `title`. */
export function firstPath(layout: ChartLayout, title: string): string {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.d : '';
}

export function titles(layout: ChartLayout): string[] {
  return layout.nodes.flatMap((node) => (node.kind === 'mark' ? [node.title] : []));
}

/** Each pair of drawn texts, in marks or not, whose boxes overlap, as "first / second". */
export function overlappingTexts(layout: ChartLayout): string[] {
  const drawn = drawnNodes(layout);
  const boxes = drawn.flatMap((node) => (node.kind === 'text' ? [{ text: node.text.text, ...textBounds(node.text) }] : []));
  return boxes.flatMap((a, i) =>
    boxes.slice(i + 1).flatMap((b) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height ? [`${a.text} / ${b.text}`] : [],
    ),
  );
}

/** The corners of a drawn text in order round it, turned as it is written. */
function outlineOf({ box: { x, y, width, height }, rotate, pivot: [px, py] }: TextLayout): Point[] {
  const turn = (rotate * Math.PI) / 180;
  const [c, s] = [cos(turn), sin(turn)];
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]].map(([cx, cy]) => [px + (cx! - px) * c - (cy! - py) * s, py + (cx! - px) * s + (cy! - py) * c]);
}

/** Whether all of one outline is beyond a side of the other. */
function isBeyondASide(one: readonly Point[], other: readonly Point[]): boolean {
  return other.some(([x1, y1], i) => {
    const [x2, y2] = other[(i + 1) % other.length]!;
    return one.every(([x, y]) => (x2 - x1) * (y - y1) - (y2 - y1) * (x - x1) <= 0);
  });
}

/** Each pair of drawn texts that lie on each other as they are turned, as "first / second": the upright boxes of two can overlap where they do not. */
export function textsOnEachOther(layout: ChartLayout): string[] {
  const drawn = drawnNodes(layout).flatMap((node) => (node.kind === 'text' ? [{ text: node.text.text, outline: outlineOf(node.text) }] : []));
  return drawn.flatMap((a, i) => drawn.slice(i + 1)
    .filter((b) => !isBeyondASide(a.outline, b.outline) && !isBeyondASide(b.outline, a.outline)).map((b) => `${a.text} / ${b.text}`));
}

/** The texts drawn outside marks whose boxes overlap the bounds of any mark. */
export function textsUnderMarks(layout: ChartLayout): string[] {
  const bounds = titles(layout).map((title) => boundsOf(layout, title));
  const outside = layout.nodes.flatMap((node) => (node.kind === 'text' ? [{ text: node.text.text, box: textBounds(node.text) }] : []));
  return outside
    .filter(({ box }) => bounds.some(([left, top, right, bottom]) =>
      box.x < right! && box.x + box.width > left! && box.y < bottom! && box.y + box.height > top!))
    .map(({ text }) => text);
}

export function texts(layout: ChartLayout): string[] {
  return layout.nodes.flatMap((node) => (node.kind === 'text' ? [node.text.text] : []));
}

/** A drawn text: the point it was placed at, and the box it covers there. */
export interface PlacedText {
  text: string;
  at: Point;
  box: ReturnType<typeof textBounds>;
}

/** Each drawn text, in marks or not. */
export function placedTexts(layout: ChartLayout): PlacedText[] {
  const drawn = drawnNodes(layout);
  return drawn.flatMap((node) =>
    node.kind === 'text' ? [{ text: node.text.text, at: node.text.pivot, box: textBounds(node.text) }] : [],
  );
}

/** Each drawn `text`, in drawing order. */
export function placedAs(layout: ChartLayout, text: string): PlacedText[] {
  return placedTexts(layout).filter((placed) => placed.text === text);
}

/** Where each drawn `text` was placed, in drawing order. */
export function placesOf(layout: ChartLayout, text: string): Point[] {
  return placedAs(layout, text).map((placed) => placed.at);
}

/** Laying a spec out, to be called by `toThrow`. */
export function laying(spec: unknown): () => ChartLayout {
  return () => layoutChart(spec as ChartSpec);
}

/** The tooltips of a spec's marks, as its SVG writes them. */
export function svgTitles(spec: ChartSpec): string[] {
  return [...toSvgChart(layoutChart(spec)).matchAll(/<title>([^<]*)<\/title>/g)].map((match) => match[1]!);
}
