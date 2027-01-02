// A chart in space: a box on a square floor, drawn in a parallel projection, so that equal heights are equal on the
// page wherever they stand. Only + − × ÷, sqrt and the portable functions of core are used, so every engine draws it
// the same.
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import type { CheckedLinearAxis } from './check-axis.js';
import type { ColorScale } from './color-scale.js';
import type { Drawing } from './drawing.js';
import { fieldPlaces, fieldValues } from './field-series.js';
import { assertRoom, type Rect } from './frame.js';
import { RADIANS } from './geometry.js';
import type { Paint } from './palette.js';
import { emptyExtent, rangeOf } from './scale.js';
import { claimsOf, drawAxes, drawRules, measureAxes, titlesMeet, type Claim, type SpaceAxisKey, type SpaceGuides } from './space-axes.js';
import { heightAxisOf, type CheckedSpaceChart, type CheckedView } from './space-series.js';
import { drawFloor, drawSurface } from './surface-marks.js';

/** A place in the box: how far along x and y on its floor, as shares of the floor's sides, and how far up, as a share of its height. */
export type Place = readonly [x: number, y: number, z: number];

/** How the box is seen. */
export interface Projection {
  /** Where a place lies on the page, right of and below the middle of the floor, in sides of the floor. */
  at: (place: Place) => Point;
  /** How much farther from the viewer one side of the floor leads, along x and along y. */
  away: { x: number; y: number };
}

export function projectionOf({ azimuth, elevation, boxHeight }: CheckedView): Projection {
  const [turned, raised] = [azimuth * RADIANS, elevation * RADIANS];
  const away = { x: leadOf(sin(turned)), y: leadOf(cos(turned)) };
  const [height, depth] = [boxHeight * cos(raised), sin(raised)];
  return {
    away,
    at: ([x, y, z]) => {
      const [u, v] = [x - 0.5, y - 0.5];
      return [u * away.y - v * away.x, -(z * height + (u * away.x + v * away.y) * depth)];
    },
  };
}

/** A lead away from the viewer, which seen straight on is 0 and not the rounding error that sin and cos leave there. */
const leadOf = (lead: number): number => (Math.abs(lead) < 1e-9 ? 0 : lead);

/** The box on the page, with the values its axes show. */
export interface PlacedBox {
  projection: Projection;
  /** Where on the page a point lies that a projection gives. */
  onPage: (at: Point) => Point;
  /** Where on the page a place in the box lies. */
  page: (place: Place) => Point;
  guides: SpaceGuides;
}

/** What a series in the box is drawn with. */
export interface SpaceContext extends PlacedBox {
  drawing: Drawing;
  color: ColorScale | undefined;
}

// How often `largest` halves what lies between a size that fits and one too large: 40 times leave less than a trillionth of it.
const HALVINGS = 40;
// The most times that the axes are measured again where their titles meet. Once has been enough in every chart tried. After the
// last time the chart is drawn as it was measured then, even if they still do.
const MOST_AGAIN = 5;

/** Lays out the box, its axes and its surface into `rect`. */
export function layoutSpace(drawing: Drawing, chart: CheckedSpaceChart, rect: Rect, paint: Paint): void {
  const box = placeBox(drawing, chart, rect);
  drawRules(drawing, box);
  const context: SpaceContext = { ...box, drawing, color: chart.color };
  const [surface] = chart.series;
  drawFloor(context, surface, paint);
  drawSurface(context, surface, paint);
  drawAxes(drawing, box);
}

/** The largest box for which there is room in `rect` with its labels and titles, in the middle of it. */
function placeBox(drawing: Drawing, chart: CheckedSpaceChart, rect: Rect): PlacedBox {
  const projection = projectionOf(chart.view);
  const axes = { x: chart.x, y: chart.y, z: heightAxisOf(chart) };
  const extents = extentsOf(chart, axes);
  const corners = [0, 1].flatMap((x) => [0, 1].flatMap((y) => [0, 1].map((z): Claim => ({ at: projection.at([x, y, z]), left: 0, right: 0, up: 0, down: 0 }))));
  const fit = (claims: readonly Claim[]): Fitted => {
    const fitted = largest([...corners, ...claims], rect);
    // Checked before the titles are measured for this size: one of them would fail first, though it is the labels that
    // leave no room.
    assertRoom({ left: 0, top: 0, right: fitted.side, bottom: fitted.side }, chart.width, chart.height);
    return fitted;
  };
  const measure = (side: number): SpaceGuides => measureAxes(drawing, projection, axes, extents, side, rect.right - rect.left);
  // The ticks an axis has depend on its length, and its length on the room that their labels leave. So the axes are
  // measured again at the size that the first labels leave, and what is drawn is fitted once more, with the second ones.
  const first = measure(fit([]).side);
  let guides = measure(fit(claimsOf(first)).side);
  let fitted = fit(claimsOf(guides));
  // That can be smaller than what was measured, and a title that ran along its axis then longer than the axis. Where the titles
  // of x and y lie on each other for it, the axes are measured once more, for the size they have come to.
  for (let again = 0; again < MOST_AGAIN && titlesMeet(guides, fitted.side); again++) {
    guides = measure(fitted.side);
    fitted = fit(claimsOf(guides));
  }
  const { side: drawn, middle } = fitted;
  const onPage = ([x, y]: Point): Point => [middle[0] + drawn * x, middle[1] + drawn * y];
  return { projection, guides, onPage, page: (place) => onPage(projection.at(place)) };
}

/** A size of the box: the side of its floor in units, and where the floor's middle is. */
interface Fitted {
  side: number;
  middle: Point;
}

/** The largest size at which everything in `claims` lies in `rect`. */
function largest(claims: readonly Claim[], rect: Rect): Fitted {
  const reached = (side: number): Rect => claims.reduce((all, { at: [x, y], left, right, up, down }) => ({
    left: Math.min(all.left, side * x - left),
    top: Math.min(all.top, side * y - up),
    right: Math.max(all.right, side * x + right),
    bottom: Math.max(all.bottom, side * y + down),
  }), { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
  const [width, height] = [rect.right - rect.left, rect.bottom - rect.top];
  // The box is at least as wide on the page as a side of its floor.
  let [fits, tooLarge] = [0, 2 * width];
  for (let i = 0; i < HALVINGS; i++) {
    const side = (fits + tooLarge) / 2;
    const { left, top, right, bottom } = reached(side);
    if (right - left <= width && bottom - top <= height) fits = side;
    else tooLarge = side;
  }
  const { left, top, right, bottom } = reached(fits);
  return { side: fits, middle: [(rect.left + rect.right - left - right) / 2, (rect.top + rect.bottom - top - bottom) / 2] };
}

/** The least and the greatest value each axis has to show. */
function extentsOf({ series: [{ field }] }: CheckedSpaceChart, { x, y, z }: Record<SpaceAxisKey, CheckedLinearAxis>): Record<SpaceAxisKey, [number, number]> {
  const places = fieldPlaces(field);
  return { x: endsOf(places.map(([at]) => at), x), y: endsOf(places.map(([, at]) => at), y), z: endsOf(fieldValues(field), z) };
}

function endsOf(values: readonly number[], axis: CheckedLinearAxis): [number, number] {
  return values.length === 0 ? emptyExtent(axis) : rangeOf(values);
}
