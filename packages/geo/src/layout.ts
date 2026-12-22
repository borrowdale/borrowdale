// Lays out a map: its lines of longitude and latitude, the regions, each a mark with its name, their borders,
// then the globe's edge. A border two regions share is drawn once, over both: outlined one by one, each with
// its own wobble, neighbours would show white gaps and double lines.
import { assertRoom, Drawing, drawTitle, fail, finished, GRID, GRID_WIDTH, INK, ringsPath, type SketchNode } from '@borrowdale/charts/internal';
import type { ChartLayout } from '@borrowdale/charts';
import type { Point, SketchStyle } from '@borrowdale/core';
import { ownOptions } from '@borrowdale/core/internal';
import { excalifont } from '@borrowdale/text';
import { Added } from './added.js';
import { bordersOf } from './borders.js';
import { graticule } from './graticule.js';
import { checkMap, type CheckedMap } from './map-spec.js';
import { projectInto, type Projected } from './projection.js';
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
  const frame = { left: room.left + MARGIN, top: room.top + MARGIN, right: room.right - MARGIN, bottom: room.bottom - MARGIN };
  assertRoom(frame, map.width, map.height);
  const projected = placed(map, frame, added);
  if (map.graticule) {
    for (const line of graticule(...map.graticule)) {
      drawPath(drawing, projected, line, SMOOTH, { stroke: GRID, strokeWidth: GRID_WIDTH }, 'graticule');
    }
  }
  drawLand(drawing, map, projected);
  if (map.sphere) {
    projected.outline().forEach((ring, i) => {
      const points = thinned(ring, SMOOTH);
      if (points.length > 2) drawing.push(drawing.outline({ kind: 'polygon', points }, { stroke: INK }, ['sphere', i]));
    });
  }
  return finished(drawing, map);
}

function placed(map: CheckedMap, frame: Frame, added: Added): Projected {
  const padding = map.fit.kind === 'areas' ? PADDING * Math.min(frame.right - frame.left, frame.bottom - frame.top) : 0;
  const room = { left: frame.left + padding, top: frame.top + padding, right: frame.right - padding, bottom: frame.bottom - padding };
  return projectInto(map.view, map.fit, frame, room, added)
    ?? fail('fit', 'leaves nothing to fill the drawing with: it has no width or no height in this projection');
}

function drawLand(drawing: Drawing, map: CheckedMap, projected: Projected): void {
  const { coast, shared, hidden } = bordersOf(map.regions);
  // Hatching shows the wobble of the style; a flat fill has none, so that it ends where its border runs.
  const hatched = map.style.fillStyle !== undefined && map.style.fillStyle !== 'solid';
  const fill: SketchStyle = { fill: map.land, fillStyle: 'solid', stroke: 'none' };
  const own: SketchStyle = hatched ? { stroke: 'none' } : { stroke: 'none', roughness: 0 };
  map.regions.forEach((region, i) => {
    const nodes = regionNodes(drawing, projected, region, i, fill, own);
    const title = region.name ?? region.id;
    if (nodes.length === 0) return;
    if (title !== undefined) drawing.mark(title, nodes);
    // One at a time: a region can have more areas than a call takes arguments.
    else for (const node of nodes) drawing.push(node);
  });
  // Two flat fills side by side leave a hairline between them, which a line in their own colour closes
  // wherever no border is drawn over it. Over see-through fills it would show as a darker line instead.
  const land = map.style.fill ?? map.land;
  if (!hatched && opaque(land)) {
    const seam: SketchStyle = { stroke: land, strokeWidth: 1, roughness: 0, strokeLineDash: undefined };
    for (const line of map.borders === 'all' ? hidden : [...hidden, ...shared]) drawPath(drawing, projected, line, FINE, seam, 'seam', seam);
  }
  const ink: SketchStyle = { stroke: INK, strokeWidth: BORDER_WIDTH };
  if (map.borders === 'all') for (const line of shared) drawPath(drawing, projected, line, FINE, ink, 'border');
  if (map.borders !== 'none') for (const line of coast) drawPath(drawing, projected, line, FINE, ink, 'coast');
}

/** Whether a colour hides what lies under it. One written with an alpha is taken not to, unless it is a full hex one. */
function opaque(color: string): boolean {
  if (color.startsWith('#')) return color.length === 4 || color.length === 7 || /^#(?:.{3}f|.{6}ff)$/i.test(color);
  if (color.endsWith(')')) return color.slice(color.indexOf('(') + 1, -1).split(/[\s,/]+/).filter((part) => part !== '').length < 4;
  return !/^(?:none|transparent)$/i.test(color);
}

/** A region's areas as drawn: none where it is out of view, or too small to draw. */
function regionNodes(
  drawing: Drawing, projected: Projected, { id, areas }: Region, index: number, style: SketchStyle, own: SketchStyle,
): SketchNode[] {
  return areas.flatMap((area, k) => {
    const rings = projected.area(area).map((ring) => thinned(ring, FINE)).filter((ring) => ring.length > 2);
    if (rings.length === 0) return [];
    const key = ['region', id ?? index, k];
    // A path leaves the holes open where rings lie inside one another, but costs far more than a polygon.
    return [drawing.shape(rings.length === 1 ? { kind: 'polygon', points: rings[0]! } : { kind: 'path', d: ringsPath(rings) }, style, key, own)];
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
