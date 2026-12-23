// The bars of a cartesian chart: of categories, intervals and ranges, side by side in the slots of a
// band, and of histograms.
import type { SketchStyle } from '@borrowdale/core';
import { barShape } from './bar-shape.js';
import type { BandContext, Frame, PlacedOnBands, PlacedOnXY, XYContext } from './cartesian.js';
import type { Drawing, SeedKey } from './drawing.js';
import { rectangle } from './frame.js';
import { POINT_SIZE, solid } from './marks.js';
import { hatched, LINE_WIDTH, type Paint } from './palette.js';
import { formatAxisValue, formatShare } from './scale.js';
import { histogramAxes } from './statistics/histogram.js';
import { markerNode } from './symbols.js';
import type { ChartNode, Marker } from './types.js';
import type { SeriesOf } from './validate.js';

type CartesianSeries = SeriesOf<'cartesian'>;

// The share of a bar's slot left as a gap between bars side by side.
const BAR_GAP = 0.1;
/** A milestone's diamond is this many units across, or the width of its slot if that is less. */
export const MILESTONE = 12;
// Between an xRange item's label and the end of its bar or milestone.
const LABEL_GAP = 4;

export function drawBars(
  context: BandContext,
  placed: PlacedOnBands<Extract<CartesianSeries, { type: 'bar' }>>,
  paint: Paint,
): void {
  const { drawing, plot, frame, slotCount } = context;
  const { entry, scale, slot } = placed;
  placed.spans.forEach((span, i) => {
    const value = entry.data[i];
    if (!span || value === null || value === undefined || (span[0] === span[1] && !entry.dataLabels)) {
      return;
    }
    const band = frame.band(i);
    const width = band.width / slotCount;
    const along = band.start + slot * width + (width * BAR_GAP) / 2;
    const category = context.categories[i]!;
    const [from, to] = [scale.at(span[0]), scale.at(span[1])];
    const thickness = width * (1 - BAR_GAP);
    const key = [entry.name, category, 'bar'];
    const nodes: ChartNode[] = span[0] === span[1] ? [] : entry.shape === 'pictorial'
      ? pictorialBar(drawing, frame, entry.symbol, along, thickness, from, to, hatched(paint), key, entry.style)
      : [drawing.shape(barShape(entry.shape, along, thickness, from, to, frame.point, frame.box), hatched(paint), key, entry.style)];
    if (entry.dataLabels) {
      // At the middle of the bar as drawn, which on a square-root axis is not its middle value.
      const [x, y] = frame.point([along + thickness / 2, (from + to) / 2]);
      nodes.push(drawing.label(formatAxisValue(value, placed.axis), x, y, plot, `${entry.path}.dataLabels`));
    }
    drawing.mark(`${entry.name}, ${category}: ${formatAxisValue(value, placed.axis)}`, nodes);
  });
}

/**
 * `marker` repeated from the bar's base towards its value, each one `thickness` across and along, the
 * last cut at the value by a clip to the bar. A bar too short for any symbol draws nothing.
 */
function pictorialBar(
  drawing: Drawing, frame: Frame, marker: Marker, along: number, thickness: number, from: number, to: number,
  style: SketchStyle, key: SeedKey, own: SketchStyle,
): ChartNode[] {
  // Rounding noise must not add a symbol that the clip then cuts to nothing.
  const count = Math.ceil(Math.abs(to - from) / thickness - 1e-9);
  const step = Math.sign(to - from) * thickness;
  // One at a time, so that the drawing's limits stop a bar too long for its width before it is built.
  const symbols: ChartNode[] = [];
  for (let i = 0; i < count; i++) {
    symbols.push(markerNode(drawing, marker, frame.point([along + thickness / 2, from + (i + 0.5) * step]), thickness, style, [...key, i], own));
  }
  if (count === 0) return [];
  const [x0, y0] = frame.point([along, from]);
  const [x1, y1] = frame.point([along + thickness, to]);
  return [drawing.clip(Math.min(x0, x1), Math.min(y0, y1), Math.abs(x1 - x0), Math.abs(y1 - y0), symbols)];
}

/**
 * Where a mark of a series with slots sits in category `index`'s band: across its own slot of
 * `slotCount`, or the whole band for an overlay, as a centre and the slot's width times the series'.
 */
function slotIn(
  frame: Frame,
  index: number,
  slot: number,
  slotCount: number,
  entry: { overlay: boolean; width: number },
): { center: number; width: number } {
  const band = frame.band(index);
  const slotWidth = band.width / (entry.overlay ? 1 : slotCount);
  return { center: entry.overlay ? frame.center(index) : band.start + (slot + 0.5) * slotWidth, width: slotWidth * entry.width };
}

export function drawIntervals(
  { drawing, plot, frame, slotCount, categories }: BandContext,
  { entry, scale, slot, axis }: PlacedOnBands<Extract<CartesianSeries, { type: 'interval' }>>,
  paint: Paint,
): void {
  entry.data.forEach((pair, i) => {
    if (!pair) return;
    const { center, width } = slotIn(frame, i, slot, slotCount, entry);
    const [from, to] = pair.map((value) => scale.at(value)) as [number, number];
    const key = [entry.name, categories[i]!, 'interval'];
    const outline = { stroke: paint.color, strokeWidth: LINE_WIDTH };
    const nodes: ChartNode[] = [];
    if (entry.display === 'bar') {
      if (from !== to) nodes.push(drawing.shape(barShape(entry.shape, center - width / 2, width, from, to, frame.point, frame.box), hatched(paint), key, entry.style));
    } else if (entry.display !== 'point') {
      nodes.push(drawing.outline(frame.line([[center, from], [center, to]], 'linear'), outline, key, entry.style));
      if (entry.display === 'error') {
        for (const [end, value] of [from, to].entries()) {
          nodes.push(drawing.outline(frame.line([[center - width / 2, value], [center + width / 2, value]], 'linear'),
            outline, [...key, 'cap', end], entry.style));
        }
      }
    }
    const endpoints = [
      { symbol: entry.fromSymbol ?? (entry.display === 'point' ? 'circle' : undefined), value: from },
      { symbol: entry.toSymbol ?? (entry.display === 'point' ? 'circle' : undefined), value: to },
    ] as const;
    endpoints.forEach(({ symbol, value }, end) => {
      if (symbol) nodes.push(markerNode(drawing, symbol, frame.point([center, value]), POINT_SIZE,
        solid(paint.color), [...key, 'endpoint', end], entry.style));
    });
    if (entry.dataLabels) {
      const [x, y] = frame.point([center, to]);
      nodes.push(drawing.label(formatAxisValue(pair[1], axis), x, y, plot, `${entry.path}.dataLabels`));
    }
    drawing.mark(`${entry.name}, ${categories[i]}: ${formatAxisValue(pair[0], axis)} to ${formatAxisValue(pair[1], axis)}`, nodes);
  });
}

export function drawXRange(
  { drawing, plot, frame, slotCount, categories }: BandContext,
  { entry, scale, slot, axis }: PlacedOnBands<Extract<CartesianSeries, { type: 'xRange' }>>,
  paint: Paint,
): void {
  const { horizontal } = frame;
  // Along the value axis, a label of `text` is this long: its width across a horizontal value axis,
  // its height up a vertical one.
  const lengthOf = (text: string): number => (horizontal ? drawing.width(text) : drawing.lineHeight());
  entry.data.forEach((item, i) => {
    const { center, width } = slotIn(frame, item.category, slot, slotCount, entry);
    const row = categories[item.category]!;
    const key = [entry.name, row, 'xRange', i];
    const from = scale.at(item.from);
    const named = item.label === undefined ? '' : `${item.label}, `;
    const nodes: ChartNode[] = [];
    // Centred on the item where it fits, else past its end, in the direction the item runs.
    const label = (start: number, end: number, direction: number): void => {
      if (!entry.dataLabels || item.label === undefined) return;
      const length = lengthOf(item.label);
      const at = Math.abs(end - start) >= length + 2 * LABEL_GAP ? (start + end) / 2 : end + direction * (LABEL_GAP + length / 2);
      const [x, y] = frame.point([center, at]);
      nodes.push(drawing.label(item.label, x, y, plot, `${entry.path}.dataLabels`));
    };
    if (item.to === undefined) {
      const size = Math.min(MILESTONE, width);
      nodes.push(markerNode(drawing, 'diamond', frame.point([center, from]), size, solid(paint.color), key, entry.style));
      // Rightwards along a horizontal value axis, upwards along a vertical one.
      const direction = horizontal ? 1 : -1;
      label(from, from + (direction * size) / 2, direction);
      drawing.mark(`${entry.name}, ${row}: ${named}${formatAxisValue(item.from, axis)}`, nodes);
      return;
    }
    const to = scale.at(item.to);
    const bar = barShape(entry.shape, center - width / 2, width, from, to, frame.point, frame.box);
    nodes.push(drawing.shape(bar, hatched(paint), key, entry.style));
    const done = item.progress ?? 0;
    if (done > 0) {
      // Solid, half as thick, along the start of the bar.
      const part = frame.box(center - width / 4, width / 2, from, from + (to - from) * done);
      nodes.push(drawing.shape(part, solid(paint.color), [...key, 'progress'], entry.style));
    }
    label(from, to, Math.sign(to - from));
    const progress = item.progress === undefined ? '' : `, ${formatShare(item.progress)}% done`;
    const span = `${formatAxisValue(item.from, axis)} to ${formatAxisValue(item.to, axis)}`;
    drawing.mark(`${entry.name}, ${row}: ${named}${span}${progress}`, nodes);
  });
}

export function drawHistogram(
  { drawing, x, y }: XYContext,
  { entry, spans }: PlacedOnXY<Extract<CartesianSeries, { type: 'histogram' }>>,
  paint: Paint,
): void {
  const on = histogramAxes(entry);
  const [bins, heights] = [{ x, y }[on.bins], { x, y }[on.heights]];
  entry.data.forEach((height, i) => {
    const from = entry.edges[i]!;
    const to = entry.edges[i + 1]!;
    const edges = `${formatAxisValue(from, bins.axis)}, ${formatAxisValue(to, bins.axis)}`;
    const label = `${entry.name}, [${edges}${i === entry.data.length - 1 ? ']' : ')'}: ${formatAxisValue(height, heights.axis)}`;
    const nodes: ChartNode[] = [];
    if (height > 0) {
      // A bar is a box in the values of x and y, each rising from the first of its pair to the second.
      const bar = spans[i]!;
      const [[left, right], [low, high]] = on.bins === 'x' ? [[from, to], bar] as const : [bar, [from, to]] as const;
      const box = rectangle({ left: x.scale.at(left), top: y.scale.at(high), right: x.scale.at(right), bottom: y.scale.at(low) });
      nodes.push(drawing.shape(box, hatched(paint), [entry.name, 'histogram', from, to], entry.style));
    }
    drawing.mark(label, nodes);
  });
}
