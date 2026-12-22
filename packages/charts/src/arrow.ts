// The open arrowhead of arrow annotations and vectors: two strokes that meet at the tip.
import type { Point } from '@borrowdale/core';

/** The longest a head is, along its shaft, in units. */
const HEAD_LENGTH = 8;

/**
 * The head of an arrow from `from` to `to`, as a line from the end of one stroke through the tip to the end of
 * the other. It is as wide as it is long, and at most half as long as the arrow.
 */
export function openHead(from: Point, to: Point): Point[] {
  const dx = to[0] - from[0], dy = to[1] - from[1];
  const length = Math.sqrt(dx * dx + dy * dy);
  const head = Math.min(HEAD_LENGTH, length / 2);
  const ux = length ? dx / length : 0, uy = length ? dy / length : 0;
  return [
    [to[0] - head * ux - head * uy / 2, to[1] - head * uy + head * ux / 2],
    to,
    [to[0] - head * ux + head * uy / 2, to[1] - head * uy - head * ux / 2],
  ];
}
