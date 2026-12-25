import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type MapSpec } from '@borrowdale/geo';
import { MAPS } from './support/cases.js';

const mapWith = (extra: object): MapSpec => ({ width: 300, height: 200, map: MAPS.island!, ...extra }) as MapSpec;
// A box from 170° W to 170° E and 80° S to 80° N, with corners on the way: one edge of 340° would be read as
// 20° across the antimeridian.
const HALF_AND_MORE = [[-170, -80], [0, -80], [170, -80], [170, 80], [0, 80], [-170, 80], [-170, -80]];
const SMALL = [[0, 0], [10, 0], [10, 10], [0, 0]];
const LARGE = [[60, 0], [80, 0], [80, 20], [60, 0]];
const feature = (...rings: number[][][]) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: rings } });
const drawing = (extra: object) => () => layoutMap(mapWith(extra));

describe('a map spec', () => {
  it.each([
    ['an unknown key', { axes: {} }, 'unknown key "axes"'],
    ['a legend with nothing to show', { legend: 'top' }, 'legend needs series: a map without any has nothing for it to show'],
    ['no map', { map: undefined }, 'map is missing'],
    ['an unknown projection', { projection: { type: 'gnomonic' } }, 'projection.type must be one of equalEarth, naturalEarth, equirectangular, mercator, orthographic, azimuthalEqualArea, conicEqualArea, got "gnomonic"'],
    ['a projection with an unknown key', { projection: { type: 'mercator', scale: 2 } }, 'projection has an unknown key, "scale"'],
    ['a turn of one number', { projection: { type: 'mercator', rotate: [10] } }, 'projection.rotate must be a [longitude, latitude] or [longitude, latitude, roll] array, got [10]'],
    ['a turn of four numbers', { projection: { type: 'mercator', rotate: [1, 2, 3, 4] } }, 'projection.rotate must be a [longitude, latitude] or [longitude, latitude, roll] array, got [1, 2, 3, 4]'],
    ['a turn without a longitude', { projection: { type: 'mercator', rotate: [undefined, 2] } }, 'projection.rotate[0] must be a number from -180 to 180, got undefined'],
    ['a turn without a latitude', { projection: { type: 'mercator', rotate: [1, undefined] } }, 'projection.rotate[1] must be a number from -180 to 180, got undefined'],
    ['a turn past half way', { projection: { type: 'mercator', rotate: [181, 0] } }, 'projection.rotate[0] must be a number from -180 to 180, got 181'],
    ['a roll past half way', { projection: { type: 'mercator', rotate: [0, 0, -181] } }, 'projection.rotate[2] must be a number from -180 to 180, got -181'],
    ['parallels without a cone', { projection: { type: 'mercator', parallels: [10, 20] } }, 'projection.parallels is only for a conicEqualArea projection, not mercator'],
    ['a parallel at a pole', { projection: { type: 'conicEqualArea', parallels: [10, 90] } }, 'projection.parallels[1] must be a number from -89 to 89, got 90'],
    ['parallels either side of the equator', { projection: { type: 'conicEqualArea', parallels: [-20, 20.5] } }, 'projection.parallels must add up to at least 1 degree north or south, got [-20, 20.5], which makes no cone: use equalEarth there'],
    ['an unknown fit', { fit: 'world' }, 'fit must be sphere, map or a box, got "world"'],
    ['a fit that is a list', { fit: ['map'] }, 'fit must be sphere, map or a box, got ["map"]'],
    ['a box with an unknown key', { fit: { west: 0, south: 0, east: 1, north: 1, top: 2 } }, 'fit has an unknown key, "top"'],
    ['a box with no side', { fit: { west: 0, south: 0, east: 1 } }, 'fit.north is missing'],
    ['a box with no width', { fit: { west: 5, south: 0, east: 5, north: 1 } }, 'fit has no width: west and east are both 5'],
    ['a box with no height', { fit: { west: 0, south: 5, east: 1, north: 5 } }, 'fit.north must be greater than south (5), got 5'],
    ['a fit to regions behind the globe', { fit: 'map', projection: { type: 'orthographic', rotate: [-178, 55] } }, 'fit leaves nothing to fill the drawing with: it has no width or no height in this projection'],
    ['two areas in one Polygon', { map: { type: 'FeatureCollection', features: [feature(SMALL), feature(SMALL, LARGE)] } }, 'map.features[1] has holes that do not fit into its area: a Polygon holds one area, and a MultiPolygon several'],
    ['a region of more than half the globe', { map: { type: 'FeatureCollection', features: [feature(SMALL), feature(HALF_AND_MORE)] } }, 'map.features[1] has an area of more than half the globe'],
    ['a box past a pole', { fit: { west: 0, south: -91, east: 1, north: 5 } }, 'fit.south must be a number from -90 to 90, got -91'],
    ['unknown borders', { borders: 'inner' }, 'borders must be one of all, coast, none, got "inner"'],
    ['a graticule that is a number', { graticule: 10 }, 'graticule must be true, false or an object with a step, got 10'],
    ['a graticule that is a list', { graticule: [10, 10] }, 'graticule must be true, false or an object with a step, got [10, 10]'],
    ['a graticule of one step', { graticule: { step: [10] } }, 'graticule.step must be a [longitude, latitude] array, got [10]'],
    ['too fine a graticule', { graticule: { step: [0.5, 10] } }, 'graticule.step[0] must be a number from 1 to 90, got 0.5'],
    ['too coarse a graticule', { graticule: { step: [10, 91] } }, 'graticule.step[1] must be a number from 1 to 90, got 91'],
    ['a sphere that is a string', { sphere: 'yes' }, 'sphere must be true or false, got "yes"'],
    ['a colour that is none', { color: '#12' }, 'color must be'],
    ['too long a key', { key: 'k'.repeat(101) }, 'key must be a string of at most 100 characters'],
    ['no room', { width: 10, height: 10 }, 'a 10 × 10 chart leaves no room for the plot'],
    ['a mistake in the sphere before one in the graticule', { graticule: 10, sphere: 'yes' }, 'sphere must be true or false'],
    ['a mistake in the graticule before one in the borders', { borders: 'some', graticule: 10 }, 'graticule must be true, false or an object'],
    ['a mistake in the borders before one in the colour', { color: 5, borders: 'some' }, 'borders must be one of'],
  ])('refuses %s', (_, extra, problem) => {
    expect(drawing(extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each([
    ['a whole turn either way', { projection: { type: 'orthographic', rotate: [180, -180, 180] } }],
    ['the parallels nearest the poles', { projection: { type: 'conicEqualArea', parallels: [89, 88] } }],
    ['the flattest cone', { projection: { type: 'conicEqualArea', parallels: [-20, 21] } }],
    ['the finest graticule', { graticule: { step: [1, 1] }, fit: { west: -5, south: 52, east: 0, north: 56 } }],
    ['the coarsest graticule', { graticule: { step: [90, 90] } }],
    ['no legend, said of a map with nothing to show in one', { legend: 'none' }],
    ['a roll left undefined', { projection: { type: 'mercator', rotate: [10, 20, undefined] } }],
    ['a box across the antimeridian', { fit: { west: 170, south: 40, east: -170, north: 60 } }],
  ])('takes %s', (_, extra) => {
    expect(drawing(extra)).not.toThrow();
  });

  // The key is read, and only then found to be missing from the map.
  it('takes a key of 100 characters', () => {
    expect(drawing({ key: 'k'.repeat(100) })).toThrow('has no region whose property');
  });

  it('refuses an area of more than half the globe, and says where it is', () => {
    expect(drawing({ map: { type: 'Feature', geometry: { type: 'Polygon', coordinates: [HALF_AND_MORE] } } }))
      .toThrow('Invalid chart: map has an area of more than half the globe, which cannot be told from the rest of it: draw the sea with sphere');
  });
});
