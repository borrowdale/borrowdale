import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, toSvgChart, type GeoJson, type MapSpec } from '@borrowdale/geo';
import { excalifont } from '@borrowdale/text';
import { MAPS } from './support/cases.js';
import { fills, lines, reach, reaches, shapes, strokedIn, strokesAcross, titles, withHole } from './support/layout.js';

const INK = '#333';
const BORDER = 0.75;
const LAND = '#dfe8dc';
const bare = { sphere: false, graticule: false } as const;
const flat = { type: 'equirectangular' } as const;
const draw = (extra: object) => layoutMap({ width: 300, height: 200, ...bare, projection: flat, fit: 'map', ...extra } as unknown as MapSpec);
const island = (extra: object = {}) => draw({ map: MAPS.island, ...extra });
const cone = (parallels?: [number, number]) => island({ projection: { type: 'conicEqualArea', parallels } });
const box = (west: number, south: number, east: number, north: number) =>
  [[west, south], [east, south], [east, north], [west, north], [west, south]] as const;
const square = (extra: object, ...ring: Parameters<typeof box>) =>
  ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [box(...ring)] }, ...extra });
// Two squares side by side, a third apart from them.
const squares = { type: 'FeatureCollection', features: [
  square({ id: 'a', properties: { name: 'Ay' } }, 0, 0, 10, 10),
  square({ id: 2, properties: {} }, 10, 0, 20, 10),
  square({ properties: null }, 30, 0, 40, 10),
] } as unknown as GeoJson;
// One region its file cuts in two at the antimeridian.
const cut = { type: 'Feature', properties: { name: 'Both sides' }, geometry: { type: 'MultiPolygon', coordinates: [
  [box(170, -5, 180, 5)], [box(-180, -5, -170, 5)],
] } } as unknown as GeoJson;
/** A ring of `count` positions, almost every edge of it 178° long. */
const zigzag = (count: number) => {
  const up = Array.from({ length: count / 2 }, (_, i) => [i % 2 ? 89 : -89, (100 * i) / count - 60]);
  const down = Array.from({ length: count / 2 }, (_, i) => [i % 2 ? 89 : -89, 61 - (100 * i) / count - 50]);
  return { type: 'Polygon', coordinates: [[...up, ...down, up[0]]] };
};
// Two objects, the second 100° east of the first.
const twoObjects = {
  type: 'Topology',
  objects: { near: { type: 'Polygon', id: 'near', arcs: [[0]] }, far: { type: 'Polygon', id: 'far', arcs: [[1]] } },
  arcs: [box(0, 0, 10, 10), box(100, 0, 110, 10)],
};
/** A flat ring from 89° W to 89° E and back, a degree high, almost every edge of it 178° long. */
const wideBand = (count: number, south: number) => {
  const up = Array.from({ length: count / 2 }, (_, i) => [i % 2 ? 89 : -89, south + i / count]);
  const down = Array.from({ length: count / 2 }, (_, i) => [i % 2 ? 89 : -89, south + 0.95 - (0.9 * i) / count]);
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [[...up, ...down, up[0]]] } };
};
const manyBands = { type: 'FeatureCollection', features: Array.from({ length: 130 }, (_, i) => wideBand(40, -60 + (120 * i) / 130)) };
// Two regions that meet there, one on each side.
const meeting = { type: 'FeatureCollection', features: [square({ id: 'east' }, 170, -5, 180, 5), square({ id: 'west' }, -180, -5, -170, 5)] };
const meetingAlike = { type: 'FeatureCollection', features: [
  square({ id: 'east' }, 170, -5, 180, 5),
  { type: 'Feature', id: 'west', geometry: { type: 'Polygon', coordinates: [[[180, -5], [-170, -5], [-170, 5], [180, 5], [180, -5]]] } },
] };
// Turned so that the antimeridian runs down the middle.
const turned = { ...flat, rotate: [180, 0] };

describe('layoutMap', () => {
  it('names each region in its tooltip, by its name, else its id, and leaves one with neither unnamed', () => {
    expect(titles(draw({ map: squares }))).toEqual(['Ay', '2']);
  });

  it('fills every region, named or not', () => {
    expect(fills(draw({ map: squares }))).toEqual([LAND, LAND, LAND]);
  });

  it('reads names and ids from the properties given', () => {
    const named = { type: 'Feature', id: 'x', properties: { label: 'Long name', code: 'LN' }, geometry: square({}, 0, 0, 9, 9).geometry };

    expect(titles(draw({ map: named, nameKey: 'label' }))).toEqual(['Long name']);
    expect(titles(draw({ map: named, key: 'code' }))).toEqual(['LN']);
  });

  // Two squares share an edge: one line round the pair, one between them and one round the third.
  it.each([
    ['all', 3],
    ['coast', 2],
    ['none', 0],
  ])('draws the borders "%s" in %d lines', (borders, count) => {
    expect(lines(draw({ map: squares, borders }), INK, BORDER)).toHaveLength(count);
  });

  it('draws all borders by default', () => {
    expect(draw({ map: squares })).toEqual(draw({ map: squares, borders: 'all' }));
  });

  // The hairline between two flat fills is closed in their own colour where no border covers it.
  it.each([
    ['all', {}, 0],
    ['coast', {}, 1],
    ['none', {}, 1],
    ['coast', { style: { fillStyle: 'hachure' } }, 0],
  ])('closes the seam of borders "%s" with %j in %d lines', (borders, extra, count) => {
    expect(lines(draw({ map: squares, borders, ...extra }), LAND, 1)).toHaveLength(count);
  });

  // Drawn over a see-through fill, such a line would add up to a darker one: the border that was left out.
  it.each([
    ['none', { color: '#22884480' }, 3],
    ['none', { color: '#2848' }, 3],
    ['none', { color: 'rgba(34, 136, 68, 0.5)' }, 3],
    ['none', { color: 'hsl(140 60% 33% / 50%)' }, 3],
    ['none', { color: 'transparent' }, 3],
    ['coast', { color: '#22884480' }, 5],
    ['none', { style: { fill: '#22884480' } }, 3],
  ])('draws no line over a seam of borders "%s" with %j', (borders, extra, count) => {
    expect(shapes(draw({ map: squares, borders, ...extra }))).toHaveLength(count);
  });

  // A line that only hides the hairline takes nothing else from the style: dashes would show the border left out.
  it('closes a seam with a plain line on a dashed map', () => {
    const dashed = { map: squares, style: { strokeLineDash: [6, 4] } };

    expect(lines(draw({ ...dashed, borders: 'none' }), LAND, 1)).toEqual(lines(draw({ map: squares, borders: 'none' }), LAND, 1));
    expect(lines(draw(dashed), INK, BORDER)[0]!.paths[0]).toMatchObject({ strokeLineDash: [6, 4] });
  });

  it.each([['#228844ff'], ['#228844FF'], ['#284f'], ['#284'], ['rgb(34, 136, 68)'], ['hsl(140 60% 33%)'], ['seagreen']])('closes the seam of land that is %s', (color) => {
    expect(shapes(draw({ map: squares, borders: 'none', color }))).toHaveLength(4);
  });

  it('draws no line where a file cuts a region whose land is see-through', () => {
    expect(shapes(draw({ map: cut, projection: turned, color: '#22884480' }))).toHaveLength(4);
  });

  it('never draws where a file cuts a region at the antimeridian, and closes the seam there', () => {
    const layout = draw({ map: cut, projection: turned });
    const [west, east] = lines(layout, INK, BORDER);
    const seam = lines(layout, LAND, 1);

    // Three sides of each half, open towards the other.
    expect(lines(layout, INK, BORDER)).toHaveLength(2);
    expect(strokesAcross(west!, 150)).toBe(0);
    expect(strokesAcross(east!, 150)).toBe(0);
    // One for each side of the cut, over one another.
    expect(seam).toHaveLength(2);
    expect(reach(seam)[0]).toBeCloseTo(150, 0);
    expect(reach(seam)[2]).toBeCloseTo(150, 0);
  });

  it('draws the border of two regions that meet at the antimeridian once', () => {
    const [between, ...round] = lines(draw({ map: meeting, projection: turned }), INK, BORDER);

    // It wobbles by up to 2.
    expect(reach([between!])[0]).toBeCloseTo(150, -1);
    expect(reach([between!])[2]).toBeCloseTo(150, -1);
    // Three sides of each, open towards the other.
    expect(round).toHaveLength(2);
    expect(strokesAcross(round[0]!, 150)).toBe(0);
    expect(strokesAcross(round[1]!, 150)).toBe(0);
  });

  it('draws that border when both regions write the antimeridian as 180', () => {
    const [between, ...round] = lines(draw({ map: meetingAlike, projection: turned }), INK, BORDER);

    expect(reach([between!])[0]).toBeCloseTo(150, -1);
    expect(reach([between!])[2]).toBeCloseTo(150, -1);
    // One line round the pair, as for any two neighbours.
    expect(round).toHaveLength(1);
  });

  // Rounding would otherwise say apart whether that corner is inside and where the region's edge crosses there.
  it.each([
    ['covers it', { width: 220, height: 120, fit: { west: 50, south: 5, east: 90, north: 25 } }, [[70, -15], [105, 20], [70, 55], [35, 20]], [[10, 10, 210, 110]]],
    ['cuts it off', { width: 220, height: 220, fit: { west: -10, south: -30, east: 10, north: -10 } }, [[-14, -38], [-9, -28], [-20, -23]], [[10, 185.45, 20, 210]]],
  ])('draws a region whose edge runs through the first corner of the box and %s', (_, box, ring, expected) => {
    const map = { type: 'Polygon', coordinates: [[...ring, ring[0]]] };

    expect(reaches(draw({ ...box, map, borders: 'none' }))).toEqual(expected);
  });

  it('draws nothing of an island too small to see', () => {
    const map = { type: 'Polygon', coordinates: [box(0, 0, 0.05, 0.05)] };

    expect(shapes(draw({ map, fit: { west: -30, south: -20, east: 30, north: 20 } }))).toEqual([]);
  });

  it('draws nothing of a region whose rings enclose nothing, and the rest as before', () => {
    const speck = { type: 'Feature', id: 'speck', geometry: { type: 'Polygon', coordinates: [[[5, 5], [5, 5], [6, 5], [5, 5]]] } };
    const withSpeck = { type: 'FeatureCollection', features: [...(squares as { features: readonly object[] }).features, speck] };

    expect(draw({ map: withSpeck })).toEqual(draw({ map: squares }));
  });

  it('draws one region cut in two as one mark', () => {
    expect(titles(draw({ map: cut, projection: turned }))).toEqual(['Both sides']);
  });

  it('leaves a hole open, drawing the region round it as one path', () => {
    expect(withHole(island())).toHaveLength(1);
  });

  it('leaves out a region behind the globe, its tooltip too', () => {
    const globe = draw({ map: squares, projection: { type: 'orthographic', rotate: [145, 0] }, fit: 'sphere' });

    expect(titles(globe)).toEqual([]);
    expect(shapes(globe)).toEqual([]);
  });

  it('keeps the drawing inside its frame when a box cuts the regions', () => {
    const [left, top, right, bottom] = reach(shapes(island({ fit: { west: -4, south: 53, east: 1, north: 56 } })));

    expect(left).toBeGreaterThan(5);
    expect(top).toBeGreaterThan(5);
    expect(right).toBeLessThan(295);
    expect(bottom).toBeLessThan(195);
  });

  it('leaves room between the regions and the frame when they fill the drawing', () => {
    const [left, , right] = reach(lines(draw({ map: squares }), INK, BORDER));

    // The frame runs from 10 to 290, and the regions from 15.4 to 284.6: 3% of its height, 180, further in.
    // A border wobbles by up to 2.
    expect(left).toBeGreaterThan(13);
    expect(right).toBeLessThan(287);
    expect(right - left).toBeGreaterThan(260);
  });

  it('takes its colour from color, and from the style over it', () => {
    expect(new Set(fills(draw({ map: squares, color: '#123456' })))).toEqual(new Set(['#123456']));
    expect(new Set(fills(draw({ map: squares, color: '#123456', style: { fill: '#654321' } })))).toEqual(new Set(['#654321']));
    expect(lines(draw({ map: squares, borders: 'coast', style: { fill: '#654321' } }), '#654321', 1)).toHaveLength(1);
  });

  it('draws a fill style of solid as it draws land without one', () => {
    expect(draw({ map: squares, borders: 'none', style: { fillStyle: 'solid' } })).toEqual(draw({ map: squares, borders: 'none' }));
  });

  it('hatches the land in its colour for a fill style that is not solid', () => {
    const layout = draw({ map: squares, style: { fillStyle: 'hachure' } });

    expect(fills(layout)).toEqual([]);
    expect(strokedIn(layout, LAND)).toHaveLength(3);
  });

  it.each([
    ['the edge of the globe', { sphere: true }],
    ['a graticule', { graticule: true }],
    ['a graticule of its own steps', { graticule: { step: [45, 45] } }],
  ])('adds %s', (_, extra) => {
    expect(shapes(draw({ map: squares, fit: 'sphere', ...extra })).length).toBeGreaterThan(shapes(draw({ map: squares, fit: 'sphere' })).length);
  });

  it('draws the edge of the globe and a line every 10 degrees by default', () => {
    const spec = { width: 300, height: 200, map: squares };

    expect(layoutMap(spec)).toEqual(layoutMap({ ...spec, projection: { type: 'equalEarth' }, fit: 'sphere', borders: 'all', sphere: true, graticule: { step: [10, 10] }, color: LAND }));
  });

  it('fits a conic projection to the map by default, and any other to the globe', () => {
    const conic = { projection: { type: 'conicEqualArea' }, map: MAPS.island };

    expect(draw({ ...conic, fit: undefined })).toEqual(draw({ ...conic, fit: 'map' }));
    expect(island({ fit: undefined })).toEqual(island({ fit: 'sphere' }));
  });

  it('takes the parallels 29.5 and 45.5 by default', () => {
    expect(cone()).toEqual(cone([29.5, 45.5]));
    expect(cone()).not.toEqual(cone([30, 45.5]));
  });

  // Hatched, as a flat fill has no strokes of its own to compare. The first region put in moves the other's place in the list.
  it('keeps the strokes of a region with an id, and those of its border, when another region is added', () => {
    const hatched = { fit: { west: 0, south: 0, east: 40, north: 10 }, style: { fillStyle: 'hachure' } };
    const last = square({ id: 'c' }, 30, 0, 40, 10);
    const alone = shapes(draw({ ...hatched, map: last }));
    const [, second, , secondBorder] = shapes(draw({ ...hatched, map: { type: 'FeatureCollection', features: [square({ id: 'a' }, 0, 0, 10, 10), last] } }));

    expect(alone).toHaveLength(2);
    expect([second, secondBorder]).toEqual(alone);
  });

  // The places added along edges are not positions of the file, and no stroke is drawn of most of them. Without a
  // limit of their own, each of these took over ten seconds, and larger ones more memory than there is.
  it.each([
    ['whose edges are long', zigzag(99_000), undefined],
    ['that is magnified', zigzag(4_000), { west: 0, south: 0, east: 0.001, north: 0.001 }],
    ['of many regions, none of them too much alone', manyBands, { west: 0, south: 0, east: 0.0003, north: 0.0003 }],
  ])('refuses a map %s for the work it takes', (_, map, fit) => {
    expect(() => draw({ map, fit })).toThrow('Drawing too complex (more than 1000000 places along its edges)');
  }, 30_000);

  it.each(['near', 'far'])('draws the object %s of a topology that has two', (object) => {
    expect(titles(draw({ map: twoObjects, object }))).toEqual([object]);
  });

  // A row of squares, wider than it is high, stands on end.
  it('turns the globe by its roll', () => {
    const [left, top, right, bottom] = reach(shapes(draw({ map: squares, projection: { ...flat, rotate: [0, 0, 90] } })));

    expect(bottom - top).toBeGreaterThan(right - left);
  });

  it('shows only what lies in a box across the antimeridian', () => {
    expect(titles(draw({ map: squares, projection: turned, fit: { west: 160, south: -10, east: -160, north: 20 } }))).toEqual([]);
    expect(titles(draw({ map: cut, projection: turned, fit: { west: 160, south: -10, east: -160, north: 20 } }))).toEqual(['Both sides']);
  });

  it('writes the title in the font it is given', () => {
    const font = { ...excalifont, family: 'Other' };

    expect(layoutMap({ width: 300, height: 200, map: squares, title: 'Squares' }, { font }).family).toBe('Other');
  });

  it('writes the title as its accessible name, as a chart does', () => {
    expect(toSvgChart(island({ title: 'An island' }))).toContain('<title>An island</title>');
  });

  it('refuses an unknown option', () => {
    expect(() => layoutMap({ width: 300, height: 200, map: squares }, { fonts: 1 } as object)).toThrow('fonts');
  });
});
