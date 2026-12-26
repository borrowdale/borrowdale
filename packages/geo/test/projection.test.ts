import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import type { Point } from '@borrowdale/core';
import { Added } from '../src/added.js';
import { measured, projectInto, type Fit, type Projected, type View } from '../src/projection.js';
import type { ProjectionType } from '../src/projections.js';
import { RADIANS } from '../src/math.js';
import { resample } from '../src/resample.js';
import type { Area, Frame, LonLat, Path } from '../src/shapes.js';
import { wound } from '../src/winding.js';

// Where a comment does not say otherwise, the points, lengths and areas here are those d3-geo 3.1.2 draws, by
// its projection of the same kind and fitExtent, given the places that `straightened` adds.

type Turn = View['rotate'];
type Lines = readonly (readonly Point[])[];

const FRAME: Frame = { left: 0, top: 0, right: 960, bottom: 500 };
const SPHERE: Fit = { kind: 'sphere' };
const view = (type: ProjectionType, rotate: Turn = [0, 0, 0], parallels: View['parallels'] = [30, 60]): View => ({ type, rotate, parallels });
/** What is fitted, drawn into a frame: all that is fitted here has a size, but where a test says otherwise. */
const drawInto = (from: View, fit: Fit, frame: Frame, room = frame): Projected => projectInto(from, measured(from, fit, new Added())!, frame, room, new Added());
const globe = (type: ProjectionType, rotate?: Turn): Projected => drawInto(view(type, rotate), SPHERE, FRAME);
/** An area as a map has it, its rings turned. */
const turned = (...area: LonLat[][]): Area => wound(area, new Added()) as Area;

const close = (points: readonly (Point | undefined)[], digits = 9): unknown[] =>
  points.map((point) => point?.map((value) => expect.closeTo(value, digits) as unknown));
const drawnAt = (projected: Projected, places: readonly LonLat[]): (Point | undefined)[] => places.map((place) => projected.at(place));
const drawnAreas = (projected: Projected, areas: readonly Area[]): Lines => areas.flatMap((area) => projected.area(area));
const corners = (lines: Lines): number[] => lines.map((line) => line.length);
/** The area of the rings, those that run the other way taken off. */
const areaOf = (rings: Lines): number => rings.reduce((sum, ring) => sum + ringArea(ring), 0);
const ringArea = (ring: readonly Point[]): number =>
  ring.reduce((sum, [x, y], i) => {
    const [x0, y0] = ring[(i || ring.length) - 1]!;
    return sum + (x0 * y - x * y0) / 2;
  }, 0);
const apart = ([x0, y0]: Point, [x1, y1]: Point): number => Math.sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0));
const lengthOf = (lines: Lines): number =>
  lines.reduce((sum, line) => sum + line.slice(1).reduce((length, point, i) => length + apart(line[i]!, point), 0), 0);
const sidesOf = (ring: readonly Point[]): number[] => ring.map((point, i) => apart(point, ring[(i + 1) % ring.length]!));
const extent = (lines: Lines): Frame => {
  const [xs, ys] = [lines.flat().map(([x]) => x), lines.flat().map(([, y]) => y)];
  return { left: Math.min(...xs), top: Math.min(...ys), right: Math.max(...xs), bottom: Math.max(...ys) };
};
const closeFrame = ({ left, top, right, bottom }: Frame, digits = 9): unknown => ({
  left: expect.closeTo(left, digits) as unknown, top: expect.closeTo(top, digits) as unknown,
  right: expect.closeTo(right, digits) as unknown, bottom: expect.closeTo(bottom, digits) as unknown,
});

const SQUARE_FRAME: Frame = { left: 0, top: 0, right: 1000, bottom: 1000 };
/** Rings as lines, each back to its first point. */
const closed = (rings: Lines): Lines => rings.map((ring) => [...ring, ring[0]!]);
/** How far at most the 49th parallel is drawn from the places on it, at 40 of them `size` degrees round 100° W. */
function offTheParallel(projected: Projected, drawn: Lines, size: number): number {
  const edges = drawn.flatMap((line) => line.slice(1).map((point, i) => [line[i]!, point] as const));
  const places = Array.from({ length: 40 }, (_, i) => projected.at([-100 + ((i - 19.7) / 41) * size, 49])!);
  return Math.max(...places.map((place) => Math.min(...edges.map(([from, to]) => distanceTo(from, to, place)))));
}
/** The distance from a point to the line between two others. */
function distanceTo([x0, y0]: Point, [x1, y1]: Point, [x, y]: Point): number {
  const [dx, dy] = [x1 - x0, y1 - y0];
  const along = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy)));
  return apart([x0 + along * dx, y0 + along * dy], [x, y]);
}
/** A ring round the globe along a parallel. */
const round = (latitude: number): LonLat[] => [[-180, latitude], [-90, latitude], [0, latitude], [90, latitude]];
const WHOLE: Point[] = [[0, 0], [960, 0], [960, 500], [0, 500]];
const SQUARE: LonLat[] = [[-10, -10], [-10, 10], [10, 10], [10, -10]];
const HUNGARY: LonLat[] = [[16, 46], [16, 48], [22, 48], [22, 46]];
// A coast round the south pole, and the same led down the antimeridian to the pole, as files cut it.
const SOUTH: LonLat[] = [[-180, -70], [-90, -65], [0, -72], [90, -66]];
const SOUTH_CUT: LonLat[] = [...SOUTH, [180, -70], [180, -90], [-180, -90]];

const PLACES: LonLat[] = [[0, 0], [19, 47], [-123, 49], [180, 10], [-180, 10], [30, 84.9], [0, -84.9]];

describe('at', () => {
  // Undefined on the far side of the globe.
  it.each([
    ['equalEarth', [0, 0, 0], [[480, 250], [522.7886749823, 91.578642608], [207.2584178076, 85.8422031447], [956.5126066448, 214.1693280602], [3.4873933552, 214.1693280602], [527.9291515391, 17.7436195], [480, 482.2563805]]],
    ['naturalEarth', [0, 0, 0], [[480, 250], [525.1590747406, 104.7691579956], [190.9169119661, 98.746208574], [957.7766264082, 219.1379569556], [2.2233735918, 219.1379569556], [530.1438029424, 5.9060289982], [480, 494.0939710018]]],
    ['equirectangular', [0, 0, 0], [[480, 250], [530.6666666667, 124.6666666667], [152, 119.3333333333], [960, 223.3333333333], [0, 223.3333333333], [560, 23.6], [480, 476.4]]],
    ['mercator', [0, 0, 0], [[480, 249.9999999999], [506.3888888889, 175.8631116855], [309.1666666667, 171.7110570004], [729.9999999999, 236.0400560324], [230.0000000001, 236.0400560324], [521.6666666666, 2.3968425116], [480, 497.6031574882]]],
    ['orthographic', [0, 0, 0], [[480, 250], [535.5092368571, 67.1615745952], undefined, undefined, undefined, [491.1117871083, 0.9897336473], [480, 499.0102663527]]],
    ['azimuthalEqualArea', [0, 0, 0], [[480, 250], [510.6047027689, 149.1930716205], [358.6721826918, 83.5798425712], [480, 0.9513161942], [480, 0.9513161942], [487.5711902576, 80.3329532614], [480, 418.7366449394]]],
    ['conicEqualArea', [0, 0, 0], [[480, 407.8627325231], [508.6380693106, 300.3928769361], [357.9199833705, 188.9309589889], [657.6567034343, 61.0052291541], [302.3432965657, 61.0052291541], [498.233149469, 224.9143285467], [480, 499.686967892]]],
    ['equalEarth', [-19, -47, 0], [[418.2335576092, 398.8256775128], [480, 250], [356.1091539949, 49.5621129323], [796.6732990154, 74.5873745973], [796.6732990154, 74.5873745973], [482.9504317921, 118.9298590029], [82.618880198, 410.7233261476]]],
    ['naturalEarth', [-19, -47, 0], [[415.2453691686, 385.3499446717], [480, 250], [344.3176937656, 57.7216698214], [818.7035623897, 86.6383402296], [818.7035623897, 86.6383402296], [483.0594600619, 132.3722494959], [59.8964899803, 397.6367589031]]],
    ['equirectangular', [-19, -47, 0], [[408.5644911413, 366.6657052268], [480, 250], [310.0585804541, 81.3916510941], [873.9853562673, 108.4646028502], [873.9853562673, 108.4646028502], [483.2884196839, 148.7019130261], [6.584578284, 377.4586921165]]],
    ['mercator', [-19, -47, 0], [[442.7940058028, 317.7077660054], [480, 249.9999999999], [391.4888439865, 135.7591372986], [685.2007063891, 162.7008926845], [685.2007063891, 162.7008926845], [481.7127185853, 192.887624429], [233.4294678564, 325.7722785012]]],
    ['orthographic', [-19, -47, 0], [[398.6079613857, 422.8771275536], [480, 250], [379.0224325777, 26.7982297973], undefined, undefined, [484.2404578699, 96.1300811997], undefined]],
    ['azimuthalEqualArea', [-19, -47, 0], [[435.1249613472, 345.3148233319], [480, 250], [414.8023877043, 105.8865810608], [560.8084395612, 48.5143253225], [560.8084395612, 48.5143253225], [482.2424234725, 168.6310704631], [471.078613219, 478.3492898443]]],
    ['conicEqualArea', [-19, -47, 0], [[386.288384908, 459.5340921587], [480, 407.8627325231], [418.4089660097, 240.9646435665], [590.9969334878, 154.7250887481], [590.9969334878, 154.7250887481], [482.1899715697, 325.0870011382], [221.2361616407, 19.0651161558]]],
    ['equalEarth', [100, 20, 45], [[720.8331508992, 109.9299116145], [852.8704879524, 67.2383913556], [304.8878666797, 152.2348267611], [274.4980171666, 361.5729146198], [274.4980171666, 361.5729146198], [196.3885418998, 100.0642869809], [638.3395614557, 378.3658748964]]],
    ['naturalEarth', [100, 20, 45], [[731.0703011408, 123.4743421957], [881.3926363307, 78.4856643402], [301.3586462501, 164.0066027713], [269.0646077709, 348.883997977], [269.0646077709, 348.883997977], [182.4466657677, 113.5186842287], [643.9407178941, 364.9861073828]]],
    ['equirectangular', [100, 20, 45], [[753.2318224267, 141.008609772], [955.7001580975, 101.0108866341], [294.5838268154, 175.8874435653], [258.2836241741, 335.1757314583], [258.2836241741, 335.1757314583], [151.1422074676, 132.3462788032], [655.6024188813, 349.0204867118]]],
    ['mercator', [100, 20, 45], [[622.3082408472, 187.6987617651], [727.760499009, 156.0167355588], [383.4290764664, 209.790394469], [364.5227209241, 296.8565648851], [364.5227209241, 296.8565648851], [308.7198997228, 181.5776475474], [571.4595931673, 305.6159118527]]],
    ['orthographic', [100, 20, 45], [undefined, undefined, [272.8025879665, 133.4334133147], [269.3686034271, 382.2610548209], [269.3686034271, 382.2610548209], undefined, [661.8671161129, 400.9157113598]]],
    ['azimuthalEqualArea', [100, 20, 45], [[622.6842988301, 123.5466852905], [484.2113826067, 29.1868972738], [351.9617107031, 177.9673129028], [338.0765444898, 339.1175116104], [338.0765444898, 339.1175116104], [343.7398390125, 91.8642015025], [591.6711842308, 342.6662090804]]],
    ['conicEqualArea', [100, 20, 45], [[613.5552374285, 224.7781204093], [570.4130050232, 119.9746053922], [352.673006929, 292.8347115881], [242.198331796, 331.8058133455], [242.198331796, 331.8058133455], [346.2761026303, 189.6343942052], [685.5954149619, 381.8830864929]]],
  ] as [ProjectionType, Turn, (Point | undefined)[]][])('draws places as d3 does: %s turned by %j', (type, rotate, expected) => {
    const projected = globe(type, rotate);
    expect(drawnAt(projected, PLACES)).toEqual(close(expected));
  });

  it.each([
    [[-20, -50], [820.8968098303, 192.5997507244], [480, 0]],
    [[90, 60], [545.3179188567, 243.4437882439], [480, 247.2114485966]],
  ] as [[number, number], Point, Point][])('draws a cone through the parallels %j', (parallels, place, pole) => {
    const projected = drawInto(view('conicEqualArea', [0, 0, 0], parallels), SPHERE, FRAME);
    expect([projected.at([100, 60]), projected.at([0, 90])]).toEqual(close([place, pole]));
  });

  // Mercator's poles are infinitely far away: it is cut where it is as high as it is wide.
  it('cuts Mercator at 85.05° north and south', () => {
    const mercator = globe('mercator');
    expect(mercator.at([0, 85.0511])![1]).toBeCloseTo(0.0005, 1);
    expect(mercator.at([0, -85.0511])![1]).toBeCloseTo(499.9995, 1);
    expect(mercator.at([0, 85.0512])).toBeUndefined();
    expect(mercator.at([0, 90])).toBeUndefined();
    expect(mercator.at([0, -90])).toBeUndefined();
  });

  it('draws nothing outside the frame', () => {
    const near = drawInto(view('equirectangular'), { kind: 'box', west: 0, south: 0, east: 20, north: 10 }, { left: 0, top: 0, right: 200, bottom: 100 });
    expect(near.at([20, 10])).toEqual([200, 0]);
    expect(near.at([20.1, 5])).toBeUndefined();
    expect(near.at([10, -0.1])).toBeUndefined();
  });
});

describe('outline', () => {
  it.each([
    ['equalEarth', 56, 394935.93536426465],
    ['naturalEarth', 68, 423847.1556649628],
    ['equirectangular', 20, 460800],
    ['orthographic', 180, 196309.66895156802],
    ['azimuthalEqualArea', 180, 196309.68491057993],
    ['conicEqualArea', 96, 219590.6030745597],
  ] as [ProjectionType, number, number][])('draws the edge of the globe in %s', (type, count, area) => {
    const outline = globe(type, [-19, -47, 0]).outline();
    expect(corners(outline)).toEqual([count]);
    expect(areaOf(outline)).toBeCloseTo(area, 6);
  });

  it('draws the edge of Mercator as a square', () => {
    const outline = globe('mercator').outline();
    expect(extent(outline)).toEqual(closeFrame({ left: 230, top: 0, right: 730, bottom: 500 }));
    expect(areaOf(outline)).toBeCloseTo(250000, 6);
  });

  it('reaches the edges of the frame it is fitted to', () => {
    const outline = drawInto(view('equirectangular'), SPHERE, { left: 0.1, top: 0.7, right: 700.4, bottom: 900.3 }).outline();
    expect(extent(outline)).toEqual(closeFrame({ left: 0.1, top: 275.425, right: 700.4, bottom: 625.575 }));
  });
});

describe('area', () => {
  // Its great circles cross the antimeridian at 10.0015°.
  it('draws an area across the antimeridian in two parts', () => {
    const rings = globe('equirectangular').area(turned([[179, -10], [179, 10], [-179, 10], [-179, -10]]));
    expect(corners(rings)).toEqual([4, 4]);
    expect(rings[0]).toEqual(close([[0, 223.3293532614], [2.6666666667, 223.3333333333], [2.6666666667, 276.6666666667], [0, 276.6706467386]]));
    expect(rings[1]).toEqual(close([[960, 276.6706467386], [957.3333333333, 276.6666666667], [957.3333333333, 223.3333333333], [960, 223.3293532614]]));
  });

  it.each([
    ['equalEarth', 11888.958438088477, 11888.958438088477],
    ['naturalEarth', 25744.44212736603, 25744.44212736603],
    ['equirectangular', 51199.999992819445, 51199.999992819445],
    ['mercator', 55950.024630412554, 55950.024630412554],
    ['azimuthalEqualArea', 5919.372627582739, 5919.372627582739],
    ['orthographic', 1725.0726363624735, 1725.0726363624735],
    ['conicEqualArea', 6687.829164400864, 6476.671450887292],
  ] as [ProjectionType, number, number][])('draws an area that holds a pole in %s', (type, northern, southern) => {
    const projected = globe(type);
    const north = projected.area(turned([[-180, 70], [-90, 70], [0, 70], [90, 70]]));
    const south = projected.area(turned([[-180, -70], [-90, -70], [0, -70], [90, -70]]));
    expect([north.length, south.length]).toEqual([1, 1]);
    expect(areaOf(north)).toBeCloseTo(northern, 3);
    expect(areaOf(south)).toBeCloseTo(southern, 3);
  });

  // Between two parallels lies half the difference of their sines of the globe.
  it.each([
    ['equalEarth', [0, 0, 0], -23.5, 23.5, 0.398749],
    ['equalEarth', [40, 50, 0], 23.5, -23.5, 0.398749],
    ['azimuthalEqualArea', [0, -90, 0], -45, -10, 0.266729],
    ['conicEqualArea', [0, 0, 0], -10, -45, 0.266729],
  ] as [ProjectionType, Turn, number, number, number][])('draws the band between two rings round the globe in %s turned by %j: %d° to %d°', (type, rotate, one, other, share) => {
    const projected = globe(type, rotate);
    expect(areaOf(projected.area(turned(round(one), round(other)))) / areaOf(projected.outline())).toBeCloseTo(share, 3);
  });

  // Its share of the globe is d3-geo's geoArea over 4π. Each has a corner or an edge where the map is cut, or
  // where its edge starts, and drawn with crossings there out of order it comes out as the rest of the globe.
  it.each([
    ['equalEarth', [0, 30, 90], [[90, 90], [90, -30], [30, -90]], 0.068932],
    ['equalEarth', [30, -90, 0], [[30, -90], [-60, 90], [150, 0]], 0.473476],
    ['equalEarth', [90, 0, 90], [[60, 75], [-180, -45], [180, 0]], 0.254824],
    ['equalEarth', [-90, 30, 0], [[-180, 60], [-90, 60], [180, -30]], 0.462605],
    ['equalEarth', [180, 0, 180], [[30, -30], [-90, -90], [30, -15]], 0.014844],
    ['conicEqualArea', [60, 0, 0], [[-60, 75], [-60, -90], [150, -90], [150, 75]], 0.409569],
    ['azimuthalEqualArea', [90, 45, 0], [[0, -45], [90, 45], [90, 30]], 0.015179],
    ['azimuthalEqualArea', [-60, -90, 90], [[-180, -90], [180, 30], [-90, -30]], 0.396628],
  ] as [ProjectionType, Turn, LonLat[], number][])('draws an area as large as its share of the globe in %s turned by %j: %j', (type, rotate, ring, share) => {
    const projected = globe(type, rotate);
    expect(areaOf(projected.area(turned(ring))) / areaOf(projected.outline())).toBeCloseTo(share, 2);
  });

  // One half of each runs the other way round, and is cut at the horizon or the antimeridian. d3 moves a corner
  // on the antimeridian a millionth of a radian off it.
  it.each([
    ['orthographic', [0, 0, 0], [[150, 30], [30, -90], [150, -90], [30, 30]], [150], 9024.763050655049],
    ['equirectangular', [0, 30, 0], [[-75, 15], [120, -75], [-75, -75], [120, 15]], [347], 366261.2673396583],
    ['equirectangular', [150, 0, 0], [[0, 30], [120, 90], [0, 90], [120, 30]], [185, 34, 31], 12.444492370138732],
    // Its area is 0 but for rounding, which must not say that it holds the south pole.
    ['orthographic', [180, 0, 0], [[180, -90], [30, 45], [120, -90], [-90, 45]], [230], -21843.89340854333],
  ] as [ProjectionType, Turn, LonLat[], number[], number][])('draws an area that crosses itself in %s turned by %j', (type, rotate, ring, counts, area) => {
    const rings = globe(type, rotate).area(turned(ring));
    expect(corners(rings)).toEqual(counts);
    expect(areaOf(rings)).toBeCloseTo(area, 4);
  });

  // One of its edges crosses the horizon just where the angle round it starts from 0.
  it('draws an area whose edge crosses the horizon in the west', () => {
    const rings = globe('orthographic', [15, 0, 0]).area(turned([[30, 30], [-75, -60], [-165, -30], [-75, 15]]));
    expect(corners(rings)).toEqual([161]);
    expect(areaOf(rings)).toBeCloseTo(62915.96869557937, 6);
  });

  it('draws nothing of an area behind the globe', () => {
    expect(globe('orthographic', [180, 0, 0]).area(turned(SQUARE))).toEqual([]);
  });

  it('cuts an area at the horizon', () => {
    const rings = globe('orthographic', [-90, 0, 0]).area(turned([[-1, -10], [-1, 10], [1, 10], [1, -10]]));
    expect(corners(rings)).toEqual([17]);
    expect(areaOf(rings)).toBeCloseTo(14.912231635415083, 9);
  });

  // Seen from over the pole, a band about the equator holds all of the horizon: it is a ring as wide as the
  // horizon with a hole that ends at 10° N, cos 10° as wide, so that sin² 10° of the disc is left.
  it('draws an area that holds the whole horizon', () => {
    const projected = globe('orthographic', [0, -90, 0]);
    const band = projected.area(turned([[-180, -10], [-180, 10], [180, 10], [180, -10]]));
    expect(areaOf(band) / areaOf(projected.outline())).toBeCloseTo(0.030153689607045786, 5);
  });

  it('draws the rest of the globe for a ring wound the other way', () => {
    const projected = globe('orthographic');
    const rest = projected.area([[...SQUARE].reverse()]);
    expect(rest).toHaveLength(2);
    expect(rest[1]).toEqual(projected.outline()[0]);
  });

  it('draws a hole', () => {
    const rings = globe('equirectangular').area(turned([[0, 0], [0, 30], [2, 30], [2, 0]], [[0.5, 10], [1.5, 10], [1.5, 20], [0.5, 20]]));
    expect(rings).toEqual([
      close([[480, 250], [480, 170], [485.3333333333, 170], [485.3333333333, 250]]),
      close([[481.3333333333, 223.3333333333], [484, 223.3333333333], [484, 196.6666666667], [481.3333333333, 196.6666666667]]),
    ]);
  });

  it('draws one drawing whichever way the rings run', () => {
    const projected = globe('conicEqualArea', [-19, -47, 0]);
    const hole: LonLat[] = [[18, 46.5], [20, 46.5], [20, 47.5], [18, 47.5]];
    expect(corners(projected.area(turned(HUNGARY, hole)))).toEqual([8, 4]);
    expect(projected.area(turned([...HUNGARY].reverse(), hole))).toEqual(projected.area(turned(HUNGARY, hole)));
    expect(projected.area(turned(HUNGARY, [...hole].reverse()))).toEqual(projected.area(turned(HUNGARY, hole)));
  });

  // The line to the pole encloses nothing, and lies across the middle of the coast here. d3 draws it.
  it('draws no line down to the pole where a file cuts a coast', () => {
    const projected = globe('conicEqualArea', [-19, 60, 0]);
    expect(projected.area(turned(SOUTH_CUT))).toEqual(projected.area(turned(SOUTH)));
  });

  it('draws nothing of an area that encloses nothing, nor of its holes', () => {
    const line: LonLat[] = [[0, 0], [0, 10], [5, 20], [0, 10]];
    expect(globe('equalEarth').area([line, SQUARE])).toEqual([]);
    const half: LonLat[] = [[90, 30], [90, 0], [-90, 0], [-90, 30]];
    expect(globe('naturalEarth').area(turned(half, [[0, 60], [0, 15], [-150, 90], [0, 15]]))).toEqual(globe('naturalEarth').area(turned(half)));
  });

  it('draws nothing of an area too small to see', () => {
    expect(globe('equalEarth').area(turned([[0, 0], [0, 1e-5], [1e-5, 1e-5], [1e-5, 0]]))).toEqual([]);
  });

  // Turned so, 180° E is where the map is cut, and rounding puts each place there on either side of it.
  it.each([-30, 25, 77.7])('keeps an area that ends at the cut on one side of it, tilted by %d°', (tilt) => {
    const projected = globe('equirectangular', [0, tilt, 0]);
    const [ring, ...others] = projected.area(turned([[170, -5], [170, 5], [180, 5], [180, 0], [180, -5]]));
    expect(others).toEqual([]);
    expect(extent([ring!]).left).toBeGreaterThan(480);
  });

  it('gives no point of a ring twice running, nor its first again', () => {
    const [ring] = globe('orthographic').area(turned([[70, -20], [70, 20], [110, 20], [110, -20]]));
    expect(Math.min(...sidesOf(ring!))).toBeGreaterThan(0.001);
  });
});

describe('path', () => {
  it.each([
    ['equirectangular', [[957.3333333333, 250], [960, 247.3321145234]], [[0, 247.3321145234], [2.6666666667, 244.6666666667]]],
    ['mercator', [[728.6111111111, 250], [730, 248.6104056988]], [[230, 248.6104056988], [231.3888888889, 247.2216579439]]],
  ] as [ProjectionType, Point[], Point[]][])('cuts a line across the antimeridian in %s', (type, before, after) => {
    expect(globe(type).path([[179, 0], [-179, 2]])).toEqual([close(before), close(after)]);
  });

  it('cuts a line at the horizon', () => {
    expect(globe('orthographic').path([[89, 0], [91, 2]])).toEqual([close([[729.9619237891, 250], [729.9618889001, 245.6349000575]])]);
    expect(globe('orthographic').path([[100, 0], [120, 10]])).toEqual([]);
  });

  // The count of points and the length: long great circles, over poles, along meridians and across the map.
  it.each([
    ['orthographic', [0, 0, 0], [[-80, 0], [0, 60]], 41, 334.48001484233197],
    ['equirectangular', [0, 90, 0], [[0, 20], [1, 80]], 31, 160.02113155227875],
    ['equirectangular', [0, 0, 0], [[0, -60], [0, 60]], 5, 320],
    ['equirectangular', [0, 0, 0], [[-30, 89], [100, 89.5]], 66, 346.6692307597484],
    ['azimuthalEqualArea', [0, 0, 0], [[150, -80], [151, 80]], 81, 702.6232677341496],
    ['mercator', [10, 60, 0], [[0, -80], [1, 80]], 81, 481.5573428617732],
    ['naturalEarth', [40, 30, 20], [[-60, -50], [80, 70]], 71, 554.5653051519831],
    ['conicEqualArea', [0, 0, 0], [[-170, -60], [-169, 80]], 71, 255.78510971404594],
    ['equalEarth', [0, 0, 0], [[0, 0], [1, 85]], 44, 232.31514052261323],
    ['equalEarth', [60, 0, 90], [[0, -85], [1.5, 85]], 86, 623.0422141230424],
  ] as [ProjectionType, Turn, Path, number, number][])('follows a curve in %s turned by %j', (type, rotate, path, count, length) => {
    const lines = globe(type, rotate).path(path);
    expect(corners(lines)).toEqual([count]);
    expect(lengthOf(lines)).toBeCloseTo(length, 8);
  });

  it('draws a line from the pole up to where Mercator is cut', () => {
    expect(extent(globe('mercator').path([[0, -90], [0, 0]]))).toEqual(closeFrame({ left: 480, top: 250, right: 480, bottom: 500 }));
    expect(extent(globe('mercator').path([[0, 90], [0, 0]]))).toEqual(closeFrame({ left: 480, top: 0, right: 480, bottom: 250 }));
  });

  // The great circle from one end to the other runs up to 49.85° N, more than 2 units higher.
  it('keeps to a parallel', () => {
    const [border] = globe('equirectangular').path([[-123, 49], [-95, 49]]);
    const height = 250 - 49 * (960 / 360);
    expect(extent([border!])).toEqual(closeFrame({ left: 152, top: height, right: 226.6666666667, bottom: height }));
  });

  // Halfway between two places 2° apart, the great circle is 0.0044° higher: 43 units of these at 0.1°.
  it.each([
    ['equalEarth', 1],
    ['mercator', 0.1],
    ['equirectangular', 0.01],
    ['conicEqualArea', 0.01],
  ] as [ProjectionType, number][])('keeps a line and the edge of an area to a parallel in %s in a box of %d°', (type, size) => {
    const [west, south] = [-100 - size / 2, 49 - size / 2];
    const near = drawInto(view(type), { kind: 'box', west, south, east: west + size, north: south + size }, SQUARE_FRAME);
    expect(offTheParallel(near, near.path([[-123, 49], [-95, 49]]), size)).toBeLessThan(0.5);
    expect(offTheParallel(near, closed(near.area(turned([[-123, 30], [-123, 49], [-95, 49], [-95, 30]]))), size)).toBeLessThan(0.5);
  });

  it('keeps a line along the cut on one side of it', () => {
    expect(globe('equirectangular', [0, -30, 0]).path([[179, 20], [180, 20], [180, 0], [180, -10], [180, -20]])).toHaveLength(1);
  });

  // The pole is drawn as a line, and which place on it a line ends at is the line's own.
  it('ends a line to a pole where it comes from', () => {
    const lines = globe('equirectangular', [0, 0, 180]).path([[0, -80], [0, -90]]);
    expect(lines).toHaveLength(1);
    expect(lengthOf(lines)).toBeCloseTo((10 * 960) / 360, 9);
  });

  it('keeps the last point of a line that ends where it starts', () => {
    expect(globe('equirectangular').path([[0, 0], [0, 1], [1, 1], [0, 0]])).toEqual([close([[480, 250], [480, 247.3333333333], [482.6666666667, 247.3333333333], [480, 250]])]);
  });

  it('cuts a line at the frame', () => {
    const near = drawInto(view('equirectangular'), { kind: 'box', west: 0, south: 0, east: 20, north: 10 }, { left: 0, top: 0, right: 200, bottom: 100 });
    expect(near.path([[5, -5], [5, 5], [5, 15]])).toEqual([close([[50, 100], [50, 50], [50, 0]])]);
    expect(near.path([[-5, 5], [0, 5], [-5, 6]])).toEqual([]);
  });
});

// An edge of 50° along the equator, drawn along a line by each of these.
const EDGE: Path = [[0, 0], [50 * RADIANS, 0]];
const along = (project: (x: number) => number): Point[] => resample(([lambda]) => [project(lambda), 0], EDGE, false, new Added());
const steep = (x: number): number => 1000 * x * x * x * x * x * x * x * x;
const even = (x: number): number => 100 * x;
const step = (x: number): number => (x > 0.1 ? 1.4 : 0);
const jump = (x: number): number => (x > 0.1 ? 1000 : 0);

// What d3-geo's geoProjection adds for projections like these.
describe('resample', () => {
  it('halves an edge whose middle is drawn near one end', () => {
    expect(along(steep)).toEqual(close([[0, 0], [1.3138295032, 0], [33.6720131657, 0], [336.3403528162, 0]]));
  });

  it('halves an edge of more than 30° however straight it is drawn', () => {
    expect(along(even)).toHaveLength(3);
  });

  it('leaves an edge too short to see bent', () => {
    expect(along(step)).toEqual([[0, 0], [1.4, 0]]);
  });

  // This package's own limit, and d3's: no edge is halved more than 16 times over.
  it('stops halving at a jump', () => {
    expect(along(jump)).toHaveLength(18);
  });
});

/** How far an area reaches that fills the drawing, on a flat map tilted by 40°. */
const extentAlone = (area: Area): Frame =>
  extent(drawInto(view('equirectangular', [0, 40, 0]), { kind: 'areas', areas: [area] }, FRAME).area(area));
const FITTED_PLACES: LonLat[] = [[0, 0], [10, 50], [175, 5], [19, 47]];
// Read in a frame wide enough to hold them all, of which the map is fitted to the middle.
const ALL: Frame = { left: -1e5, top: -1e5, right: 1e5, bottom: 1e5 };

describe('fit', () => {
  it.each([
    [
      'a box in a cone', view('conicEqualArea', [-10, 0, 0]), { kind: 'box', west: -10, south: 35, east: 30, north: 60 },
      [[257.5931694366, 1097.8331362806], [480, 212.3016411577], [2132.0756150838, -1450.0014111079], [590.201764231, 264.1985208589]],
    ],
    [
      'a box in Mercator', view('mercator'), { kind: 'box', west: -10, south: 35, east: 30, north: 60 },
      [[348.5986124237, 991.5040089869], [480, 230.5864156949], [2648.1228949984, 925.7197661848], [598.2612488186, 290.10232934]],
    ],
    [
      'a box in Natural Earth', view('naturalEarth', [-10, 0, 0]), { kind: 'box', west: -10, south: 35, east: 30, north: 60 },
      [[302.0324641981, 1223.298755923], [480, 193.8919639692], [3413.0719862785, 1120.3505703011], [622.7598222161, 254.0596906492]],
    ],
    [
      'a box across the antimeridian', view('equirectangular', [180, 0, 0]), { kind: 'box', west: 170, south: -20, east: -170, north: 20 },
      [[2730, 250], [-1645, -375], [417.5, 187.5], [-1532.5, -337.5]],
    ],
    [
      'a box past the horizon', view('orthographic'), { kind: 'box', west: -120, south: -30, east: 120, north: 30 },
      [[480, 250], [533.5770705835, -117.7013326973], undefined, [586.5777347657, -101.0497767774]],
    ],
    [
      'areas', view('azimuthalEqualArea', [-19, -47, 0]), { kind: 'areas', areas: [turned(HUNGARY)] },
      [[-4258.9001715258, 10320.4034523523], [-849.5930188838, -513.5962318537], [11843.605748027, -20078.451484016], [480, 254.9540132638]],
    ],
    [
      'areas in Natural Earth', view('naturalEarth', [-19, -47, 0]), { kind: 'areas', areas: [turned(HUNGARY)] },
      [[-4680.135054697, 11040.9683683378], [-747.8086764632, -563.875286518], [27824.7400064467, -11190.1808509425], [480, 255.2687946648]],
    ],
  ] as [string, View, Fit, (Point | undefined)[]][])('fits %s', (_, from, fit, expected) => {
    const projected = drawInto(from, fit, ALL, FRAME);
    expect(drawnAt(projected, FITTED_PLACES)).toEqual(close(expected, 7));
  });

  it.each(['equalEarth', 'orthographic', 'conicEqualArea'] as const)('fits a box round all of the globe as the globe in %s', (type) => {
    const world: Fit = { kind: 'box', west: -180, south: -90, east: 180, north: 90 };
    expect(drawInto(view(type, [-19, -47, 0]), world, FRAME).outline()).toEqual(globe(type, [-19, -47, 0]).outline());
  });

  // Tilted, the side the two share runs along the middle meridian and on over the pole.
  it('fits an area and its mirror image alike', () => {
    const west = turned([[-20, -60], [-20, 80], [0, 80], [0, -60]]);
    const east = turned([[0, -60], [0, 80], [20, 80], [20, -60]]);
    expect(extentAlone(west)).toEqual(closeFrame(extentAlone(east), 6));
  });

  // More than half the globe, which only the way its edges run can say.
  it('fits a box of most of the globe', () => {
    const most = drawInto(view('equirectangular'), { kind: 'box', west: -180, south: -60, east: 180, north: 85 }, FRAME);
    expect([most.at([-180, 85]), most.at([180, -60])]).toEqual(close([[0, 56.6666666667], [960, 443.3333333333]]));
  });

  it('fits several areas together', () => {
    const areas = [turned(SQUARE), turned([[50, 0], [50, 20], [60, 20], [60, 0]])];
    const both = drawInto(view('equirectangular'), { kind: 'areas', areas }, { left: 0, top: 0, right: 700, bottom: 700 });
    expect(extent(drawnAreas(both, areas))).toEqual(closeFrame({ left: 0, top: 199.9, right: 700, bottom: 500.1 }, 0));
  });

  it.each([
    ['no areas', view('equalEarth'), { kind: 'areas', areas: [] }],
    ['areas behind the globe', view('orthographic', [180, 0, 0]), { kind: 'areas', areas: [turned(SQUARE)] }],
    ['an area without a width', view('equirectangular'), { kind: 'areas', areas: [[[[0, 0], [0, 10], [0, 20]]]] }],
    ['an area without a height', view('equirectangular'), { kind: 'areas', areas: [[[[0, 0], [1, 0], [2, 0]]]] }],
    ['a box past where Mercator is cut', view('mercator'), { kind: 'box', west: 0, south: 86, east: 10, north: 89 }],
    ['an area a metre across', view('equalEarth'), { kind: 'areas', areas: [turned([[0, 0], [0, 1e-5], [1e-5, 1e-5], [1e-5, 0]])] }],
  ] as [string, View, Fit][])('has no size to be fitted by in %s', (_, from, fit) => {
    expect(measured(from, fit, new Added())).toBeUndefined();
  });
});

const HOME: Fit = { kind: 'areas', areas: [turned(HUNGARY)] };
const FLAT = view('equirectangular');
const ROOM: Frame = { left: 100, top: 50, right: 860, bottom: 450 };

describe('frame and room', () => {
  // The box is 20° by 10°, on 10 units to a degree.
  it('cuts areas to the frame', () => {
    const near = drawInto(FLAT, { kind: 'box', west: 0, south: 0, east: 20, north: 10 }, { left: 0, top: 0, right: 200, bottom: 100 });
    expect(near.area([[[19, -5], [19, 5], [19, 15], [20.5, 15], [20.5, -5]]])).toEqual([close([[190, 100], [190, 50], [190, 0], [200, 0], [200, 100]])]);
    expect(near.area(turned([[-5, 20], [-5, 30], [5, 30], [5, 20]]))).toEqual([]);
  });

  // In turn, rounding puts the left, the right, the top and the bottom of each box a hair outside the frame.
  it.each([
    [[-13, -13, -12, -12], { left: 48, top: 36, right: 426, bottom: 952 }],
    [[1, 7, 3, 8], { left: 8, top: 49, right: 894, bottom: 732 }],
    [[-3, 9, -1, 31], { left: 24, top: 45, right: 577, bottom: 723 }],
    [[9, 8, 11, 26], { left: 0, top: 39, right: 588, bottom: 317 }],
  ] as [[number, number, number, number], Frame][])('does not cut the box %j that it is fitted to', ([west, south, east, north], frame) => {
    const box: LonLat[] = [[west, south], [west, north], [east, north], [east, south]];
    const projected = drawInto(FLAT, { kind: 'box', west, south, east, north }, frame);
    const [ring, ...others] = projected.area([box]);
    expect(others).toEqual([]);
    expect(ring![0]).toEqual(projected.at([west, south]));
  });

  it('fills the room with what is fitted', () => {
    const projected = drawInto(FLAT, HOME, FRAME, ROOM);
    const { left, right, top, bottom } = extent(projected.area(turned(HUNGARY)));
    expect([left, right]).toEqual([expect.closeTo(100, 9), expect.closeTo(860, 9)]);
    expect((top + bottom) / 2).toBeCloseTo(250, 9);
  });

  it('cuts what reaches past the room at the frame', () => {
    const projected = drawInto(FLAT, HOME, FRAME, ROOM);
    expect(projected.outline()).toEqual([WHOLE]);
    expect(extent(projected.area(turned([[0, 40], [0, 60], [40, 60], [40, 40]])))).toEqual(FRAME);
    expect(projected.at([15.5, 47])![0]).toBeLessThan(ROOM.left);
  });
});
