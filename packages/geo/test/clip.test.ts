import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { clipAntimeridian } from '../src/clip-antimeridian.js';
import { clipCircle } from '../src/clip-circle.js';
import { clipRectangle } from '../src/clip-rectangle.js';
import { clipPolygon, type Vertex } from '../src/clip.js';
import { HALF_PI, PI, RADIANS } from '../src/math.js';

const box = clipRectangle({ left: 0, top: 0, right: 100, bottom: 50 });
// The corners of the box, as its outline gives them.
const ALL: Vertex[] = [[0, 0], [100, 0], [100, 50], [0, 50]];

const close = (lines: readonly (readonly Vertex[])[]): unknown[][][] =>
  lines.map((line) => line.map((vertex) => vertex.map((value) => expect.closeTo(value, 9) as unknown)));
/** The rings without corners that repeat the one before, or the first. */
const distinct = (rings: readonly (readonly Vertex[])[]): Vertex[][] =>
  rings.map((ring) => ring.filter((vertex, i) => String(vertex) !== String(ring[(i || ring.length) - 1])));
/** An area with 150,000 teeth that reach into the box from above. */
const COMB: Vertex[] = [...Array.from({ length: 300_000 }, (_, i): Vertex => [(i * 100) / 300_000, i % 2 ? 10 : -5]), [100, -10], [0, -10]];
const cutToBox = (...polygon: Vertex[][]): Vertex[][] => distinct(clipPolygon(box, polygon));

const degrees = (places: readonly (readonly Vertex[])[]): Vertex[][] => places.map((line) => line.map(([x, y]) => [x / RADIANS, y / RADIANS]));
const radians = (places: readonly Vertex[]): Vertex[] => places.map(([x, y]) => [x * RADIANS, y * RADIANS]);
const reversed = (ring: readonly Vertex[]): Vertex[] => [...ring].reverse();

// What d3-geo's geoClipRectangle draws, except where a comment says otherwise. Rings are clockwise, y down.
describe('clipRectangle', () => {
  it.each([
    ['through it', [[-10, 10], [110, 40]], [[[0, 12.5], [100, 37.5]]]],
    ['out of it and back in', [[10, 10], [10, 60], [20, 60], [20, 10], [30, 10]], [[[10, 10], [10, 50]], [[20, 50], [20, 10], [30, 10]]]],
    ['past it', [[-10, 60], [110, 60]], []],
    ['past its end', [[110, 10], [150, 20]], []],
    ['level with it, beside it', [[-20, 10], [-10, 10]], []],
  ] as [string, Vertex[], Vertex[][]][])('cuts a line %s', (_, line, expected) => {
    expect(box.cut(line).pieces).toEqual(close(expected));
  });

  // d3 draws a line there with no length.
  it('leaves out a line that only touches a corner', () => {
    expect(box.cut([[-10, 10], [10, -10]]).pieces).toEqual([]);
  });

  it.each([
    ['one side', [[-20, 10], [20, 10], [20, 40], [-20, 40]], [[0, 10], [20, 10], [20, 40], [0, 40]]],
    ['the top left corner', [[-20, -20], [20, -20], [20, 20], [-20, 20]], [[20, 0], [20, 20], [0, 20], [0, 0]]],
    ['the top right corner', [[80, -20], [120, -20], [120, 20], [80, 20]], [[100, 20], [80, 20], [80, 0], [100, 0]]],
    ['the bottom right corner', [[80, 30], [120, 30], [120, 70], [80, 70]], [[80, 50], [80, 30], [100, 30], [100, 50]]],
    ['the bottom left corner, where its edge starts', [[-20, 30], [20, 30], [20, 70], [-20, 70]], [[0, 30], [20, 30], [20, 50], [0, 50]]],
    ['the top and the bottom', [[40, -10], [60, -10], [60, 60], [40, 60]], [[60, 0], [60, 50], [40, 50], [40, 0]]],
    [
      'one side twice',
      [[-10, 10], [30, 10], [30, 40], [-10, 40], [-10, 30], [20, 30], [20, 20], [-10, 20]],
      [[0, 10], [30, 10], [30, 40], [0, 40], [0, 30], [20, 30], [20, 20], [0, 20]],
    ],
    [
      'all but a notch',
      [[-10, -10], [40, -10], [50, 20], [60, -10], [110, -10], [110, 60], [-10, 60]],
      [[130 / 3, 0], [50, 20], [170 / 3, 0], [100, 0], [100, 50], [0, 50], [0, 0]],
    ],
    [
      'the right side twice',
      [[110, 40], [70, 40], [70, 10], [110, 10], [110, 20], [80, 20], [80, 30], [110, 30]],
      [[100, 40], [70, 40], [70, 10], [100, 10], [100, 20], [80, 20], [80, 30], [100, 30]],
    ],
    ['a side it has corners on', [[80, 10], [100, 10], [120, 20], [100, 30], [80, 30]], [[100, 30], [80, 30], [80, 10], [100, 10]]],
  ] as [string, Vertex[], Vertex[]][])('cuts an area over %s', (_, ring, expected) => {
    expect(cutToBox(ring)).toEqual(close([expected]));
  });

  // Every other piece is of the part that runs the other way round, and is followed backwards.
  it('cuts an area that crosses itself', () => {
    expect(cutToBox([[20, -10], [80, 60], [20, 60], [80, -10]])).toEqual(close([[[200 / 7, 0], [500 / 7, 50], [200 / 7, 50], [500 / 7, 0]]]));
  });

  it('keeps a hole in an area that is cut', () => {
    const hole: Vertex[] = [[10, 20], [10, 30], [30, 30], [30, 20]];
    expect(cutToBox([[-20, 10], [40, 10], [40, 40], [-20, 40]], hole)).toEqual(close([hole, [[0, 10], [40, 10], [40, 40], [0, 40]]]));
  });

  it('fills the box where an area covers it, and leaves its holes', () => {
    const around: Vertex[] = [[-10, -10], [110, -10], [110, 60], [-10, 60]];
    const hole: Vertex[] = [[40, 20], [40, 30], [60, 30], [60, 20]];
    expect(cutToBox(around)).toEqual([ALL]);
    expect(cutToBox(reversed(around))).toEqual([ALL]);
    expect(cutToBox(around, hole)).toEqual([hole, ALL]);
  });

  // A call takes no more arguments than its stack holds, which is least in a browser's worker.
  it('cuts an area into more pieces than a call takes arguments', () => {
    expect(cutToBox(COMB)).toHaveLength(150_000);
  });

  it('leaves nothing of an area beside it', () => {
    expect(cutToBox([[-20, 10], [-10, 10], [-10, 20], [-20, 20]])).toEqual([]);
  });

  // d3 loses the area: it takes the corner for a piece of it.
  it('fills the box where an area that covers it touches its corner', () => {
    expect(cutToBox([[-10, 10], [10, -10], [200, -10], [200, 100], [-10, 100]])).toEqual([ALL]);
  });

  // The two are a hundred-millionth apart. d3 draws the tip of the notch and not the area.
  it('fills the box but for a notch whose crossings are at one place', () => {
    const [filled] = cutToBox([[-10, -10], [40, -10], [50, 5e-9], [60, -10], [110, -10], [110, 60], [-10, 60]]);
    expect(filled).toEqual(expect.arrayContaining(ALL));
  });
});

const cut = (...polygon: Vertex[][]): Vertex[][] => degrees(distinct(clipPolygon(clipAntimeridian, polygon.map(radians))));
const line = (...places: Vertex[]): Vertex[][] => degrees(clipAntimeridian.cut(radians(places)).pieces);

// What d3-geo's geoClipAntimeridian draws, except where a comment says otherwise. Rings are clockwise, north up.
describe('clipAntimeridian', () => {
  it('cuts a line where its great circle crosses', () => {
    expect(line([179, 0], [-179, 10])).toEqual(close([[[179, 0], [180, 5.039132306856105]], [[-180, 5.039132306856105], [-179, 10]]]));
  });

  it('leaves a line that ends on it whole', () => {
    expect(line([170, 0], [180, 10])).toEqual(close([[[170, 0], [180, 10]]]));
  });

  // d3 moves the end itself off the antimeridian, to 179.99982° E.
  it('cuts a line that ends on its other side at its end', () => {
    expect(line([-170, 10], [180, 10])).toEqual(close([[[-170, 10], [-180, 10.00000269306002]], [[180, 10.00000269306002], [180, 10]]]));
  });

  it('cuts a line that starts on its other side at its start', () => {
    expect(line([180, 10], [-170, 10])).toEqual(close([[[180, 10], [180, 10.00000269306002]], [[-180, 10.00000269306002], [-170, 10]]]));
  });

  // d3 cuts it in two there, which draws the same line.
  it('leads a line that runs over a pole along the edge of the map', () => {
    expect(line([-100, 80], [80, 80])).toEqual(close([[[-100, 80], [-100, 90], [80, 90], [80, 80]]]));
    expect(line([-100, -80], [80, -80])).toEqual(close([[[-100, -80], [-100, -90], [80, -90], [80, -80]]]));
  });

  // A third of a millionth of a radian further, the other way round is shorter.
  it('cuts a line that runs over a pole across the antimeridian', () => {
    expect(line([-100, 80], [80.00002, 80])).toEqual(close([
      [[-100, 80], [-100, 90], [-180, 90]],
      [[180, 90], [80.00002, 90], [80.00002, 80]],
    ]));
  });

  it('cuts an area in two', () => {
    expect(cut([[179, -10], [179, 10], [-179, 10], [-179, -10]])).toEqual(close([
      [[-180, 10.001492526984078], [-179, 10], [-179, -10], [-180, -10.001492526984078]],
      [[180, -10.001492526984078], [179, -10], [179, 10], [180, 10.001492526984078]],
    ]));
  });

  // Either pole is an edge of the map, which the ring is led along.
  it.each([
    ['north', [[90, 70], [0, 70], [-90, 70], [-179, 70]], 90],
    ['south', [[-179, -70], [-90, -70], [0, -70], [90, -70]], -90],
  ] as [string, Vertex[], number][])('leads a ring round the %s pole along it', (_, ring, pole) => {
    const [around, ...others] = cut(ring);
    expect(others).toEqual([]);
    expect(around).toEqual(expect.arrayContaining(close([[[-180, pole], [0, pole], [180, pole]]])[0]!));
  });

  // At 30° E its edge runs over the pole, where the edge of the map starts, but for rounding. d3 draws all of
  // the globe but the area for the first two.
  it.each([
    [29.9999999, [[-150, -90], [-150, -60], [-60, -30], [29.9999999, -60], [29.9999999, -90]]],
    [30, [[-150, -90], [-150, -60], [-60, -30], [30, -60], [30, -90]]],
    [30.0000001, [[-150, -90], [-150, -60], [-60, -30], [30.0000001, -60], [30.0000001, -90], [180, -90], [0, -90], [-180, -90]]],
  ] as [number, Vertex[]][])('keeps to the area where an edge to %d° runs over the south pole', (longitude, expected) => {
    const [ring, ...others] = cut([[-150, -60], [-60, -30], [longitude, -60]]);
    expect(others).toEqual([]);
    expect(ring).toHaveLength(expected.length);
    expect(ring).toEqual(expect.arrayContaining(close([expected])[0]!));
  });

  // Its spike crosses the antimeridian out and back at one place.
  it('leads a ring that meets the antimeridian in one place round all of the map or none', () => {
    const spiked: Vertex[] = [[160, 10], [170, 0], [-170, 0], [170, 0], [160, -10], [150, 0]];
    expect(cut(spiked)).toHaveLength(2);
    expect(cut(spiked).flat()).not.toContainEqual([0, 90]);
    expect(cut(reversed(spiked)).flat()).toContainEqual([0, 90]);
    expect(cut(reversed(spiked)).flat()).toContainEqual([0, -90]);
  });

  it('fills the map but for a ring wound the other way', () => {
    const hole: Vertex[] = [[0, 0], [10, 0], [10, 10], [0, 10]];
    const [ring, outline] = cut(hole);
    expect(ring).toEqual(close([hole])[0]);
    expect(outline).toEqual(close(degrees([clipAntimeridian.outline()]))[0]);
  });
});

const half = clipCircle((90 + 1e-6) * RADIANS);
const most = clipCircle((180 - 1e-3) * RADIANS);
const lengths = (rings: readonly (readonly Vertex[])[]): number[] => distinct(rings).map((ring) => ring.length);

// What d3-geo's geoClipCircle draws, except where a comment says otherwise.
describe('clipCircle', () => {
  it('shows the near half of the globe and its edge', () => {
    expect(half.visible([0, HALF_PI])).toBe(true);
    expect(half.visible([HALF_PI, 0])).toBe(true);
    expect(half.visible([HALF_PI + 1e-6, 0])).toBe(false);
  });

  it('cuts a line at the edge, going out and coming in', () => {
    expect(degrees(half.cut(radians([[80, 0], [100, 0]])).pieces)).toEqual(close([[[80, 0], [90.000001, 0]]]));
    expect(degrees(half.cut(radians([[100, 0], [80, 0]])).pieces)).toEqual(close([[[90.000001, 0], [80, 0]]]));
  });

  // Both are on the edge but for rounding, 120° apart, and halfway between them the line dips past it.
  it('leaves a line along the edge whole', () => {
    expect(half.cut([[HALF_PI + 3e-8, -PI / 3], [HALF_PI + 3e-8, PI / 3]]).crossed).toBe(false);
  });

  it('cuts out the cap opposite the middle from a line through it', () => {
    const { pieces, crossed } = most.cut(radians([[179, 0], [-179, 0]]));
    expect(crossed).toBe(true);
    expect(degrees(pieces)).toEqual(close([[[179, 0], [179.9989999995984, 0]], [[-179.9989999995984, 0], [-179, 0]]]));
  });

  it.each([
    ['past the cap', [[179, 0.01], [-179, 0.01]]],
    ['towards the cap', [[178, 0], [179, 0]]],
    ['away from the cap', [[-179, 0], [-178, 0]]],
    ['of one place, beside the cap', [[179.9991, 0.0009], [179.9991, 0.0009]]],
  ] as [string, Vertex[]][])('leaves a line %s whole', (_, places) => {
    expect(most.cut(radians(places)).crossed).toBe(false);
  });

  // Rounding makes the great circle through these two miss the cap that the first is in and the second not.
  it('cuts a line that grazes the cap', () => {
    const { pieces } = most.cut([[3.1415767608876246, 0.00007777061490516635], [3.1415752038802442, 3.536651875314208e-7]]);
    expect(pieces).toHaveLength(1);
  });

  it('gives its edge as a ring of a corner every 2°, none twice', () => {
    expect(distinct([half.outline()])[0]).toHaveLength(180);
  });

  // 22 corners of the horizon lie between the two crossings, and 159 the other way round.
  it('leads a ring along the edge on the side of its area', () => {
    const lune = radians([[70, -20], [70, 20], [110, 20], [110, -20]]);
    expect(lengths(clipPolygon(half, [lune]))).toEqual([26]);
    expect(lengths(clipPolygon(half, [reversed(lune)]))).toEqual([163]);
  });

  // The ring meets the horizon in one place, going out and coming back along one line. d3 moves one of the
  // crossings aside.
  it('leads a ring that meets the edge in one place round all of it or none', () => {
    const area = radians([[60, 0], [120, 0], [60, 0], [0, -30], [-60, 0], [0, 30]]);
    expect(degrees(distinct(clipPolygon(half, [area])))).toEqual(close([[[60, 0], [0, -30], [-60, 0], [0, 30], [60, 0], [90.000001, 0]]]));
    expect(lengths(clipPolygon(half, [reversed(area)]))).toEqual([187]);
  });
});
