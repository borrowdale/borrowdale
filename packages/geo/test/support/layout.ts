import type { ChartLayout } from '@borrowdale/charts';
import { textBounds, type TextLayout } from '@borrowdale/text';
import { expect } from 'vitest';

type Node = ChartLayout['nodes'][number];
type SketchNode = Extract<Node, { kind: 'sketch' }>;

/** The hatching of a region with no value, and the ground under it. */
export const GREY = '#b8b8b8';
export const GROUND = '#ececec';
/** A colour axis whose colours say how large a value from 0 to 10 is. */
export const BLACK_TO_WHITE = { type: 'linear', min: 0, max: 10, stops: ['#000000', '#ffffff'] };

/** Numbers that are to be matched but for rounding. */
export const near = (numbers: readonly number[], digits: number): number[] => numbers.map((number) => expect.closeTo(number, digits) as number);

/** The tooltips of a layout's marks, in the order they are drawn. */
export const titles = (layout: ChartLayout): string[] => layout.nodes.flatMap((node) => (node.kind === 'mark' ? [node.title] : []));

/** The shapes of each mark of a layout, in the order they are drawn. */
export const marksOf = (layout: ChartLayout): SketchNode['sketch'][][] =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' ? [shapes({ ...layout, nodes: [node] })] : []));

/** The shapes of the marks whose tooltip is `title`. */
export const shapesOf = (layout: ChartLayout, title: string): SketchNode['sketch'][] =>
  shapes({ ...layout, nodes: layout.nodes.filter((node) => node.kind === 'mark' && node.title === title) });

/** Every shape of a layout, those inside marks included. */
export const shapes = (layout: ChartLayout): SketchNode['sketch'][] =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [node])).flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : []));

/** The shapes drawn as lines of one colour and width. */
export const lines = (layout: ChartLayout, stroke: string, strokeWidth: number) =>
  shapes(layout).filter(({ paths }) => paths.some((path) => path.fill === 'none' && path.stroke === stroke && path.strokeWidth === strokeWidth));

/** The shapes whose first path is drawn in one colour. */
export const strokedIn = (layout: ChartLayout, stroke: string) => shapes(layout).filter(({ paths }) => paths[0]!.stroke === stroke);

/** The shapes whose first path is filled in one colour. */
export const filledIn = (layout: ChartLayout, fill: string) => shapes(layout).filter(({ paths }) => paths[0]!.fill === fill);

/** The shapes drawn as one path of two rings, the inner one left open. */
export const withHole = (layout: ChartLayout) =>
  shapes(layout).filter(({ paths }) => paths.some((path) => path.fillRule === 'evenodd' && (path.d.match(/M/g) ?? []).length === 2));

/** The solid fills of a layout, by colour. */
export const fills = (layout: ChartLayout): string[] => shapes(layout).flatMap(({ paths }) => paths.map(({ fill }) => fill).filter((fill) => fill !== 'none'));

/** How far across and down every number of some drawn paths reaches: `[left, top, right, bottom]`. */
export function reach(sketches: readonly SketchNode['sketch'][]): [number, number, number, number] {
  const numbers = sketches.flatMap(({ paths }) => paths.flatMap(({ d }) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)));
  const [across, down] = [numbers.filter((_, i) => i % 2 === 0), numbers.filter((_, i) => i % 2 === 1)];
  return [Math.min(...across), Math.min(...down), Math.max(...across), Math.max(...down)];
}

/** How far each shape of a layout reaches. */
export const reaches = (layout: ChartLayout) => shapes(layout).map((shape) => reach([shape]));

/** How many strokes of a drawn line run down the drawing within a unit of `across` for more than 10 units. */
export function strokesAcross({ paths }: SketchNode['sketch'], across: number): number {
  return paths.flatMap(({ d }) => d.split('M').slice(1)).filter((stroke) => {
    const numbers = (stroke.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    const downs = numbers.filter((_, i) => i % 2 === 1);
    return numbers.every((x, i) => i % 2 === 1 || Math.abs(x - across) < 1) && Math.max(...downs) - Math.min(...downs) > 10;
  }).length;
}

/** What is written on the regions of a layout: each text, its colour and the box it takes. */
export const written = (layout: ChartLayout) =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [])).flatMap((node) => (node.kind === 'text' ? [{ text: node.text.text, fill: node.fill, box: textBounds(node.text) }] : []));

/** The texts written on the regions of a layout. */
export const textsOn = (layout: ChartLayout) => written(layout).map(({ text }) => text);

/** What is written outside the marks of a layout, each text with its box. */
export const besides = (layout: ChartLayout) => layout.nodes.flatMap((node) => (node.kind === 'text' ? [{ text: node.text.text, ...textBounds(node.text) }] : []));

/** What is written outside the marks of a layout. */
export const wordsBeside = (layout: ChartLayout): string[] => besides(layout).map(({ text }) => text);

/** How many white plates a layout puts under names outside its marks. */
export const platesOf = (layout: ChartLayout): number => layout.nodes.filter((node) => node.kind === 'sketch' && node.sketch.paths[0]!.fill === '#ffffff').length;

/** What a layout draws before its regions: its legend and what closes the seams, on a map without a title and a graticule. */
const beforeRegions = (layout: ChartLayout): Node[] => layout.nodes.slice(0, layout.nodes.findIndex((node) => node.kind === 'mark'));

/** The shapes of a legend, but for its colour ramp. The lines under the seams between regions, one stroke each, are none of it. */
export const legendShapes = (layout: ChartLayout) => beforeRegions(layout).flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : []))
  .filter(({ paths }) => paths.length > 1 || paths[0]!.fill !== 'none');

function edgesOf(text: TextLayout) {
  const { x, y, width, height } = textBounds(text);
  return { text: text.text, left: x, top: y, right: x + width, bottom: y + height };
}

/** Each text of a legend, and how far it reaches. */
export const legendTexts = (layout: ChartLayout) => beforeRegions(layout).flatMap((node) => (node.kind === 'text' ? [edgesOf(node.text)] : []));
/** What a legend says, in the order it is drawn. */
export const legendWords = (layout: ChartLayout): string[] => legendTexts(layout).map(({ text }) => text);
/** How far some texts of a legend reach, each by what it says. */
export const legendTextsOf = (layout: ChartLayout, ...texts: string[]) => texts.map((text) => legendTexts(layout).find((found) => found.text === text)!);
