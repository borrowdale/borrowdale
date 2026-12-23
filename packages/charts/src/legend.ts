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
import type { LegendPosition, Marker } from './types.js';

const SWATCH = 10;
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
  /** How high it is drawn, its text aside: every row is at least a line of text high, and as high as the highest item. */
  height: number;
  /** Draws it from its left end, centred on the middle line of its row. It is called once, after the checks for room. */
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

/** A box as high as a swatch, centred on `middle`. */
function box(x: number, middle: number, width = SWATCH): Shape {
  return { kind: 'rectangle', x, y: middle - SWATCH / 2, width, height: SWATCH };
}

/** An entry, its name cut short to fit a row of `row` units. */
export function entryItem(drawing: Drawing, entry: LegendEntry, row: number): LegendItem {
  const name = drawing.fit(entry.name, row - SWATCH - SWATCH_GAP, entry.path);
  return {
    what: entry.path,
    width: SWATCH + SWATCH_GAP + drawing.width(name),
    height: SWATCH,
    draw: (left, middle) => drawEntry(drawing, entry, name, left, middle),
  };
}

/** The colour axis: its title, then a ramp between its end labels, or a swatch per class between boundaries. */
export function colorItem(drawing: Drawing, color: ColorScale, row: number): LegendItem {
  const { legend } = color;
  const parts: Piece[] = [];
  if (legend.kind === 'ramp') {
    const ramp: Piece = {
      width: RAMP,
      draw: (left, middle) => {
        const { sketch } = drawing.shape(box(left, middle, RAMP), solid('#000000'), ['legend', 'colorAxis']);
        drawing.push({ kind: 'gradient', sketch, from: [left, middle], to: [left + RAMP, middle], stops: legend.stops });
      },
    };
    parts.push(words(drawing, legend.labels[0]), ramp, words(drawing, legend.labels[1]));
  } else {
    legend.colors.forEach((fill, i) => {
      parts.push(words(drawing, legend.labels[i]!), {
        width: SWATCH,
        draw: (left, middle) => drawing.push(drawing.shape(box(left, middle), solid(fill), ['legend', 'colorAxis', i])),
      });
    });
    parts.push(words(drawing, legend.labels.at(-1)!));
  }
  const scale = pieces('the colour axis', parts);
  // A scale wider than the row is the problem whatever its title: the legend's width check names it.
  if (color.title === undefined || scale.width > row) return scale;
  // The title takes what the scale leaves of the row, cut short as other titles are.
  return pieces('the colour axis', [words(drawing, drawing.fit(color.title, row - scale.width - SWATCH_GAP, 'colorAxis.title')), ...parts]);
}

/** An outlined, empty swatch: what a cell with no value is drawn as. */
export function noValueItem(drawing: Drawing): LegendItem {
  return pieces(`the "${NO_VALUE}" swatch`, [
    { width: SWATCH, draw: (left, middle) => drawing.push(drawing.outline(box(left, middle), EMPTY_CELL, ['legend', NO_VALUE])) },
    words(drawing, NO_VALUE),
  ]);
}

/**
 * Draws a legend inside `rect`, at the position the spec gives or else at `byDefault`, and shrinks `rect` to what
 * is left. A legend above or below can leave no height, which the caller checks. At `byDefault`, an error for lack
 * of room names the whole drawing, not `legend`, as the place. `itemsIn` gives what the legend shows, for rows at
 * most so many units wide.
 */
export function placeLegend(
  drawing: Drawing, rect: Rect, given: LegendPosition | undefined, byDefault: LegendPosition, itemsIn: (row: number) => readonly LegendItem[],
): void {
  const position = given ?? byDefault;
  if (position === 'none') return;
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
  if (items.length === 0) return;
  // One height for every row, that of a line of text or of the highest item.
  const rowHeight = items.reduce((most, { height }) => Math.max(most, height), drawing.lineHeight());
  // One column on the right, which must fit: unlike the rows of a legend above or below, it cannot wrap.
  const rows = position === 'right' ? items.map((item) => [item]) : wrapped(items, room);
  const height = rows.length * rowHeight + (rows.length - 1) * ROW_GAP;
  if (position === 'right' && height > rect.bottom - rect.top) {
    lacks(`needs ${Math.ceil(height)} units of height for ${items.length} entries, but ${Math.floor(rect.bottom - rect.top)} are left`, '"right" ');
  }
  const column = rect.right - items.reduce((most, { width }) => Math.max(most, width), 0);
  const top = position === 'bottom' ? rect.bottom - height : rect.top;
  rows.forEach((row, r) => {
    const rowWidth = row.reduce((sum, { width }) => sum + width, 0) + (row.length - 1) * ENTRY_SPACING;
    let left = position === 'right' ? column : (rect.left + rect.right) / 2 - rowWidth / 2;
    for (const item of row) {
      item.draw(left, top + r * (rowHeight + ROW_GAP) + rowHeight / 2);
      left += item.width + ENTRY_SPACING;
    }
  });
  if (position === 'right') rect.right = column - GAP;
  else if (position === 'top') rect.top += height + GAP;
  else rect.bottom -= height + GAP;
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

function drawEntry(drawing: Drawing, entry: LegendEntry, name: string, left: number, middle: number): void {
  const key = ['legend', entry.name];
  const swatch = entry.line
    ? drawing.outline(
        { kind: 'line', x1: left, y1: middle, x2: left + SWATCH, y2: middle },
        { stroke: entry.paint.color, strokeWidth: LINE_WIDTH, ...(entry.dash ? { strokeLineDash: entry.dash } : {}) },
        key,
        entry.style,
      )
    : entry.symbol
      ? markerNode(drawing, entry.symbol, [left + SWATCH / 2, middle], SWATCH,
          { ...hatched(entry.paint), hachureGap: 2.5 }, key, entry.style)
      : drawing.shape(
        box(left, middle),
        { ...hatched(entry.paint), hachureGap: 2.5 },
        key,
        entry.style,
      );
  drawing.push(swatch, drawing.text(name, { ...START, x: left + SWATCH + SWATCH_GAP, y: middle }));
}
