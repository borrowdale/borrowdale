// The four ways a layout's levels or flows can run across a chart, as a tree, an icicle, a sankey and a
// tangled tree take them, and where a point of such a layout, along its levels from the start and
// across them, falls in the plot.
import type { Point } from '@borrowdale/core';
import type { Rect } from './frame.js';
import { unhandled } from './statistics/types.js';

export const DIRECTIONS = ['down', 'up', 'right', 'left'] as const;
export type Direction = (typeof DIRECTIONS)[number];

/** How far a layout running `direction` reaches across its levels and along them; `horizontal` when the levels run across the chart. */
export function axesOf(direction: Direction, rect: Rect): { horizontal: boolean; across: number; along: number } {
  const horizontal = direction === 'right' || direction === 'left';
  const [width, height] = [rect.right - rect.left, rect.bottom - rect.top];
  return { horizontal, across: horizontal ? height : width, along: horizontal ? width : height };
}

/** The point `along` the levels from the start and `across` them, for a layout running `direction`. */
export function toward(direction: Direction, rect: Rect, across: number, along: number): Point {
  switch (direction) {
    case 'right':
      return [rect.left + along, rect.top + across];
    case 'left':
      return [rect.right - along, rect.top + across];
    case 'down':
      return [rect.left + across, rect.top + along];
    case 'up':
      return [rect.left + across, rect.bottom - along];
    default:
      return unhandled(direction);
  }
}

/** Whether further along runs right or down the plot, the way text and lines are read. */
export function runsForward(direction: Direction): boolean {
  return direction === 'right' || direction === 'down';
}
