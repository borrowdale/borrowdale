// The marks of places: what each is painted in and says, where it stands, and the names beside them.
import {
  boxAt, colorAxisOf, formatValue, hatched, isHex, namedItem, ownPaint, SWATCH, swatchBox, swatchHatching, takeRoom,
  type Drawing, type LabelRoom, type Paint, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import type { Smaller } from './edge-room.js';
import { TAU } from './math.js';
import { placeSeries, type PlaceSeriesType, type SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import { drawPie, slicesOf } from './pies.js';
import type { Place } from './place-series.js';
import type { Projected } from './projection.js';
import { groundOf, NO_VALUE_PAINT, saidOf, tinted, type ItemOf, type PaintOf } from './region-paint.js';
import type { Frame, LonLat } from './shapes.js';
import { FORMS, markSize } from './size-axis.js';

// The ground of a colour that cannot be mixed.
const PLAIN_GROUND = '#ffffff';
// The largest dot drawn as a filled shape of few corners. A map can show thousands, and a circle is three times the work.
const LARGEST_DOT = 8;
// How much a dot wobbles, as a share of what other shapes do: with all of it, so small a shape would be torn.
const DOT_WOBBLE = 0.4;
// The room between a mark and its name.
const NAME_GAP = 3;
// How much of a name lies to the left of its spot.
const BEFORE = { start: 0, middle: 1 / 2, end: 1 } as const;

/** A mark of a place, wherever the map has it. */
export interface Mark {
  type: PlaceSeriesType;
  place: LonLat;
  /** How wide a dot or a bubble is, or how high a spike. */
  extent: number;
  /** Whether it has no value, among others that have one. */
  missing: boolean;
  key: SeedKey;
  /** What is written beside it, or `undefined` for nothing. */
  label: string | undefined;
  /** Draws it with what its tooltip says. */
  draw: (drawing: Drawing, at: Point) => void;
}

/** A mark where it is to be drawn. */
export interface PlaceMark extends Mark {
  at: Point;
  /** Its box, which names keep clear of. */
  box: Frame;
}

type PlaceSeries = SeriesOf<PlaceSeriesType>;

/** The marks of a map's places, but for those without a size, and what the legend shows of their series. */
export function paintedPlaces(map: CheckedMap, paintOf: PaintOf): { marks: Mark[]; legend: ItemOf[] } {
  const series = placeSeries(map.series);
  return {
    marks: series.flatMap((one) => one.places.flatMap((place) => markOf(map, one, place, paintOf))),
    legend: series.flatMap((one) => itemsOf(map, one, paintOf)),
  };
}

/** What the legend shows of a series: each of the parts of pies, or its name where its rows have no value, which the colour axis shows. */
function itemsOf(map: CheckedMap, series: PlaceSeries, paintOf: PaintOf): ItemOf[] {
  const { type, name, path, style, values, symbolSize = SWATCH } = series;
  if (series.type === 'pie') {
    return series.parts.map((part) => (drawing, row) => namedItem(drawing, { name: part.name, path: `${part.path}.name` }, row, (left, middle) =>
      [drawing.shape(swatchBox(left, middle), swatchHatching(paintOf(part.path)), ['legend', name, part.name], style)]));
  }
  if (values) return [];
  const extent = Math.min(SWATCH, symbolSize);
  const { up, down } = FORMS[type].reach(extent);
  const nodes = nodesOf(map, type, extent, paintOf(path), style, ['legend', name]);
  return [(drawing, row) => namedItem(drawing, { name, path: `${path}.name` }, row, (left, middle) => nodes(drawing, [left + SWATCH / 2, middle + (up - down) / 2]))];
}

function markOf(map: CheckedMap, series: PlaceSeries, place: Place, paintOf: PaintOf): Mark[] {
  const { type, name, path, style, values, symbolSize, labels } = series;
  const { size, value } = place;
  const sizes = symbolSize === undefined ? map.sizes : undefined;
  const extent = symbolSize ?? markSize(map.sizes!, size ?? 0);
  if (extent === 0) return [];
  const axis = values && colorAxisOf(map.color, path);
  const said = saidOf(sizes, size, axis, value);
  const title = place.name ?? written(place.at, map.globe !== undefined);
  const key = [name, ...place.at];
  const mark = { type, place: place.at, extent, missing: axis !== undefined && value === undefined, key, label: { none: undefined, name: place.name, value: said.value }[labels] };
  if (series.type === 'pie') {
    const slices = slicesOf(place, series.parts, paintOf, said.value);
    return [{ ...mark, draw: (drawing, at) => drawPie(drawing, at, extent, slices, aboutPlace(at, extent, GROUND), key, style) }];
  }
  const nodes = nodesOf(map, type, extent, !axis ? paintOf(path) : value === undefined ? NO_VALUE_PAINT : ownPaint(axis.color(value)), style, key);
  return [{ ...mark, draw: (drawing, at) => drawing.mark(said.says === undefined ? title : `${title}: ${said.says}`, nodes(drawing, at)) }];
}

// The larger under the smaller, and a spike over those that stand behind it.
const LARGER_FIRST = (a: PlaceMark, b: PlaceMark): number => b.extent - a.extent;
const FURTHER_UP_FIRST = (a: PlaceMark, b: PlaceMark): number => a.at[1] - b.at[1];
/** The layer that the marks of each type lie in, the lowest first, and their order there. A `Record`, so a type added without its layer fails to compile. */
const LAYERS: Readonly<Record<PlaceSeriesType, { layer: number; order: (a: PlaceMark, b: PlaceMark) => number }>> = {
  bubble: { layer: 0, order: LARGER_FIRST },
  pie: { layer: 0, order: LARGER_FIRST },
  spike: { layer: 1, order: FURTHER_UP_FIRST },
  points: { layer: 2, order: () => 0 },
};

/** Those of `marks` whose places a map shows, where it has them and in the order they are drawn. */
export function placeMarks(marks: readonly Mark[], projected: Projected): PlaceMark[] {
  const placed = marks.flatMap((mark): PlaceMark[] => {
    const at = projected.at(mark.place);
    return at ? [standing(mark, at)] : [];
  });
  return placed.sort((a, b) => LAYERS[a.type].layer - LAYERS[b.type].layer || LAYERS[a.type].order(a, b));
}

/** A mark, as large as it was, on its map drawn smaller. */
export const onSmaller = (mark: PlaceMark, { scale, x, y }: Smaller): PlaceMark => standing(mark, [scale * mark.at[0] + x, scale * mark.at[1] + y]);

const standing = (mark: Mark, at: Point): PlaceMark => ({ ...mark, at, box: boxAt(FORMS[mark.type].reach(mark.extent), ...at) });

/** A place without a name, as its tooltip gives it: `47.5° N, 19.04° E`, or on a plan its two numbers. */
function written([across, down]: LonLat, globe: boolean): string {
  if (!globe) return `${formatValue(across)}, ${formatValue(down)}`;
  return `${formatValue(Math.abs(down))}° ${down < 0 ? 'S' : 'N'}, ${formatValue(Math.abs(across))}° ${across < 0 ? 'W' : 'E'}`;
}

/** What draws a mark of a type, but for that of a pie, or its likeness in the legend. */
function nodesOf(map: CheckedMap, type: PlaceSeriesType, extent: number, paint: Paint, style: SketchStyle, key: SeedKey): (drawing: Drawing, at: Point) => SketchNode[] {
  const given: SketchStyle = { ...map.style, ...style };
  const fill = given.fill ?? paint.color;
  if (type === 'points' && extent <= LARGEST_DOT) {
    const flat: SketchStyle = { fill, fillStyle: 'solid', stroke: 'none' };
    return (drawing, at) => [drawing.shape(aboutPlace(at, extent, DOT), flat, key, { ...style, roughness: DOT_WOBBLE * (given.roughness ?? 1) })];
  }
  const { shape } = FORMS[type];
  const pale = isHex(fill) ? tinted(fill) : PLAIN_GROUND;
  // A spike is too narrow for hatching: it is filled in the pale colour, inside a line in its own.
  if (type === 'spike') return (drawing, at) => [drawing.shape(shape(at, extent), { fill: pale, fillStyle: 'solid', stroke: fill, strokeWidth: 1.2 }, key, style)];
  // Without a ground, the marks and the borders under a hatched one would show through it.
  const grounded = given.fillStyle !== 'solid';
  return (drawing, at) => [
    ...(grounded ? [groundOf(drawing, aboutPlace(at, extent, GROUND), pale, key)] : []),
    drawing.shape(shape(at, extent), hatched(paint), key, style),
  ];
}

/** The corners of a shape that has so many, each a unit from its middle. */
const ringOf = (corners: number): readonly Point[] => Array.from({ length: corners }, (_, i): Point => [cos((i * TAU) / corners), sin((i * TAU) / corners)]);
const DOT = ringOf(8);
// The ground under a bubble or a pie, whose line hides the corners.
const GROUND = ringOf(16);

/** `ring` about a place, as wide as a circle of that diameter. */
const aboutPlace = ([x, y]: Point, diameter: number, ring: readonly Point[]): Shape =>
  ({ kind: 'polygon', points: ring.map(([dx, dy]): Point => [x + (dx * diameter) / 2, y + (dy * diameter) / 2]) });

/**
 * Writes the names of marks beside them, the largest first, each on the first side where it crosses nothing in `room` and
 * stays inside `frame`. On regions that are painted by a series, each stands on a white plate.
 */
export function nameMarks(drawing: Drawing, marks: readonly PlaceMark[], frame: Frame, room: LabelRoom, plated: boolean): void {
  const line = drawing.lineHeight();
  for (const { type, at: [x], box, label, key } of [...marks].sort((a, b) => b.extent - a.extent)) {
    // Measured this once, not on each side: names can be long, and many.
    const wide = label === undefined ? 0 : drawing.width(label);
    if (label === undefined || wide > frame.right - frame.left) continue;
    const middle = type === 'spike' ? box.bottom - line / 2 : (box.top + box.bottom) / 2;
    const spots = [
      { x: box.right + NAME_GAP, y: middle, anchor: 'start', baseline: 'middle' },
      { x: box.left - NAME_GAP, y: middle, anchor: 'end', baseline: 'middle' },
      { x, y: box.top - NAME_GAP, anchor: 'middle', baseline: 'bottom' },
      { x, y: box.bottom + NAME_GAP, anchor: 'middle', baseline: 'top' },
    ] as const;
    for (const spot of spots) {
      const { x: at, y, anchor, baseline } = spot;
      const before = BEFORE[anchor] * wide;
      // Every line reaches as far up and down, whatever it says.
      const taken = boxAt({ ...drawing.extent('x', { anchor, baseline }), left: before, right: wide - before }, at, y);
      if (!takeRoom(taken, frame, room)) continue;
      if (plated) drawing.push(drawing.plate(taken, [...key, 'plate']));
      drawing.push(drawing.textMark(label, spot));
      break;
    }
  }
}
