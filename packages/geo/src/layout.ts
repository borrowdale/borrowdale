// Lays out a map: its legend, its lines of longitude and latitude, the regions, each a mark with its name and what it
// shows, their borders, the marks of places with their names, then the globe's edge. A border two regions share is drawn
// once, over both: outlined one by one, each with its own wobble, neighbours would show white gaps and double lines.
// Regions as large as their size stand apart: each has an outline of its own, over the blank land and its borders.
import {
  assertRoom, colorItem, Drawing, drawTitle, fail, finished, GRID, GRID_WIDTH, INK, LabelRoom, placeLegend, ringsPath, Steps,
  type ChartNode, type PlacedLegend, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { ChartLayout } from '@borrowdale/charts';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { Added } from './added.js';
import { mapEdges, pathsOf, seamsOf, type MapEdges } from './borders.js';
import { coversOf, type Covered } from './covers.js';
import { AS_LARGE, common, drawnSmaller, reachOver, roomFor, sameFrame, type Smaller } from './edge-room.js';
import { graticule } from './graticule.js';
import { placeSeries, seriesOf } from './map-series.js';
import { checkMap, type CheckedMap } from './map-spec.js';
import { nameMarks, onSmaller, paintedPlaces, placeMarks, type PlaceMark } from './place-marks.js';
import { placePlan } from './plan.js';
import { projectInto, type Projected } from './projection.js';
import { regionLabel } from './region-labels.js';
import { missingItem, paintedMap, paintedShape, type Look, type RegionPaint } from './region-paint.js';
import type { Rings } from './rings.js';
import { resized, type Sized } from './sizes.js';
import { sizeItem } from './size-axis.js';
import type { Frame, Path, Region } from './shapes.js';
import type { LayoutMapOptions, MapSpec } from './types.js';

// Room for the wobble of the globe's edge.
const MARGIN = 2;
// The room left round regions that fill the drawing, as a share of its shorter side, so that a coast does not
// touch the frame.
const PADDING = 0.03;
// Points nearer than this to the one before are left out: they cannot be told apart, and cost work.
const FINE = 0.5;
// Long smooth curves need far fewer points than a coast to look the same.
const SMOOTH = 6;
const BORDER_WIDTH = 0.75;
// Under regions drawn as large as their size lies the land as it is: blank, with its borders pale.
const LAND = '#ffffff';
const BLANK: Look = { style: { fill: LAND, fillStyle: 'solid', stroke: 'none', roughness: 0 }, ground: undefined };
const BORDER: SketchStyle = { stroke: INK, strokeWidth: BORDER_WIDTH };
const PALE: SketchStyle = { stroke: '#a8a8a8', strokeWidth: BORDER_WIDTH };
// The most boxes of marks that labels are kept clear of, one after the other: a second or so of work.
const MOST_BOXES = 200_000_000;

/** An area as drawn, and its place among all of its region. */
interface Drawn {
  rings: Rings;
  k: number;
}

/** What is to be seen of a region, by its index in the map. */
type AreasOf = (region: number) => readonly Drawn[];

/** A map placed on the drawing: how it is projected there, and what is to be seen of each region. */
interface PlacedMap {
  projected: Projected;
  /** What it is cut to. */
  frame: Frame;
  /** Its regions in the order they are drawn. */
  order: readonly number[];
  /** Its areas as drawn. Each region is projected once, however often it is asked for: each time adds places. */
  areasOf: AreasOf;
  /** Its areas as they lie on the map, where those drawn are as large as its size. */
  landOf: AreasOf | undefined;
}

type MapPaint = ReturnType<typeof paintedMap> & { places: ReturnType<typeof paintedPlaces> };

const LAYOUT_OPTIONS: Record<keyof LayoutMapOptions, true> = { font: true };

/**
 * Validates a map and places every part of it. The result is what `layoutChart` gives for a chart, so the
 * same renderers draw it: `toSvgChart`, `appendChart` and `drawChart`. It is the same in every JavaScript
 * engine. Throws an `InvalidChartError` naming the place in the spec for anything that cannot be drawn, and a
 * plain `Error` for a drawing that takes too much work.
 */
export function layoutMap(spec: MapSpec, options: LayoutMapOptions = {}): ChartLayout {
  const { font } = ownOptions(options, LAYOUT_OPTIONS);
  const added = new Added();
  const map = checkMap(spec, font ?? excalifont, added);
  const drawing = new Drawing(map);
  const room = drawTitle(drawing, map);
  const regions = paintedMap(map);
  const painted: MapPaint = { ...regions, places: paintedPlaces(map, regions.paintOf) };
  const shown = placedWithLegend(drawing, map, painted, room, added);
  const { projected, marks, around } = shown;
  if (map.globe?.graticule) {
    for (const line of graticule(...map.globe.graticule)) {
      drawPath(drawing, projected, line, SMOOTH, { stroke: GRID, strokeWidth: GRID_WIDTH }, 'graticule');
    }
  }
  // Every name keeps clear of bubbles and spikes. Only the names of places keep clear of dots too: among thousands of
  // dots, a region would find no room for its name.
  const tried = new Steps(MOST_BOXES, 'boxes tried to find room for labels among marks');
  const taken = new LabelRoom(drawing.lineHeight(), (boxes) => tried.take(boxes));
  for (const { type, box } of marks) if (type !== 'points') taken.add(box);
  drawRegions(drawing, map, painted.regions, shown, marks.length > 0 ? taken : undefined);
  for (const { draw, at } of marks) draw(drawing, at);
  for (const { type, box } of marks) if (type === 'points') taken.add(box);
  nameMarks(drawing, marks, around, taken, map.series.length > placeSeries(map.series).length);
  if (map.globe?.sphere) {
    projected.outline().forEach((ring, i) => {
      const points = thinned(ring, SMOOTH);
      if (points.length > 2) drawing.push(drawing.outline({ kind: 'polygon', points }, { stroke: INK }, ['sphere', i]));
    });
  }
  return finished(drawing, map);
}

/** What only a placed map tells. */
interface Seen {
  /** Whether something with no value is in view, which the legend shows. */
  missing: boolean;
}

/** A map placed with the marks of the places it shows, and the room that these and their names have. */
type MarkedMap = PlacedMap & { marks: readonly PlaceMark[]; around: Frame };

// How often a map is placed at most: nearly all stand still from the second or the third time on. The last legend shows what
// is on the map beside it, but could take more room than the map left for it.
const PLACINGS = 10;

/**
 * Draws the legend in `room`, and places the map in what is left. The legend shows how what has no value is drawn where
 * some is to be seen, which depends on the room the legend takes. So the map is placed without that first, and again as
 * long as what is seen on it asks for more room. What the legend has been given it keeps: a map that takes it back would go
 * to and fro between two places.
 */
function placedWithLegend(drawing: Drawing, map: CheckedMap, painted: MapPaint, room: Frame, added: Added): MarkedMap & Seen {
  let seen: Seen = { missing: false };
  let legend = mapLegend(drawing, map, painted, room, seen);
  let { rest } = legend;
  for (let placing = 1; ; placing++) {
    const given = rest;
    const shown = placedWithMarks(map, painted, given, added);
    seen = seenOn(painted, shown, seen);
    legend = mapLegend(drawing, map, painted, room, seen);
    rest = common(given, legend.rest);
    if (placing === PLACINGS || sameFrame(rest, given)) {
      legend.draw();
      return { ...shown, ...seen };
    }
  }
}

/** Places a map in `rest`, and smaller where a mark on it would reach over the edge of that. */
function placedWithMarks(map: CheckedMap, painted: MapPaint, rest: Frame, added: Added): MarkedMap {
  const large = placed(map, rest, added, AS_LARGE);
  const marks = placeMarks(painted.places.marks, large.projected, large.frame);
  const around = large.frame;
  if (!reachOver(marks, rest)) return { ...large, marks, around };
  const smaller = roomFor(marks, large.projected.ground(), around, rest);
  return { ...placed(map, rest, added, smaller), marks: marks.map((mark) => onSmaller(mark, smaller)), around };
}

/** What is seen on a map as placed. What was `missing` once stays so: the row it adds could push the last of it out of view. */
function seenOn(painted: MapPaint, { areasOf, marks }: MarkedMap, before: Seen): Seen {
  return { missing: before.missing || marks.some((mark) => mark.missing) || painted.regions.some((paint, i) => paint.missing && areasOf(i).length > 0) };
}

/**
 * A map's legend, placed inside `room`. It shows the groups of regions and the series of places, then the sizes, then the
 * colours of the values, then, if something in view is `missing` its value, how that is drawn.
 */
function mapLegend(drawing: Drawing, map: CheckedMap, { legend, places }: MapPaint, room: Frame, { missing }: Seen): PlacedLegend {
  const sizes = map.sizes && map.sizes.shown.length > 0 ? map.sizes : undefined;
  // The sizes stand for the one series of places that there is.
  const alone = sizes && legend.length === 0 && places.legend.length === 1 && placeSeries(map.series).length === 1;
  const named = [...legend, ...(alone ? [] : places.legend)];
  // The square of two values and the marks of the sizes are as high as several rows, and would take a map its height. On
  // the right the colours beside them have half the width, though, which can be too little.
  const isHigh = sizes !== undefined || seriesOf(map.series, 'bivariate').length > 0;
  const across = room.right - room.left;
  const fitsRight = (): boolean => !map.color || colorItem(drawing, map.color, across).width <= across / 2;
  const position = map.legend ?? (isHigh && fitsRight() ? 'right' : map.color || named.length > 1 ? 'top' : 'none');
  return placeLegend(drawing, room, map.legend, position, (row) => [
    ...named.map((itemOf) => itemOf(drawing, row)),
    ...(sizes ? [sizeItem(drawing, sizes, row)] : []),
    ...(map.color ? [colorItem(drawing, map.color, row)] : []),
    ...(missing ? [missingItem(drawing)] : []),
  ]);
}

function placed({ regions, globe, series, width, height }: CheckedMap, given: Frame, added: Added, smaller: Smaller): PlacedMap {
  const large = { left: given.left + MARGIN, top: given.top + MARGIN, right: given.right - MARGIN, bottom: given.bottom - MARGIN };
  assertRoom(large, width, height);
  const padding = !globe || globe.fit.kind === 'areas' ? PADDING * Math.min(large.right - large.left, large.bottom - large.top) : 0;
  const frame = drawnSmaller(large, smaller);
  const room = drawnSmaller({ left: large.left + padding, top: large.top + padding, right: large.right - padding, bottom: large.bottom - padding }, smaller);
  const projected = !globe ? placePlan(regions, room) : projectInto(globe.view, globe.fit, frame, room, added)
    ?? fail('fit', 'leaves nothing to fill the drawing with: it has no width or no height in this projection');
  const [sized] = seriesOf(series, 'cartogram');
  if (sized) return { projected, frame, ...sizedAreas(regions, projected, sized.sizes) };
  const known = new Map<number, readonly Drawn[]>();
  return {
    projected,
    frame,
    order: [...regions.keys()],
    areasOf(region) {
      const drawn = known.get(region) ?? drawnAreas(regions[region]!.areas.map((area) => projected.area(area)));
      known.set(region, drawn);
      return drawn;
    },
    landOf: undefined,
  };
}

/** What is to be seen of each region on a map of sizes: its land as it lies there, and its areas as large as its size. */
function sizedAreas(regions: readonly Region[], projected: Projected, sizes: ReadonlyMap<number, number>): Omit<PlacedMap, 'projected' | 'frame'> {
  const { whole, cut } = projected;
  const laid = regions.map(({ areas }) => areas.map(whole));
  const land = laid.map((areas) => drawnAreas(areas.map(cut)));
  const seen = new Map<number, Sized>();
  for (const [region, size] of sizes) if (size > 0 && land[region]!.length > 0) seen.set(region, { areas: laid[region]!, size });
  const shown = new Map([...resized(seen, cut)].map(([region, areas]) => [region, drawnAreas(areas.map(cut))]));
  // The larger first, so that a small region lies on a large one that reaches over it, not under it.
  const order = [...sizes].sort(([i, a], [j, b]) => b - a || i - j).map(([region]) => region);
  return { order, areasOf: (region) => shown.get(region) ?? [], landOf: (region) => land[region]! };
}

/** Draws the regions with their borders and names. Where `room` is given, names keep clear of what it holds, and take their own. */
function drawRegions(
  drawing: Drawing, map: CheckedMap, painted: MapPaint['regions'], { projected, order, areasOf, landOf }: PlacedMap, room: LabelRoom | undefined,
): void {
  const edges = mapEdges(map.regions, map.globe !== undefined);
  const drawBorders = (style: SketchStyle, own: SketchStyle = {}): void => {
    if (map.borders === 'all') for (const line of pathsOf(edges, 'shared')) drawPath(drawing, projected, line, FINE, style, 'border', own);
    if (map.borders !== 'none') for (const line of pathsOf(edges, 'coast')) drawPath(drawing, projected, line, FINE, style, 'coast', own);
  };
  const keyOf = (i: number, part: string): SeedKey => [part, map.regions[i]!.id ?? i];
  /** Draws what is to be seen of region `i`, with its name and what it shows as its tooltip. */
  const markRegion = (i: number, nodes: readonly ChartNode[]): void => {
    const { id, name } = map.regions[i]!;
    const [title, { says }] = [name ?? id, painted[i]!];
    if (title !== undefined) drawing.mark(says === undefined ? title : `${title}: ${says}`, [...nodes]);
    // One at a time: a region can have more areas than a call takes arguments.
    else for (const node of nodes) drawing.push(node);
  };
  // Regions that lie as they do on the map share their borders at most.
  const covers = landOf && map.labels !== 'none' ? coversOf(order.map((i) => areasOf(i).map(({ rings }) => rings))) : undefined;
  const taken: Covered | undefined = room && (() => (box) => !room.clear(box));
  /** Draws every region in its paint, `outlined` where it stands apart from its neighbours. */
  const drawPainted = (outlined: boolean): void => order.forEach((i, nth) => {
    const [region, paint] = [map.regions[i]!, painted[i]!];
    const drawn = areasOf(i);
    if (drawn.length === 0) return;
    const key = keyOf(i, 'region');
    const nodes: ChartNode[] = regionNodes(drawing, drawn, key, paint);
    if (outlined) for (const { rings, k } of drawn) nodes.push(drawing.outline(shapeOf(rings), BORDER, [...key, k, 'outline']));
    const label = { none: undefined, name: region.name ?? region.id, value: paint.value }[map.labels];
    // Inside the region and so clear of every border: in its mark, it shows the region's tooltip too.
    const written = label === undefined ? undefined : regionLabel(drawing, drawn.map(({ rings }) => rings), label, paint.flat, key, covers?.(nth) ?? taken);
    if (written) {
      nodes.push(...written.nodes);
      room?.add(written.box);
    }
    markRegion(i, nodes);
  });

  if (landOf === undefined) {
    drawSeams(drawing, map, projected, edges, (i) => opaqueFill(painted[i]!));
    drawPainted(false);
    drawBorders(BORDER);
    return;
  }
  drawSeams(drawing, map, projected, edges, () => LAND);
  // The land takes the pointer, so that a region too small to be drawn still has its tooltip.
  map.regions.forEach((_, i) => {
    const land = landOf(i);
    if (land.length > 0) markRegion(i, regionNodes(drawing, land, keyOf(i, 'land'), BLANK));
  });
  drawBorders({}, PALE);
  drawPainted(true);
}

/**
 * Two flat fills side by side leave a hairline between them. Where no border covers it, a line in the colour of the first
 * lies under both and shows through it. It crosses no hatching and no text that way. `fillOf` gives the fill of a region
 * by its index, or `undefined` for one that is not flat, or see-through: under it, the line would show as a darker one.
 */
function drawSeams(drawing: Drawing, map: CheckedMap, projected: Projected, edges: MapEdges, fillOf: (region: number) => string | undefined): void {
  for (const { fill, line } of seamsOf(edges, map.borders === 'all' ? ['hidden'] : ['hidden', 'shared'], fillOf)) {
    const seam: SketchStyle = { stroke: fill, strokeWidth: 1, roughness: 0, strokeLineDash: undefined };
    drawPath(drawing, projected, line, FINE, seam, 'seam', seam);
  }
}

/** The flat colour a region has all over, if it hides what lies under it. */
function opaqueFill({ flat, ground }: RegionPaint): string | undefined {
  const color = flat ?? ground;
  return color !== undefined && opaque(color) ? color : undefined;
}

/** Whether a colour hides what lies under it. One written with an alpha is taken not to, unless it is a full hex one. */
function opaque(color: string): boolean {
  if (color.startsWith('#')) return color.length === 4 || color.length === 7 || /^#(?:.{3}f|.{6}ff)$/i.test(color);
  if (color.endsWith(')')) return color.slice(color.indexOf('(') + 1, -1).split(/[\s,/]+/).filter((part) => part !== '').length < 4;
  return !/^(?:none|transparent)$/i.test(color);
}

/** Areas as drawn, each with its place among them all: none that is out of view, or too small to draw. */
function drawnAreas(areas: readonly Rings[]): Drawn[] {
  return areas.flatMap((area, k) => {
    const rings = area.map((ring) => thinned(ring, FINE)).filter((ring) => ring.length > 2);
    return rings.length === 0 ? [] : [{ rings, k }];
  });
}

function regionNodes(drawing: Drawing, areas: readonly Drawn[], region: SeedKey, look: Look): SketchNode[] {
  return areas.flatMap(({ rings, k }) => paintedShape(drawing, shapeOf(rings), look, [...region, k]));
}

/** An area as a shape. A path leaves the holes open where rings lie inside one another, but costs far more than a polygon. */
const shapeOf = (rings: Rings): Shape => (rings.length === 1 ? { kind: 'polygon', points: rings[0]! } : { kind: 'path', d: ringsPath(rings) });

/**
 * Draws the visible stretches of a line. Its strokes are seeded by where it starts and how many places it has, so
 * they stay as other lines come and go.
 */
function drawPath(
  drawing: Drawing, projected: Projected, line: Path, least: number, style: SketchStyle, part: string, own: SketchStyle = {},
): void {
  const [longitude, latitude] = line[0]!;
  projected.path(line).forEach((stretch, i) => {
    const points = thinned(stretch, least);
    // The coast of an island too small to see is down to one point, twice.
    if (points.length > 2 || (points.length === 2 && squaredDistance(points[0]!, points[1]!) > 0)) {
      drawing.push(drawing.outline({ kind: 'linearPath', points }, style, [part, longitude, latitude, line.length, i], own));
    }
  });
}

/** The points less those nearer than `least` to the one kept before, always with the first and the last. */
function thinned(points: readonly Point[], least: number): Point[] {
  const kept: Point[] = [];
  points.forEach((point, i) => {
    const before = kept.at(-1);
    if (before === undefined || i === points.length - 1 || squaredDistance(before, point) >= least * least) kept.push(point);
  });
  return kept;
}

const squaredDistance = ([x0, y0]: Point, [x1, y1]: Point): number => (x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0);
