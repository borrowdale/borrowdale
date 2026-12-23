// Reading a figure of several charts back in tests: where each panel's plot stands, and what is written beside it.
import type { ChartLayout, LinearAxis, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import type { ChartNode } from '../../src/types.js';
import { GRID, INK } from '../../src/palette.js';
import { layoutPanels } from '../../src/panels.js';

type Group = Extract<ChartNode, { kind: 'group' }>;

/** Without roughness a line runs exactly where it is laid out, so a plot can be read off its axes. */
export const EXACT = { roughness: 0 };

export const linear = (options: Omit<LinearAxis, 'type'> = {}): LinearAxis => ({ type: 'linear', ...options });

/** A line from (0, 1) to (5, 3) in a panel. */
export function linePanel(name: string, x: Omit<LinearAxis, 'type'> = {}, y: Omit<LinearAxis, 'type'> = {}): PanelSpec {
  return { axes: { x: linear(x), y: linear(y) }, series: [{ type: 'xyLine', name, data: [[0, 1], [5, 3]] }] };
}

/** One bar for each of the categories, in a panel. */
export function barPanel(name: string, categories: string[], data: number[]): PanelSpec {
  return { axes: { x: { type: 'band', categories }, y: linear() }, series: [{ type: 'bar', name, data }] };
}

/** A figure of these panels, 600 by 400, drawn without roughness. */
export function figure(panels: PanelSpec[], options: Partial<PanelsSpec> = {}): ChartLayout {
  return layoutPanels({ width: 600, height: 400, style: EXACT, ...options, panels });
}

/** Laying a figure out, to be called by `toThrow`. */
export function layingPanels(panels: unknown[], options: object = {}): () => ChartLayout {
  return () => figure(panels as PanelSpec[], options as Partial<PanelsSpec>);
}

export function groupsOf(layout: ChartLayout): Group[] {
  return layout.nodes.flatMap((node) => (node.kind === 'group' ? [node] : []));
}

/** The first and the last point of each unmarked line of a panel in `stroke`, where the figure has them. */
function linesOf({ x, y, nodes }: Group, stroke: string): [number, number, number, number][] {
  const paths = nodes.flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths : []));
  return paths.filter((path) => path.stroke === stroke).map(({ d }) => {
    const numbers = d.match(/-?[\d.]+/g)!.map(Number);
    return [numbers[0]! + x, numbers[1]! + y, numbers.at(-2)! + x, numbers.at(-1)! + y];
  });
}

const rounded = (value: number): number => Math.round(value * 100) / 100;

/**
 * Where each panel's plot starts and ends, read off its axes, and where its gridlines stand. The axis lines are the
 * first ink drawn: x, then its ticks, then y.
 */
export function plotsOf(layout: ChartLayout): { left: number; right: number; top: number; bottom: number; xs: number[]; ys: number[] }[] {
  return groupsOf(layout).map((group) => {
    const ink = linesOf(group, INK);
    const [x1, , x2] = ink[0]!;
    // The y axis starts at the top left corner of the plot, or bottom left: the one line there that is longer than a tick.
    const y = ink.find(([fromX, fromY, toX, toY]) => fromX === toX && fromX === x1 && Math.abs(fromY - toY) > 5.01)!;
    const grid = linesOf(group, GRID);
    return {
      left: rounded(x1), right: rounded(x2), top: rounded(Math.min(y[1], y[3])), bottom: rounded(Math.max(y[1], y[3])),
      xs: grid.filter(([fromX, , toX]) => fromX === toX).map(([fromX]) => rounded(fromX)),
      ys: grid.filter(([, fromY, , toY]) => fromY === toY).map(([, fromY]) => rounded(fromY)),
    };
  });
}

/** The texts written in each panel, its title aside, which the figure writes. */
export function textsOf(layout: ChartLayout): string[][] {
  return groupsOf(layout).map(({ nodes }) => nodes.flatMap((node) => (node.kind === 'text' ? [node.text.text] : [])));
}

/** The strokes of each panel's marks, each once. */
export function strokesOf(layout: ChartLayout): string[][] {
  return groupsOf(layout).map(({ nodes }) => [...new Set(nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes : []))
    .flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths.map(({ stroke }) => stroke) : [])).filter((stroke) => stroke !== 'none'))]);
}
