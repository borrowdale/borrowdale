// The small pies of a map: how each is divided, what its slices say, and how they are drawn.
import { formatValue, hatched, sliceShape, type Drawing, type Paint, type SeedKey, type SketchNode } from '@borrowdale/charts/internal';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import type { Place, PlaceRows } from './place-series.js';
import { groundOf, type PaintOf } from './region-paint.js';

/** A slice of a pie, between two angles in degrees from the top clockwise. */
export interface Slice {
  part: string;
  from: number;
  to: number;
  paint: Paint;
  tooltip: string;
}

// Closer than on larger shapes, for a narrow slice to show its hatching.
const HACHURE_GAP = 3;
const STROKE = 1.2;
const PAGE = '#ffffff';

/** A share in percent as a tooltip writes it: to a tenth, and one too close to nothing or to `all` for that as such. */
function written(share: number, all: boolean): string {
  const percent = Number((100 * share).toFixed(1));
  if (percent === 0) return 'less than 0.1%';
  return percent === 100 && !all ? 'more than 99.9%' : `${formatValue(percent)}%`;
}

/** The slices of the pie of a place, but for `parts` of 0. `total` is their sum as a tooltip writes it, where the pie shows it. */
export function slicesOf({ name, parts: values, size }: Place, parts: PlaceRows['pie']['parts'], paintOf: PaintOf, total: string | undefined): Slice[] {
  let to = 0;
  const alone = values.filter((value) => value > 0).length === 1;
  return parts.flatMap(({ name: part, path }, i): Slice[] => {
    const from = to;
    const share = values[i]! / size!;
    // The last one ends where the first begins, whatever rounding makes of the shares.
    to = i === parts.length - 1 ? 360 : from + 360 * share;
    if (share === 0) return [];
    return [{ part, from, to, paint: paintOf(path), tooltip: `${name}, ${part}: ${written(share, alone)}${total === undefined ? '' : ` of ${total}`}` }];
  });
}

/** Draws a pie on a place, each slice a mark of its own. `ground` is a shape under all of it, which hides what lies there. */
export function drawPie(drawing: Drawing, at: Point, diameter: number, slices: readonly Slice[], ground: Shape, key: SeedKey, style: SketchStyle): void {
  let under: SketchNode[] = [groundOf(drawing, ground, PAGE, key)];
  for (const { part, from, to, paint, tooltip } of slices) {
    drawing.mark(tooltip, [...under, drawing.shape(sliceShape(at, diameter / 2, 0, from, to), { ...hatched(paint), hachureGap: HACHURE_GAP, strokeWidth: STROKE }, [...key, part], style)]);
    under = [];
  }
}
