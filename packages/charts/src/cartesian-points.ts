// The points of a cartesian chart: of scatter series, and bubbles sized by their values.
import type { PlacedOnXY, XYContext } from './cartesian.js';
import { pointLook, type PointLook } from './marks.js';
import { hatched, type Paint } from './palette.js';
import { formatAxisValue, formatValue, pointTitle } from './scale.js';
import { markerNode } from './symbols.js';
import type { SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;
type Scatter = Extract<CartesianSeries, { type: 'scatter' }>;
type Bubble = Extract<CartesianSeries, { type: 'bubble' }>;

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

export function drawScatter(context: XYContext, { entry }: PlacedOnXY<Scatter>, paint: Paint): void {
  const look = pointLook(entry, paint);
  entry.data.forEach((point, i) => drawPoint(context, entry, point, i, look));
}

/** A bubble's area, not its diameter, is proportional to its size. One of size 0 is not drawn. */
export function drawBubbles(context: XYContext, { entry }: PlacedOnXY<Bubble>, paint: Paint): void {
  const { plot, largestBubble: largest } = context;
  const most = bubbleDiameter(Math.min(plot.right - plot.left, plot.bottom - plot.top));
  const style = hatched(paint);
  entry.data.forEach((point, i) => {
    const size = point[2];
    const diameter = largest === 0 ? 0 : most * Math.sqrt(size / largest);
    if (diameter > 0) drawPoint(context, entry, point, i, { diameter, style }, `, size ${formatValue(size)}`);
  });
}

function drawPoint(
  { drawing, plot, x, y }: XYContext, entry: Scatter | Bubble, [px, py]: readonly [number, number, ...number[]], i: number,
  { diameter, style }: PointLook, sizeText = '',
): void {
  const [cx, cy] = [x.scale.at(px), y.scale.at(py)];
  drawing.mark(`${pointTitle(entry.name, px, py, x.axis, y.axis)}${sizeText}`, [
    markerNode(drawing, entry.symbol, [cx, cy], diameter, style, [entry.name, i], entry.style),
    ...(entry.dataLabels ? [drawing.label(formatAxisValue(py, y.axis), cx, cy, plot, `${entry.path}.dataLabels`)] : []),
  ]);
}
