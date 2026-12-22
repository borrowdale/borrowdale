// The marks of the statistical series: how far each kind of glyph reaches, and how it is drawn.
import type { Point } from '@borrowdale/core';
import type { PlacedOnXY, XYContext } from '../cartesian.js';
import { CENTRED, START, type Drawing, type SeedKey } from '../drawing.js';
import { POINT_SIZE, solid } from '../marks.js';
import { countDensity, hatched, roleFill, roleStroke, type Paint } from '../palette.js';
import { fail } from '../read.js';
import { formatAxisValue } from '../scale.js';
import { markerNode } from '../symbols.js';
import type { ChartNode } from '../types.js';
import type { SeriesOf } from '../validate.js';
import { labelOf, type Glyph, type LineGlyph, type PolygonGlyph } from './geometry.js';
import { placeSwarm } from './swarm.js';

/** The series drawn as glyphs, worked out from their data once it is read. */
export type ComputedSeries = Extract<SeriesOf<'cartesian'>, { marks: unknown }>;
type Distribution = Extract<ComputedSeries, { type: 'distribution' }>;

/** What a glyph is drawn in, and with. */
interface GlyphContext extends XYContext {
  entry: ComputedSeries;
  paint: Paint;
  key: SeedKey;
}

interface GlyphMark<G extends Glyph> {
  /**
   * How far it reaches past its point: value text half its extent, a row half its height and a dot half
   * its size. A line or polygon ends at its points, and a data label is moved inside the plot instead.
   */
  reach: (glyph: G, drawing: Drawing) => number;
  /** `first` is the first of its points on screen, the only one of a text or a dot. */
  draw: (context: GlyphContext, glyph: G, first: Point, points: Point[]) => ChartNode;
}

const none = (): number => 0;

/** Each kind of glyph. A new kind fails to compile until it has an entry. */
const GLYPHS: { [K in Glyph['kind']]: GlyphMark<Extract<Glyph, { kind: K }>> } = {
  valueText: {
    reach: ({ label }, drawing) => {
      const { left, right, up, down } = drawing.extent(label, CENTRED);
      return Math.max(left, right, up, down);
    },
    draw: ({ drawing }, { label }, [x, y]) => drawing.textMark(label, { ...CENTRED, x, y }),
  },
  dataLabel: {
    reach: none,
    draw: ({ drawing, plot, entry }, { label }, [x, y]) => drawing.label(label, x, y, plot, entry.path),
  },
  row: {
    reach: ({ label }, drawing) => {
      const { up, down } = drawing.extent(label, START);
      return Math.max(up, down);
    },
    // A stem-and-leaf display is a table: its lines run down from the top of the plot, a line
    // apart, whatever the y axis spans. A row's point is [0, -line], its line from the top.
    draw: ({ drawing, plot, entry }, { label, points }) => {
      const line = drawing.lineHeight();
      const row = -points[0]![1];
      if (drawing.width(label) > plot.right - plot.left) fail(entry.path, 'has a row of text wider than the plot');
      if (plot.top + (row + 1) * line > plot.bottom) fail(entry.path, 'has more rows of text than the plot is tall enough for');
      return drawing.textMark(label, { ...START, x: plot.left, y: plot.top + (row + 0.5) * line });
    },
  },
  dot: {
    reach: ({ size }) => size / 2,
    draw: ({ drawing, entry, paint, key }, { symbol, size }, first) =>
      markerNode(drawing, symbol, first, size, solid(paint.color), key, entry.style),
  },
  line: {
    reach: none,
    draw: (context, glyph, first, points) => lonePoint(context, first, points) ?? outlined(context, glyph, points),
  },
  // Filled, or outlined when hollow. A count cell's density says what it holds, so it is drawn over the
  // series' own style too.
  polygon: {
    reach: none,
    draw: (context, glyph, first, points) => {
      const lone = lonePoint(context, first, points);
      if (lone) return lone;
      if (glyph.hollow) return outlined(context, glyph, [...points, first]);
      const { drawing, entry, paint, key } = context;
      const shape = { kind: 'polygon' as const, points };
      if (glyph.role !== 'count') return drawing.shape(shape, roleFill(glyph.role, paint), key, entry.style);
      const density = countDensity(glyph.weight);
      return drawing.shape(shape, { ...hatched(paint), ...density }, key, { ...entry.style, ...density });
    },
  },
};

// A line or polygon of one point is drawn as a dot, which neither could show.
function lonePoint({ drawing, entry, paint, key }: GlyphContext, first: Point, points: Point[]): ChartNode | undefined {
  return points.length === 1 ? markerNode(drawing, 'circle', first, POINT_SIZE, solid(paint.color), key, entry.style) : undefined;
}

function outlined({ drawing, entry, paint, key }: GlyphContext, { role }: LineGlyph | PolygonGlyph, points: Point[]): ChartNode {
  return drawing.outline({ kind: 'linearPath', points }, roleStroke(role, paint), key, entry.style);
}

// One cast: the entry for `glyph.kind` takes exactly that glyph, which TypeScript cannot follow through
// a lookup by a union key.
function glyphMark<G extends Glyph>(glyph: G): GlyphMark<G> {
  return GLYPHS[glyph.kind] as unknown as GlyphMark<G>;
}

/** How far the glyphs of a series reach past their points. */
export function glyphsReach({ marks }: ComputedSeries, drawing: Drawing): number {
  return marks.reduce((max, glyph) => Math.max(max, glyphMark(glyph).reach(glyph, drawing)), 0);
}

export function drawGlyphs(context: XYContext, { entry }: PlacedOnXY<ComputedSeries>, paint: Paint): void {
  drawGlyphsAt(context, entry, paint, screenPoints(context, entry));
}

/** A distribution's glyphs, a swarm's dots first moved aside until they clear one another. */
export function drawDistribution(context: XYContext, { entry }: PlacedOnXY<Distribution>, paint: Paint): void {
  const screen = screenPoints(context, entry);
  if (entry.swarm) placeSwarm(entry.path, entry.marks, screen, context.plot, entry.swarm.mirrored);
  drawGlyphsAt(context, entry, paint, screen);
}

// Each glyph's points on screen, before any dot is moved aside.
function screenPoints({ x, y }: XYContext, { marks }: ComputedSeries): Point[][] {
  return marks.map((glyph) => glyph.points.map(([u, v]): Point => [x.scale.at(u), y.scale.at(v)]));
}

function drawGlyphsAt(context: XYContext, entry: ComputedSeries, paint: Paint, screen: Point[][]): void {
  entry.marks.forEach((glyph, i) => {
    const points = screen[i]!;
    const node = glyphMark(glyph).draw({ ...context, entry, paint, key: [entry.name, glyph.kind, i] }, glyph, points[0]!, points);
    const { axis } = glyph.along === 'x' ? context.x : context.y;
    context.drawing.mark(`${entry.name}, ${labelOf(glyph, (value) => formatAxisValue(value, axis))}`, [node]);
  });
}
