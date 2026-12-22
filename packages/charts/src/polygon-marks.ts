// Drawing a series of free polygons, each hatched in the series' colour with its holes left open.
import type { Point } from '@borrowdale/core';
import type { PlacedOnXY, XYContext } from './cartesian.js';
import { ringsPath } from './curves.js';
import { hatched, type Paint } from './palette.js';
import type { SeriesOf } from './validate.js';

type Polygon = Extract<SeriesOf<'cartesian'>, { type: 'polygon' }>;

export function drawPolygons({ drawing, x, y }: XYContext, { entry }: PlacedOnXY<Polygon>, paint: Paint): void {
  entry.data.forEach(({ name, rings }, i) => {
    const placed = rings.map((ring) => ring.map(([px, py]): Point => [x.scale.at(px), y.scale.at(py)]));
    const shape = placed.length === 1 ? { kind: 'polygon', points: placed[0]! } as const : { kind: 'path', d: ringsPath(placed) } as const;
    drawing.mark(name === undefined ? entry.name : `${entry.name}: ${name}`, [drawing.shape(shape, hatched(paint), [entry.name, i], entry.style)]);
  });
}
