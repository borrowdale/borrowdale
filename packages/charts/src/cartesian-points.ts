// The points of a cartesian chart: of scatter series, and bubbles sized by their values.
import type { SketchStyle } from '@borrowdale/core';
import type { PlacedOnXY, XYContext } from './cartesian.js';
import { POINT_SIZE, solid } from './marks.js';
import { hatched, type Paint } from './palette.js';
import { formatAxisValue, formatValue, pointTitle } from './scale.js';
import { markerNode } from './symbols.js';
import type { SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;

const MAX_BUBBLE = 60;

/** The diameter of the largest bubble on a plot whose shorter side is `plotSize`. */
export function bubbleDiameter(plotSize: number): number {
  return Math.min(MAX_BUBBLE, plotSize / 5);
}

/** The largest bubble size of the whole chart. */
export function largestBubble(series: readonly CartesianSeries[]): number {
  let largest = 0;
  for (const entry of series) {
    for (const point of entry.type === 'bubble' ? entry.data : []) {
      largest = Math.max(largest, point[2]);
    }
  }
  return largest;
}

export function drawPoints(
  { drawing, plot, x, y, largestBubble: largest }: XYContext,
  { entry }: PlacedOnXY<Extract<CartesianSeries, { type: 'scatter' | 'bubble' }>>,
  paint: Paint,
): void {
  const plotSize = Math.min(plot.right - plot.left, plot.bottom - plot.top);
  const maxDiameter = bubbleDiameter(plotSize);
  entry.data.forEach((point, i) => {
    const [px, py] = point;
    const size = point[2];
    // A bubble's area, not its diameter, is proportional to its size.
    const diameter =
      size === undefined ? POINT_SIZE : largest === 0 ? 0 : maxDiameter * Math.sqrt(size / largest);
    if (diameter === 0) {
      return;
    }
    const style: SketchStyle = size === undefined ? solid(paint.color) : hatched(paint);
    const sizeText = size === undefined ? '' : `, size ${formatValue(size)}`;
    drawing.mark(`${pointTitle(entry.name, px, py, x.axis, y.axis)}${sizeText}`, [
      markerNode(drawing, entry.symbol, [x.scale.at(px), y.scale.at(py)], diameter, style, [entry.name, i], entry.style),
      ...(entry.dataLabels ? [drawing.label(formatAxisValue(py, y.axis), x.scale.at(px), y.scale.at(py), plot,
        `${entry.path}.dataLabels`)] : []),
    ]);
  });
}
