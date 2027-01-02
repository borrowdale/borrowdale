// Where labels already placed lie, so a new one can be kept from crossing them: a timeline's event
// labels, a tree's and a graph's names, contours' levels. And a name written where it fits, without
// crossing another.
import type { Point } from '@borrowdale/core';
import type { TextAnchor, TextBaseline } from '@borrowdale/text';
import type { Drawing, Extent } from './drawing.js';
import type { Rect } from './frame.js';
import type { ChartNode } from './types.js';

// The side of a cell of the grid that finds labels near a new one: at least 64 units, and 4 lines,
// so a label is in few cells whatever the font size.
const CELL = 64;
const CELL_LINES = 4;
// The work of finding a cell, in boxes looked at.
const CELL_WORK = 5;
// More rows than a drawing has. Two cells with one number would share their boxes, which are each held against the new one.
const ROWS = 2 ** 20;

/** A label's box on the chart, from its extent about the point it is placed at. */
export function boxAt({ left, right, up, down }: Extent, x: number, y: number): Rect {
  return { left: x - left, right: x + right, top: y - up, bottom: y + down };
}

/** The boxes of the labels placed so far, in a grid of cells, so a new one is checked only against those near it. */
export class LabelRoom {
  readonly #cells = new Map<number, Rect[]>();
  readonly #size: number;
  readonly #tried: ((work: number) => void) | undefined;

  /** `tried` is told of the work that finding room takes, in boxes looked at, for a caller that bounds it. */
  constructor(line: number, tried?: (work: number) => void) {
    this.#size = Math.max(CELL, CELL_LINES * line);
    this.#tried = tried;
  }

  /** Whether `box` overlaps no box placed so far. A box with no area, as an empty label has, takes no room. */
  clear(box: Rect): boolean {
    return !hasArea(box) || !this.#some(box, (key) => {
      const cell = this.#cells.get(key) ?? [];
      const crossed = cell.findIndex((other) => overlaps(box, other));
      this.#tried?.(CELL_WORK + (crossed < 0 ? cell.length : crossed + 1));
      return crossed >= 0;
    });
  }

  add(box: Rect): void {
    if (hasArea(box)) {
      this.#some(box, (key) => {
        const cell = this.#cells.get(key) ?? [];
        cell.push(box);
        this.#cells.set(key, cell);
        return false;
      });
    }
  }

  // Whether `found` is true of a cell `box` is in, asked of each in turn until it is.
  #some({ left, top, right, bottom }: Rect, found: (key: number) => boolean): boolean {
    const size = this.#size;
    for (let column = Math.floor(left / size); column <= Math.floor(right / size); column++) {
      for (let row = Math.floor(top / size); row <= Math.floor(bottom / size); row++) {
        if (found(column * ROWS + row)) return true;
      }
    }
    return false;
  }
}

/** Whether a box has any area. */
export function hasArea(box: Rect): boolean {
  return box.right > box.left && box.bottom > box.top;
}

/** Whether two boxes share some area. */
export function overlaps(a: Rect, b: Rect): boolean {
  return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

/** A box that is turned: its middle, the way it runs, and its sides along that way and across it. */
export interface TurnedBox {
  middle: Point;
  /** A unit vector. */
  way: Point;
  length: number;
  height: number;
}

/** Whether an upright box and a turned one share some area: they do not where a line along a side of either keeps them apart. */
export function overlapsTurned({ left, top, right, bottom }: Rect, { middle, way: [u, v], length, height }: TurnedBox): boolean {
  const [x, y] = [(left + right) / 2 - middle[0], (top + bottom) / 2 - middle[1]];
  const [halfWide, halfHigh, halfLong, halfDeep] = [(right - left) / 2, (bottom - top) / 2, length / 2, height / 2];
  const [across, down] = [Math.abs(u), Math.abs(v)];
  return Math.abs(x) < halfWide + halfLong * across + halfDeep * down
    && Math.abs(y) < halfHigh + halfLong * down + halfDeep * across
    && Math.abs(x * u + y * v) < halfLong + halfWide * across + halfHigh * down
    && Math.abs(y * u - x * v) < halfDeep + halfWide * down + halfHigh * across;
}

/** Whether two turned boxes share some area. */
export function turnedOverlap({ middle: [x, y], way: [u, v], length, height }: TurnedBox, other: TurnedBox): boolean {
  // Turned back by as much as the first is turned, that one is upright.
  const turnBack = ([dx, dy]: Point): Point => [dx * u + dy * v, dy * u - dx * v];
  const box = { left: -length / 2, top: -height / 2, right: length / 2, bottom: height / 2 };
  return overlapsTurned(box, { ...other, middle: turnBack([other.middle[0] - x, other.middle[1] - y]), way: turnBack(other.way) });
}

/** Keeps `box` in `room` where it is inside the plot and crosses nothing there yet, and says whether it did. */
export function takeRoom(box: Rect, plot: Rect, room: LabelRoom): boolean {
  const inPlot = box.left >= plot.left && box.right <= plot.right && box.top >= plot.top && box.bottom <= plot.bottom;
  if (!inPlot || !room.clear(box)) return false;
  room.add(box);
  return true;
}

/** Where a layout writes a node's name, and how it is anchored there. */
export interface Spot {
  x: number;
  y: number;
  anchor: TextAnchor;
  baseline: TextBaseline;
  /** How wide it may be: it is cut short to fit. */
  room: number;
  fontSize?: number | undefined;
  /** How tall it may be on the chart, turned as it is: it is left out where it is taller. */
  height?: number | undefined;
  /** Turns it about the spot, in degrees clockwise; `room` is then its length along the turned line. */
  rotate?: number | undefined;
}

/**
 * `text` written at `spot`, cut short to its room, and its box kept in `room`: nothing where no
 * character fits, where a line is taller than the spot allows, or where it would cross a name
 * written before it or leave the plot.
 */
export function writeName(drawing: Drawing, text: string, spot: Spot, plot: Rect, room: LabelRoom): ChartNode | undefined {
  const fitted = drawing.fittedName(text, spot.room, spot.fontSize);
  if (fitted === undefined) return undefined;
  const options = { anchor: spot.anchor, baseline: spot.baseline, fontSize: spot.fontSize, rotate: spot.rotate };
  const extent = drawing.extent(fitted, options);
  if (spot.height !== undefined && extent.up + extent.down > spot.height) return undefined;
  const box = boxAt(extent, spot.x, spot.y);
  if (!takeRoom(box, plot, room)) return undefined;
  return drawing.textMark(fitted, { ...options, x: spot.x, y: spot.y });
}

/** The most of a plot's depth a layout keeps for the names beside its nodes, beyond a tree's ends, around a ring or beside a line. */
export const MOST_NAME_ROOM = 1 / 4;

/** How wide the widest of `texts` is written, or 0 for none. */
export function widest(drawing: Drawing, texts: readonly string[]): number {
  return Math.max(0, ...texts.map((text) => drawing.width(text)));
}

/**
 * A node's mark, `title` its tooltip: its shape, where it has one, then its name, written at the first
 * of `spots` where it fits, as `writeName` writes it. The caller makes the shape before this writes
 * the name, so marks and names are made in drawing order.
 */
export function markNode(
  drawing: Drawing,
  title: string,
  shape: ChartNode | undefined,
  name: string,
  spots: Spot | readonly Spot[] | undefined,
  plot: Rect,
  room: LabelRoom,
): void {
  const marks = shape === undefined ? [] : [shape];
  const written = spots === undefined ? undefined : [spots].flat().reduce<ChartNode | undefined>((found, spot) => found ?? writeName(drawing, name, spot, plot, room), undefined);
  if (written !== undefined) marks.push(written);
  drawing.mark(title, marks);
}
