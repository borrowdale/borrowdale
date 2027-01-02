// The lines between places: what each is painted in and says, and the names in their middle. A route is a line of one
// width, and a flow a band as wide as its size.
import {
  boxAt, CENTRED, hatchableWidth, hatched, isHex, namedItem, openHead, polygonArea, SWATCH, swatchBox, swatchHatching,
  type Drawing, type LabelRoom, type Paint, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import { toSeed, type Point, type Shape, type SketchStyle } from '@borrowdale/core';
import { backFrom, bandsAlong, headLength, headOf, lengthOf, smoothed, withRoom } from './band.js';
import type { Edge } from './edge.js';
import type { Journey } from './line-series.js';
import { lineSeries, type LineSeriesType, type SeriesOf } from './map-series.js';
import type { CheckedMap } from './map-spec.js';
import { PLAIN_GROUND, shownOf, SMALL_WOBBLE, writtenPlace } from './marks.js';
import type { Projected, Stretch } from './projection.js';
import { groundOf, tinted, titled, type ItemOf, type PaintOf } from './region-paint.js';
import { extentOf, towards } from './rings.js';
import type { Frame, LonLat } from './shapes.js';

// How far apart the hatching of a band is: wider than that of regions, which it then stands out from.
const HACHURE_GAP = 5;
// How long the open head of a route is at most, as charts draw it.
const OPEN_HEAD = 8;
// How long the shaft is that the head of a route is drawn on: twice the head, as charts draw one at most half as long.
const SHAFT = 16;
// A ring of less is a line, or nothing at all.
const LEAST_AREA = 0.01;
// The longest text that can be laid out, in characters.
const LONGEST_TEXT = 1000;
// The room between a name in the middle of a line and the names and marks beside it.
const NAME_GAP = 3;

/** The room that names have, of which each takes its own. */
export type NameRoom = Pick<LabelRoom, 'clear' | 'add'>;

/** A line between places, wherever the map has it. */
export interface LineMark {
  type: LineSeriesType;
  places: readonly LonLat[];
  bend: number;
  /** How wide it is. */
  extent: number;
  /** Whether it has no value, among others that have one. */
  missing: boolean;
  key: SeedKey;
  /** What is written in its middle, or `undefined` for nothing. */
  label: string | undefined;
  /** Draws it along its stretches, with what its tooltip says, cut at the edge of the map. Says whether it drew anything. */
  draw: (drawing: Drawing, stretches: readonly Stretch[], edge: () => Edge) => boolean;
}

/** A line on a map as placed. */
export interface PlacedLine extends LineMark {
  /** What is in view of its middle. Projected once, when first asked for, as each time adds places. */
  stretches: () => readonly Stretch[];
  /** What it is drawn along: of a flow also what lies so near to the view that its band reaches into it. */
  drawn: () => readonly Stretch[];
}

type LineSeries = SeriesOf<LineSeriesType>;

/** The lines of a map in the order they are drawn, but for those without a size, and what the legend shows of their series. */
export function paintedLines(map: CheckedMap, paintOf: PaintOf): { lines: LineMark[]; legend: ItemOf[] } {
  const series = lineSeries(map.series);
  const lines = series.flatMap((one) => one.marks.flatMap((journey) => lineOf(map, one, journey, paintOf)));
  return {
    // Flows lie under routes, and the wider ones under the narrower.
    lines: [...lines.filter(({ type }) => type === 'flow').sort((a, b) => b.extent - a.extent), ...lines.filter(({ type }) => type === 'route')],
    legend: series.flatMap((one) => (one.values ? [] : [itemOf(one, paintOf(one.path))])),
  };
}

/** What the legend shows of a series whose rows have no value: a stretch of its lines beside its name. */
const itemOf = ({ type, name, path, style, extent = SWATCH }: LineSeries, paint: Paint): ItemOf => (drawing, row) =>
  namedItem(drawing, { name, path: `${path}.name` }, row, (left, middle) => [type === 'flow'
    ? drawing.shape(swatchBox(left, middle), swatchHatching(paint), ['legend', name], style)
    : drawing.outline({ kind: 'line', x1: left, y1: middle, x2: left + SWATCH, y2: middle }, { stroke: paint.color, strokeWidth: extent }, ['legend', name], style)]);

function lineOf(map: CheckedMap, series: LineSeries, journey: Journey, paintOf: PaintOf): LineMark[] {
  const { type, name, style, labels, links, bend } = series;
  const { places, from, to } = journey;
  const shown = shownOf(map, series, journey, paintOf);
  if (!shown) return [];
  const { extent, missing, says, value } = shown;
  const called = ({ at, name: given }: Journey['from']): string => given ?? writtenPlace(at, map.globe !== undefined);
  const title = journey.name ?? `${called(from)} to ${called(to)}`;
  const paint = shown.paint();
  // Its stops in one number: every stretch in view is seeded from it, and a line can have as many as it has stops.
  const key = [name, toSeed(places.flat().join())];
  const nodes = type === 'flow' ? bandNodes(map, extent, paint, links === 'arrow', style) : routeNodes(extent, paint, links === 'arrow', style, key);
  return [{
    type, places, bend, extent, missing, key,
    label: { none: undefined, name: title, value }[labels],
    draw: (drawing, stretches, edge) => {
      const drawn = stretches.flatMap((stretch, i) => nodes(drawing, stretch, [...key, i], edge));
      if (drawn.length === 0) return false;
      drawing.mark(titled(title, says), drawn);
      return true;
    },
  }];
}

/** Gives what is drawn of a stretch of a line. */
type NodesOf = (drawing: Drawing, stretch: Stretch, key: SeedKey, edge: () => Edge) => SketchNode[];

/** What draws a route: a line along each stretch, and a head at its end, whose seed is from the key of the whole line. */
function routeNodes(width: number, { color }: Paint, headed: boolean, style: SketchStyle, lineKey: SeedKey): NodesOf {
  const stroke: SketchStyle = { stroke: color, strokeWidth: width };
  return (drawing, stretch, key) => {
    const points = smoothed(stretch.points);
    return [
      drawing.outline({ kind: 'linearPath', points }, stroke, key, style),
      ...(headed && stretch.ends ? [drawing.outline({ kind: 'linearPath', points: headAt(points) }, stroke, [...lineKey, 'head'], style)] : []),
    ];
  };
}

/** The open head at the end of a route: it points the way the last step of it goes, however short that is. */
function headAt(points: readonly Point[]): Point[] {
  const tip = points.at(-1)!;
  const [x, y] = towards(tip, points.at(-2)!);
  const shaft = Math.min(SHAFT, lengthOf(points));
  return openHead([tip[0] + shaft * x, tip[1] + shaft * y], tip);
}

/** What draws a flow: a band along each stretch, in parts between its folds, whose last one ends in a head, over a pale ground. */
function bandNodes(map: CheckedMap, width: number, paint: Paint, headed: boolean, style: SketchStyle): NodesOf {
  const given: SketchStyle = { ...map.style, ...style };
  const fill = given.fill ?? paint.color;
  const pale = isHex(fill) ? tinted(fill) : PLAIN_GROUND;
  return (drawing, stretch, key, edge) => {
    const { ofGlobe, ring: cut } = edge();
    const points = smoothed(stretch.points);
    return bandsAlong(ofGlobe ? reachedOut(points, stretch, width) : points, width, headed && stretch.ends).flatMap((band, i) => {
      const ring = cut(band);
      // One that passes the view by a corner leaves a line along its edge.
      if (Math.abs(polygonArea(ring)) < LEAST_AREA) return [];
      const shape: Shape = { kind: 'polygon', points: [...ring] };
      const own = i === 0 ? key : [...key, i];
      // One too narrow for hatching is filled in its colour.
      if (!hatchableWidth(width)) return [drawing.shape(shape, { fill, fillStyle: 'solid', stroke: fill }, own, { strokeWidth: 0.5, ...style, roughness: SMALL_WOBBLE * (given.roughness ?? 1) })];
      return [
        ...(given.fillStyle === 'solid' ? [] : [groundOf(drawing, shape, pale, own)]),
        drawing.shape(shape, { ...hatched(paint), hachureGap: HACHURE_GAP }, own, style),
      ];
    });
  };
}

/**
 * `points` run on where the edge of the globe cuts their stretch, as the map has no more of its way: for twice the width of
 * their band, far enough for all of it to be cut there, but at a flat angle. A longer guess would run on along the edge where
 * the way itself turns back.
 */
function reachedOut(points: readonly Point[], { outAtStart, outAtEnd }: Stretch, width: number): Point[] {
  const on = (end: Point, out: Point | undefined): Point[] => (out ? [[end[0] + 2 * width * out[0], end[1] + 2 * width * out[1]]] : []);
  return [...on(points[0]!, outAtStart), ...points, ...on(points.at(-1)!, outAtEnd)];
}

/** `lines` on a map as placed. */
export const placeLines = (lines: readonly LineMark[], projected: Projected): PlacedLine[] => lines.map((line) => {
  const { type, places, bend, extent } = line;
  if (type === 'route') {
    const stretches = once(() => projected.way(places, bend, extent, 0));
    return { ...line, stretches, drawn: stretches };
  }
  const way = once(() => projected.way(places, bend, extent, extent / 2 + 2 * headLength(extent))
    .map((stretch) => ({ ...stretch, points: withRoom(stretch.points, extent) })));
  return { ...line, stretches: once(() => projected.within(way(), 0)), drawn: once(() => way().flatMap((stretch) => bandedOf(stretch, extent, projected))) };
});

function once<T>(make: () => T): () => T {
  let known: T | undefined;
  return () => (known ??= make());
}

/**
 * What of a stretch its band is drawn along: what can be seen of the band says how far, and not a distance set beforehand.
 * Further beyond the view than half its width nothing of it reaches in, and drawn as one with what comes back it would leave
 * a line along the edge. A head needs the last of its line for twice its own length, wherever that runs.
 */
const bandedOf = (stretch: Stretch, width: number, projected: Projected): Stretch[] => projected.within([stretch], width / 2).map((part) => {
  const long = 2 * headLength(width);
  if (!part.ends || lengthOf(part.points) >= long) return part;
  const { point, before } = backFrom(stretch.points, long);
  return before === 0 ? stretch : { ...part, points: [point, ...stretch.points.slice(before)] };
});

/** The boxes round the two ends of a line, as far as its head reaches and where they are in view: names would hide which way it runs. */
export function endsOf({ type, extent, drawn }: Pick<PlacedLine, 'type' | 'extent' | 'drawn'>): Frame[] {
  const endOf = (points: readonly Point[]): Frame => {
    const { tip, barbs } = headOf(points, extent, type === 'route' ? OPEN_HEAD : undefined);
    return extentOf([[tip, ...barbs]]);
  };
  return drawn().flatMap(({ points, starts, ends }) => [...(starts ? [endOf([...points].reverse())] : []), ...(ends ? [endOf(points)] : [])]);
}

/**
 * Writes the names of lines in their middle, in the order of `lines`, each where it crosses nothing in `room` and stays
 * inside `frame`, on a white plate over the line.
 */
export function nameLines(drawing: Drawing, lines: readonly PlacedLine[], frame: Frame, room: NameRoom): void {
  for (const { label, key, stretches } of lines) {
    const middle = label === undefined ? undefined : middleOf(stretches());
    // Two names together can be longer than that. They are measured where they are in view alone: there can be many.
    if (label === undefined || middle === undefined || label.normalize('NFC').length > LONGEST_TEXT) continue;
    const box = boxAt(drawing.extent(label, CENTRED), ...middle);
    const apart = { ...box, left: box.left - NAME_GAP, right: box.right + NAME_GAP };
    if (!isInside(box, frame) || !room.clear(apart)) continue;
    room.add(box);
    drawing.push(drawing.plate(box, [...key, 'plate']), drawing.textMark(label, { ...CENTRED, x: middle[0], y: middle[1] }));
  }
}

const isInside = (box: Frame, frame: Frame): boolean => box.left >= frame.left && box.top >= frame.top && box.right <= frame.right && box.bottom <= frame.bottom;

/** The middle of the longest of some stretches, if there is one. */
function middleOf(stretches: readonly Stretch[]): Point | undefined {
  const measured = stretches.map(({ points }) => ({ points, length: lengthOf(points) }));
  const [first, ...others] = measured;
  if (first === undefined) return undefined;
  const { points, length } = others.reduce((longest, one) => (one.length > longest.length ? one : longest), first);
  return backFrom(points, length / 2).point;
}
