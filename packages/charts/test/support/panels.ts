// Reading a figure of several charts back in tests: where each panel's plot stands, and what is written beside it.
import type { ChartLayout, ChartSpec, DrawingBox, LinearAxis, PanelDrawing, PanelSpec, PanelsSpec } from '@borrowdale/charts';
import { layoutChart } from '@borrowdale/charts';
import type { ChartNode } from '../../src/types.js';
import { GRID, INK } from '../../src/palette.js';
import { layoutPanels } from '../../src/panels.js';
import { markPaths, texts } from './layout.js';

type Group = Extract<ChartNode, { kind: 'group' }>;

/** Without roughness a line runs exactly where it is laid out, so a plot can be read off its axes. */
export const EXACT = { roughness: 0 };

export const linear = (options: Omit<LinearAxis, 'type'> = {}): LinearAxis => ({ type: 'linear', ...options });

/** A line from (0, 1) to (5, 3) in a panel. */
export function linePanel(name: string, x: Omit<LinearAxis, 'type'> = {}, y: Omit<LinearAxis, 'type'> = {}): PanelSpec {
  return { axes: { x: linear(x), y: linear(y) }, series: [{ type: 'xyLine', name, data: [[0, 1], [5, 3]] }] };
}

/** One bar for each of the categories, in a panel. */
export function barPanel(name: string, categories: string[], data: number[], y: Omit<LinearAxis, 'type'> = {}): PanelSpec {
  return { axes: { x: { type: 'band', categories }, y: linear(y) }, series: [{ type: 'bar', name, data }] };
}

/** A pie of two slices, which fits anywhere. */
export const pie: Pick<PanelSpec, 'series'> = { series: [{ type: 'pie', name: 'Share', data: [{ name: 'Tea', value: 3 }, { name: 'Milk', value: 1 }] }] };

/** The finished drawings of a figure, by the names its spec has for them. */
export type Drawings = Record<string, PanelDrawing>;

/** A finished drawing of this chart in the box it is asked for. */
export const drawnAs = (spec: Omit<ChartSpec, keyof DrawingBox>): PanelDrawing => (box) => layoutChart({ legend: 'none', ...spec, ...box });

/** A finished drawing that shows nothing. */
export const nothing: PanelDrawing = ({ width, height }) => ({ width, height, family: 'Excalifont', nodes: [], labels: [], missing: [] });

/** A figure of these panels, 600 by 400, drawn without roughness. */
export function figure(panels: PanelsSpec['panels'], options: Partial<PanelsSpec> = {}, drawings: Drawings = {}): ChartLayout {
  return layoutPanels({ width: 600, height: 400, style: EXACT, ...options, panels }, { drawings: new Map(Object.entries(drawings)) });
}

/** Laying a figure out, to be called by `toThrow`. */
export function layingPanels(panels: unknown[], options: object = {}, drawings: Drawings = {}): () => ChartLayout {
  return () => figure(panels as PanelsSpec['panels'], options as Partial<PanelsSpec>, drawings);
}

/** What a figure asks of each of these drawings, in the order it does. */
export function askedOf(panels: PanelsSpec['panels'], names: string[], options: Partial<PanelsSpec> = {}): DrawingBox[] {
  const asked: DrawingBox[] = [];
  const recording: PanelDrawing = (box) => {
    asked.push(box);
    return nothing(box);
  };
  figure(panels, options, Object.fromEntries(names.map((name) => [name, recording])));
  return asked;
}

/** A chart of its own as part of a figure: what the figure has of it, and what the panel or the inset has. */
export function asPart({ width, height, seed, fontSize, legend, title, ...part }: ChartSpec) {
  return { size: { width, height, seed, fontSize }, head: { legend, title }, part };
}

/** The panels and the insets of a figure, in the order drawn. An inset is cut off at the edge of its plate. */
export function groupsOf(layout: ChartLayout): Group[] {
  return layout.nodes.flatMap((node) => (node.kind === 'clip' ? node.nodes : [node])).flatMap((node) => (node.kind === 'group' ? [node] : []));
}

/**
 * Each panel as a layout of its own, for the helpers that read one chart: its points are counted from the corner of the
 * panel, not of the figure. What the figure itself writes, its legend and the titles of its panels, is in none of them.
 */
export function panelsOf(layout: ChartLayout): ChartLayout[] {
  return groupsOf(layout).map(({ nodes }) => ({ ...layout, nodes }));
}

/** From where to where a line runs in x and in y, the smaller end first. */
interface Line {
  x: [number, number];
  y: [number, number];
}

const rounded = (value: number): number => Math.round(value * 100) / 100;
const between = (a: number, b: number): [number, number] => [rounded(Math.min(a, b)), rounded(Math.max(a, b))];

/** The unmarked lines of a panel in `stroke`, where the figure has them. */
function linesOf({ x, y, nodes }: Group, stroke: string): Line[] {
  const paths = nodes.flatMap((node) => (node.kind === 'sketch' ? node.sketch.paths : []));
  return paths.filter((path) => path.stroke === stroke).map(({ d }) => {
    const numbers = d.match(/-?[\d.]+/g)!.map(Number);
    return { x: between(numbers[0]! + x, numbers.at(-2)! + x), y: between(numbers[1]! + y, numbers.at(-1)! + y) };
  });
}

const longest = (spans: [number, number][]): [number, number] =>
  spans.reduce((most, span) => (span[1] - span[0] > most[1] - most[0] ? span : most));

/**
 * Where each panel's plot starts and ends, and where its gridlines stand. The plot is read off its axes: they are as long
 * as it is, so of the lines in ink they reach the furthest across and the furthest up.
 */
export function plotsOf(layout: ChartLayout): { left: number; right: number; top: number; bottom: number; xs: number[]; ys: number[] }[] {
  return groupsOf(layout).map((group) => {
    const [ink, grid] = [linesOf(group, INK), linesOf(group, GRID)];
    const [left, right] = longest(ink.map(({ x }) => x));
    const [top, bottom] = longest(ink.map(({ y }) => y));
    return {
      left, right, top, bottom,
      xs: grid.filter(({ x }) => x[0] === x[1]).map(({ x }) => x[0]),
      ys: grid.filter(({ y }) => y[0] === y[1]).map(({ y }) => y[0]),
    };
  });
}

/** The plot of one chart on axes, by its place among the panels and insets drawn. */
export const plotAt = (layout: ChartLayout, index: number) => plotsOf({ ...layout, nodes: [groupsOf(layout)[index]!] })[0]!;

/** What a figure writes outside its panels and insets. */
export const headTexts = (layout: ChartLayout) => texts({ ...layout, nodes: layout.nodes.filter(({ kind }) => kind !== 'group' && kind !== 'clip') });

/** Whether each panel writes `text`. */
export function labelled(layout: ChartLayout, text: string): boolean[] {
  return panelsOf(layout).map((panel) => texts(panel).includes(text));
}

/** The strokes of each panel's marks, each once. */
export function strokesOf(layout: ChartLayout): string[][] {
  return panelsOf(layout).map((panel) => [...new Set(markPaths(panel).map(({ stroke }) => stroke).filter((stroke) => stroke !== 'none'))]);
}
