// The legend of a drawing: its items, each as wide as it is drawn, and where they go. It knows of no chart, so that
// whatever has items to show can place them.
import type { Shape, SketchStyle } from '@borrowdale/core';
import type { ColorScale } from './color-scale.js';
import { START, type Drawing } from './drawing.js';
import { GAP, type Rect } from './frame.js';
import { EMPTY_CELL, NO_VALUE, solid } from './marks.js';
import { hatched, LINE_WIDTH, type Paint } from './palette.js';
import { fail } from './read.js';
import { markerNode } from './symbols.js';
import type { ChartNode, LegendPosition, Marker } from './types.js';

/** How wide and how high a swatch is, and the room that the mark beside a name has. */
export const SWATCH = 10;
const SWATCH_GAP = 4;
const ENTRY_SPACING = 14;
const ROW_GAP = 4;
// The length of a colour axis' ramp in the legend.
const RAMP = 100;

/** A series, or a name in its data, as the legend shows it. */
export interface LegendEntry {
  name: string;
  /** Where the name is in the spec. */
  path: string;
  paint: Paint;
  /** A series drawn as a line is shown by a line, one drawn with a symbol by that symbol, anything else by a hatched box. */
  line: boolean;
  dash: number[] | undefined;
  style: SketchStyle;
  /** The symbol a series or a unit chart's category is drawn with, shown in place of the box. */
  symbol?: Marker | undefined;
}

/** One thing the legend shows, such as a series' entry or the colour axis. Making one draws nothing. */
export interface LegendItem {
  /** What it shows, as an error about its width names it. */
  what: string;
  /** How wide it is drawn. */
  width: number;
  /** How high it is drawn, its text aside: a row is at least a line of text high, and as high as its highest item. */
  height: number;
  /** Draws it from its left end, centred on the middle line of its row. It is called once at most, after the checks for room. */
  draw: (left: number, middle: number) => void;
}

/** A part of a legend item: text, a swatch or a ramp. */
interface Piece {
  width: number;
  draw: (left: number, middle: number) => void;
}

/** Pieces side by side, `SWATCH_GAP` apart: the item is as wide as they are drawn, and as high as a swatch. */
function pieces(what: string, parts: readonly Piece[]): LegendItem {
  const width = parts.reduce((sum, part) => sum + part.width, 0) + (parts.length - 1) * SWATCH_GAP;
  return {
    what,
    width,
    height: SWATCH,
    draw: (left, middle) => {
      parts.reduce((at, part) => {
        part.draw(at, middle);
        return at + part.width + SWATCH_GAP;
      }, left);
    },
  };
}

/** Text as a part of an item, on its middle line. */
function words(drawing: Drawing, text: string): Piece {
  return {
    width: drawing.width(text),
    draw: (x, y) => {
      if (text !== '') drawing.push(drawing.text(text, { ...START, x, y }));
    },
  };
}

/** The box of a swatch, centred on `middle`, or of a ramp as high as one. */
export function swatchBox(x: number, middle: number, width = SWATCH): Shape {
  return { kind: 'rectangle', x, y: middle - SWATCH / 2, width, height: SWATCH };
}

/** Hatched as `hatched` is, closely enough for a swatch to show it. */
export function swatchHatching(paint: Paint): SketchStyle {
  return { ...hatched(paint), hachureGap: 2.5 };
}

/** What a swatch is drawn as from its left end, on its middle line: in its `swatchBox`, or as high and wide as that. */
type Swatch = (left: number, middle: number) => readonly ChartNode[];

function swatchPiece(drawing: Drawing, swatch: Swatch): Piece {
  return { width: SWATCH, draw: (left, middle) => drawing.push(...swatch(left, middle)) };
}

/** A name, cut short to fit a row of `row` units, beside its swatch. */
export function namedItem(drawing: Drawing, { name, path }: Pick<LegendEntry, 'name' | 'path'>, row: number, swatch: Swatch): LegendItem {
  return pieces(path, [swatchPiece(drawing, swatch), words(drawing, drawing.fit(name, row - SWATCH - SWATCH_GAP, path))]);
}

/** An entry, its name cut short to fit a row of `row` units. */
export function entryItem(drawing: Drawing, entry: LegendEntry, row: number): LegendItem {
  return namedItem(drawing, entry, row, (left, middle) => [entrySwatch(drawing, entry, left, middle)]);
}

/**
 * The colour axis: its title, then a ramp between its end labels, or a swatch per class between boundaries. Without a title
 * it is called `otherwise`, where that fits whole.
 */
export function colorItem(drawing: Drawing, color: ColorScale, row: number, otherwise?: string): LegendItem {
  const { legend } = color;
  const parts: Piece[] = [];
  if (legend.kind === 'ramp') {
    const ramp: Piece = {
      width: RAMP,
      draw: (left, middle) => {
        const { sketch } = drawing.shape(swatchBox(left, middle, RAMP), solid('#000000'), ['legend', 'colorAxis']);
        drawing.push({ kind: 'gradient', sketch, from: [left, middle], to: [left + RAMP, middle], stops: legend.stops });
      },
    };
    parts.push(words(drawing, legend.labels[0]), ramp, words(drawing, legend.labels[1]));
  } else {
    legend.colors.forEach((fill, i) => {
      parts.push(words(drawing, legend.labels[i]!), swatchPiece(drawing, (left, middle) =>
        [drawing.shape(swatchBox(left, middle), solid(fill), ['legend', 'colorAxis', i])]));
    });
    parts.push(words(drawing, legend.labels.at(-1)!));
  }
  const scale = pieces('the colour axis', parts);
  // A scale wider than the row is the problem whatever its title: the legend's width check names it.
  if (scale.width > row) return scale;
  // The title takes what the scale leaves of the row, cut short as other titles are.
  const room = row - scale.width - SWATCH_GAP;
  const title = color.title === undefined
    ? otherwise !== undefined && drawing.width(otherwise) <= room ? otherwise : undefined
    : drawing.fit(color.title, room, 'colorAxis.title');
  return title === undefined ? scale : pieces('the colour axis', [words(drawing, title), ...parts]);
}

/** What is drawn with no value: a swatch as `swatch` draws it, or outlined and empty, as a cell with no value is. */
export function noValueItem(
  drawing: Drawing, swatch: Swatch = (left, middle) => [drawing.outline(swatchBox(left, middle), EMPTY_CELL, ['legend', NO_VALUE])],
): LegendItem {
  return pieces(`the "${NO_VALUE}" swatch`, [swatchPiece(drawing, swatch), words(drawing, NO_VALUE)]);
}

/** A legend with its place found: the room it leaves, and what draws it. */
export interface PlacedLegend {
  rest: Rect;
  draw: () => void;
}

/**
 * Places a legend inside `rect`, at the position the spec gives or else at `byDefault`, and draws nothing yet. A
 * legend above or below can leave no height, which the caller checks. At `byDefault`, an error for lack of room names
 * the whole drawing, not `legend`, as the place. `itemsIn` gives what the legend shows, for rows at most so many units
 * wide.
 */
export function placeLegend(
  drawing: Drawing, rect: Rect, given: LegendPosition | undefined, byDefault: LegendPosition, itemsIn: (row: number) => readonly LegendItem[],
): PlacedLegend {
  const position = given ?? byDefault;
  const nothing: PlacedLegend = { rest: rect, draw: () => {} };
  if (position === 'none') return nothing;
  const lacks = (needs: string, said = ''): never =>
    (given === undefined ? fail('', `the legend, at the ${position} by default, ${needs}`) : fail('legend', `${said}${needs}`));
  const across = rect.right - rect.left;
  // On the right it takes at most half the width.
  const room = position === 'right' ? across / 2 : across;
  const items = itemsIn(room);
  for (const { what, width } of items) {
    if (width > room) lacks(`needs ${Math.ceil(width)} units of width for ${what}, but ${Math.floor(room)} are left`);
  }
  // A legend with no entries, as where every word, or every node of a graph in a group, has its own colour,
  // draws nothing and takes no room.
  if (items.length === 0) return nothing;
  // One column on the right, which must fit: unlike the rows of a legend above or below, it cannot wrap.
  const rows = position === 'right' ? items.map((item) => [item]) : wrapped(items, room);
  // Each row is as high as a line of text, or as its highest item. The lowest sets the step from row to row, and what the
  // others have over it is added apart, so that rows of one height stand at whole steps.
  const heights = rows.map((row) => row.reduce((most, item) => Math.max(most, item.height), drawing.lineHeight()));
  const least = heights.reduce((low, high) => Math.min(low, high));
  // What the rows above each one have over the lowest, added up. The last entry is for all rows.
  const over = [0];
  for (const high of heights) over.push(over.at(-1)! + (high - least));
  const height = rows.length * least + (rows.length - 1) * ROW_GAP + over.at(-1)!;
  if (position === 'right' && height > rect.bottom - rect.top) {
    lacks(`needs ${Math.ceil(height)} units of height for ${items.length} entries, but ${Math.floor(rect.bottom - rect.top)} are left`, '"right" ');
  }
  const column = rect.right - items.reduce((most, { width }) => Math.max(most, width), 0);
  const top = position === 'bottom' ? rect.bottom - height : rect.top;
  const draw = (): void => rows.forEach((row, r) => {
    const rowWidth = row.reduce((sum, { width }) => sum + width, 0) + (row.length - 1) * ENTRY_SPACING;
    const middle = top + r * (least + ROW_GAP) + over[r]! + heights[r]! / 2;
    let left = position === 'right' ? column : (rect.left + rect.right) / 2 - rowWidth / 2;
    for (const item of row) {
      item.draw(left, middle);
      left += item.width + ENTRY_SPACING;
    }
  });
  if (position === 'right') return { rest: { ...rect, right: column - GAP }, draw };
  if (position === 'top') return { rest: { ...rect, top: rect.top + (height + GAP) }, draw };
  return { rest: { ...rect, bottom: rect.bottom - (height + GAP) }, draw };
}

/**
 * Places the legend of a chart or a figure: its entries, then each colour scale, then a "no value" swatch where some
 * cell has none. It stands at the top by default with two or more items, or a colour scale, and is left out otherwise.
 */
export function placeEntries(
  drawing: Drawing, rect: Rect, given: LegendPosition | undefined, entries: readonly LegendEntry[], scales: readonly ((row: number) => LegendItem)[], missing: boolean,
): PlacedLegend {
  const count = entries.length + scales.length + (missing ? 1 : 0);
  return placeLegend(drawing, rect, given, count >= 2 || scales.length > 0 ? 'top' : 'none', (row) => [
    ...entries.map((entry) => entryItem(drawing, entry, row)),
    ...scales.map((scale) => scale(row)),
    ...(missing ? [noValueItem(drawing)] : []),
  ]);
}

/** The items in rows from left to right, each as many as fit `room`. */
function wrapped(items: readonly LegendItem[], room: number): LegendItem[][] {
  const rows: LegendItem[][] = [];
  for (const item of items) {
    const row = rows.at(-1);
    const used = row ? row.reduce((sum, { width }) => sum + width + ENTRY_SPACING, 0) : 0;
    if (row && used + item.width <= room) row.push(item);
    else rows.push([item]);
  }
  return rows;
}

function entrySwatch(drawing: Drawing, entry: LegendEntry, left: number, middle: number): ChartNode {
  const key = ['legend', entry.name];
  if (entry.line) {
    const dash = entry.dash ? { strokeLineDash: entry.dash } : {};
    return drawing.outline(
      { kind: 'line', x1: left, y1: middle, x2: left + SWATCH, y2: middle }, { stroke: entry.paint.color, strokeWidth: LINE_WIDTH, ...dash }, key, entry.style,
    );
  }
  const filled = swatchHatching(entry.paint);
  return entry.symbol
    ? markerNode(drawing, entry.symbol, [left + SWATCH / 2, middle], SWATCH, filled, key, entry.style)
    : drawing.shape(swatchBox(left, middle), filled, key, entry.style);
}
