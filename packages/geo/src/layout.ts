// Lays out a map: its legend, its lines of longitude and latitude, the regions, each a mark with its name and what it
// shows, their borders, then the globe's edge. A border two regions share is drawn once, over both: outlined one by
// one, each with its own wobble, neighbours would show white gaps and double lines.
import {
  assertRoom, colorItem, Drawing, drawTitle, fail, finished, GRID, GRID_WIDTH, INK, placeLegend, ringsPath,
  type ChartNode, type PlacedLegend, type SeedKey, type SketchNode,
} from '@borrowdale/charts/internal';
import type { ChartLayout } from '@borrowdale/charts';
import type { Point, Shape, SketchStyle } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { Added } from './added.js';
import { mapEdges, pathsOf, seamsOf } from './borders.js';
import { graticule } from './graticule.js';
import { seriesOf } from './map-series.js';
import { checkMap, type CheckedMap } from './map-spec.js';
import { placePlan } from './plan.js';
import { projectInto, type Projected } from './projection.js';
import { regionLabel, type DrawnArea } from './region-labels.js';
import { MISSING, missingItem, paintedMap, paintedShape, type Look } from './region-paint.js';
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

/** An area as drawn, and its place among all of its region. */
interface Drawn {
  rings: DrawnArea;
  k: number;
}

/** A map placed on the drawing: how it is projected there, and what is to be seen of each region. */
interface PlacedMap {
  projected: Projected;
  /** The areas of a region as drawn. Each region is projected once, however often it is asked for: each time adds places. */
  areasOf: (region: Region) => readonly Drawn[];
}

type MapPaint = ReturnType<typeof paintedMap>;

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
  const painted = paintedMap(map);
  const shown = placedWithLegend(drawing, map, painted, room, added);
  const { projected } = shown;
  if (map.globe?.graticule) {
    for (const line of graticule(...map.globe.graticule)) {
      drawPath(drawing, projected, line, SMOOTH, { stroke: GRID, strokeWidth: GRID_WIDTH }, 'graticule');
    }
  }
  drawRegions(drawing, map, painted.regions, shown);
  if (map.globe?.sphere) {
    projected.outline().forEach((ring, i) => {
      const points = thinned(ring, SMOOTH);
      if (points.length > 2) drawing.push(drawing.outline({ kind: 'polygon', points }, { stroke: INK }, ['sphere', i]));
    });
  }
  return finished(drawing, map);
}

/**
 * Draws the legend in `room`, and places the map in what is left. The legend shows how a region with no value is drawn
 * where one is to be seen, which depends on the room the legend takes. So the map is placed with a legend without
 * that first, and again if the legend with it leaves other room.
 */
function placedWithLegend(drawing: Drawing, map: CheckedMap, painted: MapPaint, room: Frame, added: Added): PlacedMap {
  const plain = mapLegend(drawing, map, painted, room, false);
  const first = placed(map, plain.rest, added);
  const missing = map.regions.some((region, i) => painted.regions[i] === MISSING && first.areasOf(region).length > 0);
  const legend = missing ? mapLegend(drawing, map, painted, room, true) : plain;
  legend.draw();
  const same = (['left', 'top', 'right', 'bottom'] as const).every((side) => legend.rest[side] === plain.rest[side]);
  return same ? first : placed(map, legend.rest, added);
}

/**
 * A map's legend, placed inside `room`. It shows the groups of regions, then the colours of the values, then, if one is
 * `missing`, how a region with no value is drawn.
 */
function mapLegend(drawing: Drawing, map: CheckedMap, { legend }: MapPaint, room: Frame, missing: boolean): PlacedLegend {
  // The square of two values is as high as several rows, and would take a map its height.
  const byDefault = seriesOf(map.series, 'bivariate').length > 0 ? 'right' : map.color || legend.length > 1 ? 'top' : 'none';
  return placeLegend(drawing, room, map.legend, byDefault, (row) => [
    ...legend.map((itemOf) => itemOf(drawing, row)),
    ...(map.color ? [colorItem(drawing, map.color, row)] : []),
    ...(missing ? [missingItem(drawing)] : []),
  ]);
}

function placed({ regions, globe, width, height }: CheckedMap, given: Frame, added: Added): PlacedMap {
  const frame = { left: given.left + MARGIN, top: given.top + MARGIN, right: given.right - MARGIN, bottom: given.bottom - MARGIN };
  assertRoom(frame, width, height);
  const padding = !globe || globe.fit.kind === 'areas' ? PADDING * Math.min(frame.right - frame.left, frame.bottom - frame.top) : 0;
  const room = { left: frame.left + padding, top: frame.top + padding, right: frame.right - padding, bottom: frame.bottom - padding };
  const projected = !globe ? placePlan(regions, room) : projectInto(globe.view, globe.fit, frame, room, added)
    ?? fail('fit', 'leaves nothing to fill the drawing with: it has no width or no height in this projection');
  const known = new Map<Region, readonly Drawn[]>();
  return {
    projected,
    areasOf(region) {
      const drawn = known.get(region) ?? drawnAreas(projected, region);
      known.set(region, drawn);
      return drawn;
    },
  };
}

function drawRegions(drawing: Drawing, map: CheckedMap, painted: MapPaint['regions'], { projected, areasOf }: PlacedMap): void {
  const edges = mapEdges(map.regions, map.globe !== undefined);
  // Two flat fills side by side leave a hairline between them. Where no border covers it, a line in the colour of the
  // first lies under both and shows through it. It crosses no hatching and no text that way. Under see-through fills it
  // would show as a darker line.
  const fillOf = (region: number): string | undefined => {
    const { flat, ground } = painted[region]!;
    const color = flat ?? ground;
    return color !== undefined && opaque(color) ? color : undefined;
  };
  for (const { fill, line } of seamsOf(edges, map.borders === 'all' ? ['hidden'] : ['hidden', 'shared'], fillOf)) {
    const seam: SketchStyle = { stroke: fill, strokeWidth: 1, roughness: 0, strokeLineDash: undefined };
    drawPath(drawing, projected, line, FINE, seam, 'seam', seam);
  }
  map.regions.forEach((region, i) => {
    const paint = painted[i]!;
    const drawn = areasOf(region);
    if (drawn.length === 0) return;
    const key = ['region', region.id ?? i];
    const nodes: ChartNode[] = regionNodes(drawing, drawn, key, paint);
    const title = region.name ?? region.id;
    const label = { none: undefined, name: title, value: paint.value }[map.labels];
    // Inside the region and so clear of every border: in its mark, it shows the region's tooltip too.
    if (label !== undefined) nodes.push(...regionLabel(drawing, drawn.map(({ rings }) => rings), label, paint.flat, key));
    if (title !== undefined) drawing.mark(paint.says === undefined ? title : `${title}: ${paint.says}`, nodes);
    // One at a time: a region can have more areas than a call takes arguments.
    else for (const node of nodes) drawing.push(node);
  });
  const ink: SketchStyle = { stroke: INK, strokeWidth: BORDER_WIDTH };
  if (map.borders === 'all') for (const line of pathsOf(edges, 'shared')) drawPath(drawing, projected, line, FINE, ink, 'border');
  if (map.borders !== 'none') for (const line of pathsOf(edges, 'coast')) drawPath(drawing, projected, line, FINE, ink, 'coast');
}

/** Whether a colour hides what lies under it. One written with an alpha is taken not to, unless it is a full hex one. */
function opaque(color: string): boolean {
  if (color.startsWith('#')) return color.length === 4 || color.length === 7 || /^#(?:.{3}f|.{6}ff)$/i.test(color);
  if (color.endsWith(')')) return color.slice(color.indexOf('(') + 1, -1).split(/[\s,/]+/).filter((part) => part !== '').length < 4;
  return !/^(?:none|transparent)$/i.test(color);
}

/** A region's areas as drawn, each with its place among them all: none where it is out of view, or too small to draw. */
function drawnAreas(projected: Projected, { areas }: Region): Drawn[] {
  return areas.flatMap((area, k) => {
    const rings = projected.area(area).map((ring) => thinned(ring, FINE)).filter((ring) => ring.length > 2);
    return rings.length === 0 ? [] : [{ rings, k }];
  });
}

function regionNodes(drawing: Drawing, areas: readonly Drawn[], region: SeedKey, look: Look): SketchNode[] {
  return areas.flatMap(({ rings, k }) => {
    const key = [...region, k];
    // A path leaves the holes open where rings lie inside one another, but costs far more than a polygon.
    const shape: Shape = rings.length === 1 ? { kind: 'polygon', points: rings[0]! } : { kind: 'path', d: ringsPath(rings) };
    return paintedShape(drawing, shape, look, key);
  });
}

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
