// What the marks of places and the lines between them share: what a row shows of its size and its value.
import { colorAxisOf, formatValue, ownPaint, type Paint } from '@borrowdale/charts/internal';
import type { MarkedSeriesType, SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import { NO_VALUE_PAINT, saidOf, type PaintOf } from './region-paint.js';
import type { LonLat } from './shapes.js';
import { markSize } from './size-axis.js';

/** The ground of a colour that cannot be mixed. */
export const PLAIN_GROUND = '#ffffff';
/** How much a dot or a narrow flow wobbles, as a share of what other shapes do: with all of it, so small a shape would be torn. */
export const SMALL_WOBBLE = 0.4;

/**
 * What a row of a series shows: how large its mark is, whether it has no value among others that have one, what its tooltip
 * and its label say, and its paint, but for a pie, whose parts have one each. Nothing for a row without a size, which is not drawn.
 */
export function shownOf(
  map: CheckedMap, { path, values, extent: own }: SeriesOf<MarkedSeriesType>, { size, value }: { size: number | undefined; value: number | undefined }, paintOf: PaintOf,
): { extent: number; missing: boolean; says: string | undefined; value: string | undefined; paint: () => Paint } | undefined {
  // A series whose marks have no extent of their own is on the size axis.
  const extent = own ?? markSize(map.sizes!, size ?? 0);
  if (extent === 0) return undefined;
  const axis = values && colorAxisOf(map.color, path);
  const paint = (): Paint => (!axis ? paintOf(path) : value === undefined ? NO_VALUE_PAINT : ownPaint(axis.color(value)));
  return { extent, missing: axis !== undefined && value === undefined, paint, ...saidOf(own === undefined ? map.sizes : undefined, size, axis, value) };
}

/** A place without a name, as a tooltip gives it: `47.5° N, 19.04° E`, or on a plan its two numbers. */
export function writtenPlace([across, down]: LonLat, globe: boolean): string {
  if (!globe) return `${formatValue(across)}, ${formatValue(down)}`;
  return `${formatValue(Math.abs(down))}° ${down < 0 ? 'S' : 'N'}, ${formatValue(Math.abs(across))}° ${across < 0 ? 'W' : 'E'}`;
}
