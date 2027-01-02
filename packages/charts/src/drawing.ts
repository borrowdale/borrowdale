import { Budget, sketch, type Shape, type SketchPath, type SketchStyle } from '@borrowdale/core';
import { fitPath, type FitBox } from '@borrowdale/core/internal';
import { fitText, layoutText, measureText, textBounds, type LayoutTextOptions } from '@borrowdale/text';
import type { CheckedChartBase } from './chart-base.js';
import { INK } from './palette.js';
import { fail } from './read.js';
import type { ChartLayout, ChartNode } from './types.js';
import { rectangle, type Rect } from './frame.js';

// Bounds the stroke engine's work for a whole chart or figure: twice what one `sketch` call may do. Measured,
// a work unit takes 0.4 to 2.3 µs depending on the fill, so this stays under about a second; 200
// hachure-filled bars use about 130,000 units and 1,000 scatter points about 76,000.
const MAX_OPERATIONS = 400_000;
// Data labels, statistical text marks and image markers draw no strokes, so the budget never sees
// them: this caps how many there are, and MAX_TEXT caps the text of every label and tooltip.
const MAX_PLACED = 10_000;
// The characters of every label and tooltip together, counted as written into SVG, where `"` becomes
// six. Neither budget above sees text, and a mark drawing nothing still carries a tooltip, so without
// this a spec of 1.4 MB, inside every other limit, made an SVG of over 200 MB.
const MAX_TEXT = 8_000_000;
// The colours and dashes every path repeats, counted as written. A series of many segments, each with
// a long colour and dash, would otherwise grow the output far past what its spec takes up. A gradient's
// url(#…) replaces a path's colour only when the chart is rendered, so it is not counted here.
const MAX_STYLE = 8_000_000;
/**
 * The most steps placing the words of word clouds may take, over every round of shrinking: each point of
 * the spiral a word tries, each cell and word a check looks at (every placed word, for a check that
 * falls back to testing them all), and each cell and point a placed word is filed in. Placing runs
 * before the drawing budget counts a stroke, so it has a budget of its own, past which the chart fails
 * as the drawing budget fails it. The slowest word clouds documented took 159 and 179 million steps, at
 * most 1.3 and 1.2 seconds in Node, Chromium and WebKit and 2.0 and 1.7 in Firefox, a step about 5 to
 * 13 ns. Other mixes of words, sizes and angles cost up to about twice that a step, though none of them
 * reached the budget; the slowest word cloud found that the budget stopped took about 1.5 times as long
 * as the first of those two, at most 3.2 seconds in Firefox. A much lower budget would stop the second
 * of them with its two angles the other way round, at 183 million steps.
 */
const MAX_PLACING_STEPS = 200_000_000;
/**
 * The most cells that contours look at while they are traced, each counted again for every level, and one
 * on the edge of the values as several. Tracing runs before the drawing budget counts a stroke, and a level
 * can cross few cells or none.
 */
const MAX_TRACED = 100_000_000;
/**
 * The most places that contours, rasters and the floors of surfaces fill in from samples: what the 100 series of
 * one chart take on 300 columns and as many rows each. Two samples fill in as many places as a thousand.
 */
const MAX_FILLED = 9_000_000;
/**
 * The most pairs of cells that Voronoi treemaps compare as they divide their room, before a stroke is counted:
 * what one chart can take, of 2,000 nodes with at most 100 to a parent, divided twice in each of 50 rounds.
 */
const MAX_COMPARED = 20_000_000;
/**
 * The most outlines and curves that insets try to find what they cover, each counted again for every inset, and a
 * curve that comes near one again for every part it is halved into. The drawing budget lets a figure have some 200,000
 * outlines, which 99 insets try 20 million times. Only lines that pass near many insets take much more.
 */
const MAX_TRIED = 30_000_000;

/** Distances from a point, in each direction. */
export interface Extent {
  left: number;
  right: number;
  up: number;
  down: number;
}

type TextOptions = Omit<LayoutTextOptions, 'font' | 'fontSize'> & { fontSize?: number | undefined };

// Text centred both ways on the point it is drawn at: data labels, value text and timeline labels.
export const CENTRED = { anchor: 'middle', baseline: 'middle' } as const;

// Text that starts at the point it is drawn at, centred on it vertically: stem-and-leaf rows and legends.
export const START = { anchor: 'start', baseline: 'middle' } as const;

/** A drawn shape: what `shape` and `outline` return. */
export type SketchNode = Extract<ChartNode, { kind: 'sketch' }>;
/** A written text: what `text`, `label`, `inside` and `textMark` return. */
export type TextNode = Extract<ChartNode, { kind: 'text' }>;

/** What tells one mark's strokes from another's: its series, category, part and the like. */
export type SeedKey = readonly (string | number)[];

/** What a drawing needs of the chart it is for. */
type Drawn = Pick<CheckedChartBase, 'seed' | 'font' | 'fontSize' | 'style'>;

/** The steps taken by work that the drawing budget does not see, and the most it may take. */
export class Steps {
  readonly #most: number;
  readonly #what: string;
  #taken = 0;

  constructor(most: number, what: string) {
    this.#most = most;
    this.#what = what;
  }

  /** Counts `steps` more, and fails the drawing past the most. */
  take(steps: number): void {
    this.#taken += steps;
    if (this.#taken > this.#most) throw new Error(`Drawing too complex (more than ${this.#most} ${this.#what})`);
  }
}

/** What a drawing has used of its limits, and the text it has laid out and measured. */
class Tally {
  readonly budget = new Budget(MAX_OPERATIONS);
  readonly placing = new Steps(MAX_PLACING_STEPS, 'steps placing words');
  readonly tracing = new Steps(MAX_TRACED, 'cells traced for contours');
  readonly filling = new Steps(MAX_FILLED, 'places filled in from samples');
  readonly dividing = new Steps(MAX_COMPARED, 'pairs of cells compared for Voronoi treemaps');
  readonly covering = new Steps(MAX_TRIED, 'outlines and curves tried to find what insets cover');
  placed = 0;
  written = 0;
  styled = 0;
  readonly labels = new Set<string>();
  readonly missing = new Set<string>();
  readonly noted = new Map<ChartNode, string>();
  // Measurements by their text and options: layout measures an axis' labels more than once as it
  // fits the plot.
  readonly widths = new Map<string, number>();
  readonly extents = new Map<string, Extent>();
}

/** Draws shapes and text for one chart or one figure, with one budget, and keeps every label it laid out. */
export class Drawing {
  readonly nodes: ChartNode[] = [];
  readonly #chart: Drawn;
  readonly #tally: Tally;

  constructor(chart: Drawn, tally = new Tally()) {
    this.#chart = chart;
    this.#tally = tally;
  }

  /** A drawing of its own for another chart of the same figure: the limits, labels and measured text are the figure's. */
  beside(chart: Drawn): Drawing {
    return new Drawing(chart, this.#tally);
  }

  /** Takes over the labels of a finished drawing: the fonts that a figure needs are found from the labels it has. */
  adopt({ labels, missing }: Pick<ChartLayout, 'labels' | 'missing'>): void {
    labels.forEach((label) => this.#tally.labels.add(label));
    missing.forEach((character) => this.#tally.missing.add(character));
  }

  /** The steps that placing words has taken. */
  get placing(): Steps {
    return this.#tally.placing;
  }

  /** The cells that tracing contours has looked at. */
  get tracing(): Steps {
    return this.#tally.tracing;
  }

  /** The places that contours, rasters and the floors of surfaces have filled in from samples. */
  get filling(): Steps {
    return this.#tally.filling;
  }

  /** The pairs of cells that Voronoi treemaps have compared. */
  get dividing(): Steps {
    return this.#tally.dividing;
  }

  /** The outlines and curves that insets have tried. */
  get covering(): Steps {
    return this.#tally.covering;
  }

  get labels(): string[] {
    return [...this.#tally.labels];
  }

  get missing(): string[] {
    return [...this.#tally.missing];
  }

  /** What each node that `note` pushed is called, for every chart of the figure. */
  get noted(): ReadonlyMap<ChartNode, string> {
    return this.#tally.noted;
  }

  /** The chart's font size: text is written at it unless given another. */
  get fontSize(): number {
    return this.#chart.fontSize;
  }

  /** The height of one line of text, ascent plus descent. */
  lineHeight(fontSize = this.#chart.fontSize): number {
    const { ascent, descent } = measureText('', { font: this.#chart.font, fontSize });
    return ascent + descent;
  }

  /** How wide `text` is drawn. */
  width(text: string, fontSize = this.#chart.fontSize): number {
    return remembered(
      this.#tally.widths,
      `${fontSize}|${text}`,
      () => measureText(text, { font: this.#chart.font, fontSize }).width,
    );
  }

  /**
   * `text` whole if it is at most `room` wide, else cut short with an ellipsis to fit. Throws for the
   * spec at `path` when not even the ellipsis fits.
   */
  fit(text: string, room: number, path: string, fontSize = this.#chart.fontSize): string {
    const fitted = fitText(text, Math.max(0, room), { font: this.#chart.font, fontSize });
    return fitted ?? fail(path, `does not fit even cut short: there are ${Math.max(0, Math.floor(room))} units for it`);
  }

  /**
   * A shape in its `defaults` style, then the chart's style, then its series' `own` style, seeded
   * from the chart seed and `key`, so a mark keeps its strokes when other marks change. Each part is
   * written with its length, so a separator inside a name never makes two keys alike.
   */
  shape(shape: Shape, defaults: SketchStyle, key: SeedKey, own: SketchStyle = {}): SketchNode {
    return this.#sketch(shape, { ...defaults, ...this.#chart.style, ...own }, key);
  }

  #sketch(shape: Shape, style: SketchStyle, key: SeedKey): SketchNode {
    const seed = [this.#chart.seed, ...key].map((part) => `${String(part).length}:${part}`).join('');
    const drawn = sketch(shape, { ...style, seed }, this.#tally.budget);
    for (const path of drawn.paths) {
      this.#style(path);
    }
    return { kind: 'sketch', sketch: drawn };
  }

  #style(path: SketchPath): void {
    this.#tally.styled += escapedLength(path.stroke) + escapedLength(path.fill) + (path.strokeLineDash?.join(' ').length ?? 0);
    if (this.#tally.styled > MAX_STYLE) {
      throw new Error(`Drawing too complex (more than ${MAX_STYLE} characters of colours and dashes)`);
    }
  }

  /**
   * A shape drawn as an outline only, as `shape` draws it but never filled, whatever fill the chart's
   * or the series' style gives: lines, the edges of areas, gridlines, axes, ticks and tracks.
   */
  outline(shape: Shape, defaults: SketchStyle, key: SeedKey, own: SketchStyle = {}): SketchNode {
    return this.#sketch(shape, { ...defaults, ...this.#chart.style, ...own, fill: 'none' }, key);
  }

  /**
   * A white box behind a label, over the marks and under its text, so the label stays legible where
   * lines or ribbons run beneath it. It is the page behind the text, so, as text, it takes neither the
   * chart's style nor a series' own.
   */
  plate(box: Rect, key: SeedKey): SketchNode {
    return this.#sketch(rectangle(box), { stroke: 'none', fill: '#ffffff', fillStyle: 'solid', roughness: 0 }, key);
  }

  /**
   * How far `text` reaches from the point it is placed at, laid out with `options` and rotated: to
   * the left and right, and up and down. Measures without keeping the label.
   */
  extent(text: string, options: Omit<TextOptions, 'x' | 'y'>): Extent {
    const fontSize = options.fontSize ?? this.#chart.fontSize;
    return remembered(this.#tally.extents, JSON.stringify([{ ...options, fontSize }, text]), () => {
      const { x, y, width, height } = textBounds(
        layoutText(text, { ...options, x: 0, y: 0, font: this.#chart.font, fontSize }),
      );
      return { left: -x, right: x + width, up: -y, down: y + height };
    });
  }

  text(text: string, options: TextOptions): TextNode {
    const fontSize = options.fontSize ?? this.#chart.fontSize;
    const layout = layoutText(text, { ...options, font: this.#chart.font, fontSize });
    this.#write(layout.text);
    this.#tally.labels.add(layout.text);
    for (const missing of layout.missing) {
      this.#tally.missing.add(missing);
    }
    return { kind: 'text', text: layout, fill: INK };
  }

  /** A centred data label, fitted and kept inside the supplied plotting rectangle. */
  label(text: string, x: number, y: number, rect: Rect, path: string): TextNode {
    this.#place();
    const spot = this.labelSpot(text, x, y, rect, path);
    return this.text(spot.text, { ...CENTRED, x: spot.x, y: spot.y });
  }

  /**
   * Where `label` draws a label asked for at (x, y): cut to fit across `rect` and moved inside it,
   * with the extent it has there, so a caller can check the room it takes before drawing it.
   */
  labelSpot(text: string, x: number, y: number, rect: Rect, path: string): { text: string; x: number; y: number; extent: Extent } {
    const fitted = this.fit(text, rect.right - rect.left, path);
    const extent = this.extent(fitted, CENTRED);
    if (extent.up + extent.down > rect.bottom - rect.top) fail(path, 'has no vertical room for its label');
    return {
      text: fitted,
      x: Math.max(rect.left + extent.left, Math.min(rect.right - extent.right, x)),
      y: Math.max(rect.top + extent.up, Math.min(rect.bottom - extent.down, y)),
      extent,
    };
  }

  /**
   * A label in the middle of `box`, or from the middle of its left edge with `start`, cut short to fit
   * across it: nothing for empty text, when no character of it fits beside the ellipsis (the text package's `…`, or
   * `...` for a font without it), or a line of it does not fit the box's height. For marks too small
   * to name, which keep their tooltips.
   */
  inside(text: string, box: Rect, start = false): TextNode | undefined {
    const fitted = this.fittedName(text, box.right - box.left);
    if (fitted === undefined) return undefined;
    const extent = this.extent(fitted, start ? START : CENTRED);
    if (extent.up + extent.down > box.bottom - box.top) return undefined;
    this.#place();
    const y = (box.top + box.bottom) / 2;
    return this.text(fitted, { ...(start ? START : CENTRED), x: start ? box.left : (box.left + box.right) / 2, y });
  }

  /**
   * A mark's name cut short with an ellipsis to fit `room`, as `inside` cuts it: nothing for empty
   * text, or when no character of it fits beside the ellipsis, so the mark goes unnamed. Unlike `fit`,
   * it never throws.
   */
  fittedName(text: string, room: number, fontSize = this.#chart.fontSize): string | undefined {
    const fitted = fitText(text, Math.max(0, room), { font: this.#chart.font, fontSize });
    if (fitted === undefined || fitted === '' || (fitted !== text && /^(?:…|\.\.\.)$/.test(fitted))) return undefined;
    return fitted;
  }

  /**
   * Text drawn as `text` draws it, never moved or cut, and counted toward the cap on placed text as a
   * data label is. Its caller keeps the room for it.
   */
  textMark(text: string, options: TextOptions): TextNode {
    this.#place();
    return this.text(text, options);
  }

  /** A trusted image, named by `asset`, fitted inside the box. */
  image(asset: string, x: number, y: number, width: number, height: number): ChartNode {
    this.#place();
    return { kind: 'image', asset, x, y, width, height };
  }

  #place(): void {
    if (++this.#tally.placed > MAX_PLACED) {
      throw new Error(`Drawing too complex (more than ${MAX_PLACED} data labels, text marks and images)`);
    }
  }

  #write(text: string): void {
    this.#tally.written += escapedLength(text);
    if (this.#tally.written > MAX_TEXT) {
      throw new Error(`Drawing too complex (more than ${MAX_TEXT} characters of labels and tooltips)`);
    }
  }

  push(...nodes: ChartNode[]): void {
    this.nodes.push(...nodes);
  }

  /** Pushes nodes that say something of a place on their own, without being a mark or a label: an inset may not cover them unasked. */
  note(name: string, ...nodes: ChartNode[]): void {
    this.push(...nodes);
    nodes.forEach((node) => this.#tally.noted.set(node, name));
  }

  /** Path data `d` scaled to fit, keeping its proportions, centred in the box; the work counts against this drawing. */
  fitPath(d: string, x: number, y: number, width: number, height: number): { d: string; box: FitBox } {
    return fitPath(d, { x, y, width, height }, this.#tally.budget);
  }

  /** `nodes`, cut to the box: the part of them outside it is not drawn. */
  clip(x: number, y: number, width: number, height: number, nodes: ChartNode[]): ChartNode {
    return { kind: 'clip', box: { x, y, width, height }, nodes };
  }

  /** A mark: its nodes, with `title` as its tooltip. */
  mark(title: string, nodes: ChartNode[]): void {
    this.#write(title);
    this.nodes.push({ kind: 'mark', title, nodes });
  }
}

/** The length of `text` once escaped for SVG, as core's `escapeAttribute` writes it. */
function escapedLength(text: string): number {
  let length = text.length;
  for (let at = 0; at < text.length; at += 1) {
    switch (text.charCodeAt(at)) {
      case 0x22: // " → &quot;
        length += 5;
        break;
      case 0x26: // & → &amp;
      case 0x27: // ' → &#39;
        length += 4;
        break;
      case 0x3c: // < → &lt;
      case 0x3e: // > → &gt;
        length += 3;
        break;
    }
  }
  return length;
}

/** The value `known` holds for `key`, measured and kept the first time it is asked for. */
function remembered<T>(known: Map<string, T>, key: string, measure: () => T): T {
  const kept = known.get(key);
  if (kept !== undefined) {
    return kept;
  }
  const value = measure();
  known.set(key, value);
  return value;
}
