// Lays out a map: its legend, its lines of longitude and latitude, the regions, each a mark with its name and what it
// shows, what is counted on them, their borders, the lines between places, the marks of places with their names, then the
// globe's edge. A border two regions share is drawn once, over both: outlined one by one, each with its own wobble,
// neighbours would show white gaps and double lines. Regions as large as their size stand apart: each has an outline of
// its own, over the blank land and its borders.
import {
  assertRoom, colorItem, Drawing, drawTitle, fail, finished, GRID, GRID_WIDTH, INK, LabelRoom, placeLegend, ringsPath, Steps,
  type ChartNode, type ColorScale, type LegendItem, type PlacedLegend, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { ChartLayout, LegendPosition } from '@borrowdale/charts';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { Added } from './added.js';
import { mapEdges, pathsOf, seamsOf, type MapEdges } from './borders.js';
import { coversOf, type Covered } from './covers.js';
import { DENSITY_TITLE, drawDensity } from './density.js';
import { AS_LARGE, common, drawnSmaller, reachOver, roomFor, sameFrame, type Smaller } from './edge-room.js';
import { edgeAlong, type Edge } from './edge.js';
import { graticule } from './graticule.js';
import { countedCells, drawCells, type Cells } from './hexagons.js';
import { endsOf, nameLines, paintedLines, placeLines, type NameRoom, type PlacedLine } from './line-marks.js';
import { countSeries, markedSeries, paintsRegions, seriesOf } from './map-series.js';
import { checkMap, type CheckedMap } from './map-spec.js';
import { nameMarks, onSmaller, paintedPlaces, placeMarks, type PlaceMark } from './place-marks.js';
import { placePlan } from './plan.js';
import { measured, projectInto, type Projected } from './projection.js';
import { regionLabel } from './region-labels.js';
import { missingItem, paintedMap, paintedShape, titled, type Look, type RegionPaint } from './region-paint.js';
import { squaredDistance, thinned, type Rings } from './rings.js';
import { resized, type Sized } from './sizes.js';
import { sizeItem } from './size-legend.js';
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
// The most work of keeping labels clear of marks, in boxes looked at: a second or so.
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

type MapPaint = ReturnType<typeof paintedMap> & { places: ReturnType<typeof paintedPlaces>; lines: ReturnType<typeof paintedLines> };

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
  const painted: MapPaint = { ...regions, places: paintedPlaces(map, regions.paintOf), lines: paintedLines(map, regions.paintOf) };
  const shown = placedWithLegend(drawing, map, painted, room, added);
  const { projected, frame, cells, marks, lines, around } = shown;
  if (map.globe?.graticule) {
    for (const line of graticule(...map.globe.graticule)) {
      drawPath(drawing, projected, line, SMOOTH, { stroke: GRID, strokeWidth: GRID_WIDTH }, 'graticule');
    }
  }
  // Every name keeps clear of bubbles, spikes and pies. Only the names of places keep clear of dots too: among thousands of
  // dots, a region would find no room for its name.
  const tried = new Steps(MOST_BOXES, 'boxes tried to find room for labels among marks');
  const taken = new LabelRoom(drawing.lineHeight(), (work) => tried.take(work));
  for (const { type, box } of marks) if (type !== 'points') taken.add(box);
  // Names keep clear of the ends of lines too. Those of places do where they can, as a line often ends at their place.
  const ends = new LabelRoom(drawing.lineHeight(), (work) => tried.take(work));
  for (const line of lines) for (const box of endsOf(line)) ends.add(box);
  const [density] = seriesOf(map.series, 'density');
  // Worked out only for what is cut there: it adds places along the edge of the globe.
  let known: Edge | undefined;
  const edge = (): Edge => (known ??= edgeAlong(projected.outline(), frame));
  const clearOfAll: NameRoom = { clear: (box) => taken.clear(box) && ends.clear(box), add: (box) => taken.add(box) };
  const edges = mapEdges(map.regions, map.globe !== undefined);
  const isCovered = cells !== undefined || density !== undefined || lines.length > 0;
  const names = drawRegions(drawing, map, painted.regions, shown, edges, marks.length > 0 || lines.length > 0 ? clearOfAll : undefined, isCovered);
  if (cells) drawCells(drawing, cells, edge());
  else if (density) drawDensity(drawing, map, density, projected, frame, edge());
  // Regions as large as their size lie over the borders.
  if (!shown.landOf) drawBorders(drawing, map, projected, edges, BORDER);
  // What a line says is counted toward the limit on text when it is drawn: naming one that is not would be work that nothing counts.
  const drawnLines = lines.filter(({ draw, drawn }) => draw(drawing, drawn(), edge));
  for (const node of names) drawing.push(node);
  for (const { type, box } of marks) if (type === 'points') taken.add(box);
  for (const { draw, at } of marks) draw(drawing, at);
  nameMarks(drawing, marks, around, taken, paintsRegions(map.series) || isCovered, lines.length > 0 ? ends : undefined);
  // Last, as they have but one place each: clear of all marks and names.
  nameLines(drawing, drawnLines, around, clearOfAll);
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
  /** The hexagons that hold places, whose colours the legend shows, once they are counted. */
  cells: Cells | undefined;
}

/** A map placed with the marks of the places it shows, the lines between places, and the room that the marks and all names have. */
type MarkedMap = PlacedMap & { marks: readonly PlaceMark[]; lines: readonly PlacedLine[]; around: Frame };

// How often a map is placed at most: nearly all stand still from the second or the third time on. The last legend shows what
// is on the map beside it, but could take more room than the map left for it.
const PLACINGS = 10;

/**
 * Draws the legend in `room`, and places the map in what is left. The legend shows how what has no value is drawn where
 * some is to be seen, and how many places hexagons hold, which depends on the room the legend takes. So the map is placed
 * without these first, and again as long as what is seen on it asks for more room. What the legend has been given it keeps:
 * a map that takes it back would go to and fro between two places.
 */
function placedWithLegend(drawing: Drawing, map: CheckedMap, painted: MapPaint, room: Frame, added: Added): MarkedMap & Seen {
  const place = placerOf(map, added);
  let seen: Seen = { missing: false, cells: undefined };
  let legend = mapLegend(drawing, map, painted, room, seen);
  let { rest } = legend;
  for (let placing = 1; ; placing++) {
    const given = rest;
    const shown = placedWithMarks(map, painted, given, place);
    seen = seenOn(map, painted, shown, seen);
    const { position } = legend;
    legend = mapLegend(drawing, map, painted, room, seen, position);
    // Where it moves, with the colours of hexagons once these are counted, the room it had is free again.
    rest = legend.position === position ? common(given, legend.rest) : legend.rest;
    if (placing === PLACINGS || sameFrame(rest, given)) {
      legend.draw();
      return { ...shown, ...seen };
    }
  }
}

/** Places a map in `rest`, and smaller where a mark on it would reach over the edge of that. */
function placedWithMarks(map: CheckedMap, painted: MapPaint, rest: Frame, place: Placer): MarkedMap {
  const large = place(rest, AS_LARGE);
  const marks = placeMarks(painted.places.marks, large.projected);
  const around = large.frame;
  const { lines } = painted.lines;
  if (!reachOver(marks, rest)) return { ...large, marks, lines: placeLines(lines, large.projected), around };
  // Places that are counted, and on a plan the lines between places, can lie anywhere in the frame, also beside its walls.
  const isAnywhere = countSeries(map.series) !== undefined || (!map.globe && lines.length > 0);
  const ground = isAnywhere ? around : large.projected.ground();
  const smaller = roomFor(marks, ground, around, rest);
  const small = place(rest, smaller);
  return { ...small, marks: marks.map((mark) => onSmaller(mark, smaller)), lines: placeLines(lines, small.projected), around };
}

/** What is seen on a map as placed. What was `missing` once stays so: the row it adds could push the last of it out of view. */
function seenOn(map: CheckedMap, painted: MapPaint, { projected, areasOf, marks, lines }: MarkedMap, before: Seen): Seen {
  const cells = map.hexagons && countedCells(map.hexagons, projected);
  const missing = before.missing || marks.some((mark) => mark.missing) || cells?.held.some(({ value }) => value === undefined)
    || painted.regions.some((paint, i) => paint.missing && areasOf(i).length > 0)
    || lines.some((line) => line.missing && line.drawn().length > 0);
  return { missing, cells };
}

/**
 * A map's legend, placed inside `room`. It shows the groups of regions and the series of places and lines, then the sizes, then the
 * colours of the values, then, if something in view is `missing` its value, how that is drawn. Where the spec does not
 * say, it can move from the right to the top, but not back: `before` says where it stood.
 */
function mapLegend(drawing: Drawing, map: CheckedMap, { legend, places, lines }: MapPaint, room: Frame, { cells, missing }: Seen, before?: LegendPosition): PlacedLegend & { position: LegendPosition } {
  const color = cells?.color ?? map.color;
  const itemOfColors = cells?.problem ? standInItem : colorItem;
  const sizes = map.sizes && map.sizes.shown.length > 0 ? map.sizes : undefined;
  const marked = [...places.legend, ...lines.legend];
  // The sizes stand for the one series of places or lines that there is.
  const alone = sizes && legend.length === 0 && marked.length === 1 && markedSeries(map.series).length === 1;
  const named = [...legend, ...(alone ? [] : marked)];
  // The square of two values and the marks of the sizes are as high as several rows, and would take a map its height. On
  // the right the colours beside them have half the width, though, which can be too little. The title that a density has of
  // its own does not count: it gives way.
  const isHigh = sizes !== undefined || seriesOf(map.series, 'bivariate').length > 0;
  const across = room.right - room.left;
  const fitsRight = (): boolean => !color || itemOfColors(drawing, color, across).width <= across / 2;
  const position = map.legend ?? (isHigh && before !== 'top' && fitsRight() ? 'right' : color || named.length > 1 ? 'top' : 'none');
  const inPlace = placeLegend(drawing, room, map.legend, position, (row) => [
    ...named.map((itemOf) => itemOf(drawing, row)),
    ...(sizes ? [sizeItem(drawing, sizes, row)] : []),
    ...(color ? [itemOfColors(drawing, color, row, seriesOf(map.series, 'density').length > 0 ? DENSITY_TITLE : undefined)] : []),
    ...(missing ? [missingItem(drawing)] : []),
  ]);
  return { ...inPlace, position };
}

/**
 * The item of a scale that stands in for the one to come: with its title whole, but never wider than its row. It must not
 * refuse a map, and the one to come can be narrower.
 */
function standInItem(drawing: Drawing, color: ColorScale, row: number): LegendItem {
  const item = colorItem(drawing, { ...color, title: undefined }, Infinity, color.title);
  return { ...item, width: Math.min(item.width, row) };
}

/** Places a map in the room it is given, and as much smaller as said. */
type Placer = (given: Frame, smaller: Smaller) => PlacedMap;

/** Places `map` as often as asked. What it is fitted to is measured the first time only, as it is the same in every room. */
function placerOf({ regions, globe, series, width, height }: CheckedMap, added: Added): Placer {
  let extent: Frame | undefined;
  return (given, smaller) => {
    const large = { left: given.left + MARGIN, top: given.top + MARGIN, right: given.right - MARGIN, bottom: given.bottom - MARGIN };
    assertRoom(large, width, height);
    const padding = !globe || globe.fit.kind === 'areas' ? PADDING * Math.min(large.right - large.left, large.bottom - large.top) : 0;
    const frame = drawnSmaller(large, smaller);
    const room = drawnSmaller({ left: large.left + padding, top: large.top + padding, right: large.right - padding, bottom: large.bottom - padding }, smaller);
    const extentOf = ({ view, fit }: NonNullable<CheckedMap['globe']>): Frame => extent ??= measured(view, fit, added)
      ?? fail('fit', 'leaves nothing to fill the drawing with: it has no width or no height in this projection');
    const projected = globe ? projectInto(globe.view, extentOf(globe), frame, room, added) : placePlan(regions, frame, room, added);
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

/**
 * Draws the regions with their names, and under those that are as large as their size the land and its borders. Where `room`
 * is given, names keep clear of what it holds, and take their own. Where the map `isCovered`, as something is to be drawn
 * over its regions, their names are not drawn but given, on plates, to be drawn over that.
 */
function drawRegions(
  drawing: Drawing, map: CheckedMap, painted: MapPaint['regions'], { projected, order, areasOf, landOf }: PlacedMap, edges: MapEdges,
  room: NameRoom | undefined, isCovered: boolean,
): ChartNode[] {
  const keyOf = (i: number, part: string): SeedKey => [part, map.regions[i]!.id ?? i];
  /** Draws what is to be seen of region `i`, with its name and what it shows as its tooltip. */
  const markRegion = (i: number, nodes: readonly ChartNode[]): void => {
    const { id, name } = map.regions[i]!;
    const [title, { says }] = [name ?? id, painted[i]!];
    if (title !== undefined) drawing.mark(titled(title, says), [...nodes]);
    // One at a time: a region can have more areas than a call takes arguments.
    else for (const node of nodes) drawing.push(node);
  };
  drawSeams(drawing, map, projected, edges, landOf ? () => LAND : (i) => opaqueFill(painted[i]!));
  if (landOf) {
    // The land takes the pointer, so that a region too small to be drawn still has its tooltip.
    map.regions.forEach((_, i) => {
      const land = landOf(i);
      if (land.length > 0) markRegion(i, regionNodes(drawing, land, keyOf(i, 'land'), BLANK));
    });
    drawBorders(drawing, map, projected, edges, {}, PALE);
  }
  // Regions that lie as they do on the map share their borders at most.
  const covers = landOf && map.labels !== 'none' ? coversOf(order.map((i) => areasOf(i).map(({ rings }) => rings))) : undefined;
  const names: ChartNode[] = [];
  const taken: Covered | undefined = room && (() => (box) => !room.clear(box));
  order.forEach((i, nth) => {
    const [region, paint] = [map.regions[i]!, painted[i]!];
    const drawn = areasOf(i);
    if (drawn.length === 0) return;
    const key = keyOf(i, 'region');
    const nodes: ChartNode[] = regionNodes(drawing, drawn, key, paint);
    // It stands apart from its neighbours.
    if (landOf) for (const { rings, k } of drawn) nodes.push(drawing.outline(shapeOf(rings), BORDER, [...key, k, 'outline']));
    const label = { none: undefined, name: region.name ?? region.id, value: paint.value }[map.labels];
    // Inside the region and so clear of every border: in its mark, it shows the region's tooltip too.
    const flat = isCovered ? undefined : paint.flat;
    const written = label === undefined ? undefined : regionLabel(drawing, drawn.map(({ rings }) => rings), label, flat, key, covers?.(nth) ?? taken);
    if (written) {
      (isCovered ? names : nodes).push(...written.nodes);
      room?.add(written.box);
    }
    markRegion(i, nodes);
  });
  return names;
}

/** Draws the borders that the map has: those between two regions, and the coasts. */
function drawBorders(drawing: Drawing, map: CheckedMap, projected: Projected, edges: MapEdges, style: SketchStyle, own?: SketchStyle): void {
  if (map.borders === 'all') for (const line of pathsOf(edges, 'shared')) drawPath(drawing, projected, line, FINE, style, 'border', own);
  if (map.borders !== 'none') for (const line of pathsOf(edges, 'coast')) drawPath(drawing, projected, line, FINE, style, 'coast', own);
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
