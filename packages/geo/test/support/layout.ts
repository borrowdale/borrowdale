import type { ChartLayout } from '@borrowdale/charts';

type Node = ChartLayout['nodes'][number];
type SketchNode = Extract<Node, { kind: 'sketch' }>;

/** The tooltips of a layout's marks, in the order they are drawn. */
export const titles = (layout: ChartLayout): string[] => layout.nodes.flatMap((node) => (node.kind === 'mark' ? [node.title] : []));

/** Every shape of a layout, those inside marks included. */
export const shapes = (layout: ChartLayout): SketchNode['sketch'][] =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : [node])).flatMap((node) => (node.kind === 'sketch' ? [node.sketch] : []));

/** The shapes drawn as lines of one colour and width. */
export const lines = (layout: ChartLayout, stroke: string, strokeWidth: number) =>
  shapes(layout).filter(({ paths }) => paths.some((path) => path.fill === 'none' && path.stroke === stroke && path.strokeWidth === strokeWidth));

/** The shapes whose first path is drawn in one colour. */
export const strokedIn = (layout: ChartLayout, stroke: string) => shapes(layout).filter(({ paths }) => paths[0]!.stroke === stroke);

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
