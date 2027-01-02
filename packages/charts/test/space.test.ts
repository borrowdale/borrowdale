import { describe, expect, it } from 'vitest';
import '../../core/test/support/forbid-unportable-calls.js';
import { layoutChart, type ChartLayout, type ChartSpec, type SpaceAxes, type SpaceView } from '@borrowdale/charts';
import { GAP, PAD } from '../src/frame.js';
import { GRID, INK } from '../src/palette.js';
import { projectionOf, type Place } from '../src/space.js';
import type { ChartNode } from '../src/types.js';
import { endsOfPath, labelsOutside, laying, overlappingTexts, placedAs, placedTexts, placesOf, pointsOutside, texts, textsOnEachOther, unmarkedSketches } from './support/layout.js';

const LINEAR = { type: 'linear' } as const;
const AXES: SpaceAxes = { x: LINEAR, y: LINEAR, z: LINEAR };
/** A slope whose labels can be told apart: up to 2 along x, from 100 to 120 along y, and in thousands up z. */
const SLOPE = { type: 'surface', name: 'S', data: { x: [0, 1, 2], y: [100, 110, 120], values: [[1000, 2000, 3000], [2000, 3000, 4000], [3000, 4000, 5000]] } } as const;
/** Axes with a tick at each place and each height of the slope. */
const STEPS: SpaceAxes = { x: { type: 'linear', step: 1 }, y: { type: 'linear', step: 10 }, z: { type: 'linear', step: 1000 } };
const chart = (view: SpaceView = {}, options: object = {}): ChartSpec =>
  ({ width: 600, height: 500, legend: 'none', style: { roughness: 0 }, axes: AXES, view, series: [SLOPE], ...options });
const projection = (options: Partial<Record<keyof SpaceView, number>>) => projectionOf({ azimuth: 0, elevation: 30, boxHeight: 0.5, ...options });
/** A place on the page to a millionth. */
const near = (place: readonly number[]) => place.map((coordinate) => expect.closeTo(coordinate, 6));
const ROOT_3 = Math.sqrt(3);
/** How far up the page the second of two places is from the first. */
const rise = (azimuth: number, from: Place, to: Place) => projection({ azimuth }).at(from)[1] - projection({ azimuth }).at(to)[1];
const TITLED: SpaceAxes = { x: { type: 'linear', title: 'Eastwards' }, y: { type: 'linear', title: 'Northwards' }, z: { type: 'linear', title: 'Upwards' } };
/** How far each title is turned. */
const turns = (spec: ChartSpec) => layoutChart(spec).nodes.flatMap((node) => (node.kind === 'text' && /wards$/.test(node.text.text) ? [Math.round(node.text.rotate)] : []));
/** How wide the title is that is cut short. */
const cutWidth = (layout: ChartLayout) => placedTexts(layout).find(({ text }) => text.endsWith('…'))!.box.width;
/** The line of each axis: z is drawn first with its five ticks, then x with its three, then y. */
const axisLines = (layout: ChartLayout) => [0, 6, 10].map((at) => linesIn(layout, INK)[at]);
const kindOf = (node: ChartNode) => (node.kind === 'sketch' ? node.sketch.paths[0]!.stroke : node.kind);
/** What is drawn, in order, each kind once for every run of it. */
const drawingOrder = (layout: ChartLayout) => layout.nodes.map(kindOf).filter((kind, i, all) => kind !== all[i - 1]);
/** How far apart the left and the right corner of the floor are: every chart has rules to both. */
const widthOfFloor = (spec: ChartSpec) => {
  const across = linesIn(layoutChart(spec), GRID).flat().map(([x]) => x);
  return Math.max(...across) - Math.min(...across);
};
/** The labels that end in a unit. */
const withUnits = (layout: ChartLayout) => texts(layout).filter((text) => /[mC]$/.test(text)).sort();
const inDegrees = (layout: ChartLayout) => texts(layout).filter((text) => text.endsWith('degrees')).sort();
/** What is written along z: its title, and heights in thousands or in metres. */
const upZ = (layout: ChartLayout) => texts(layout).filter((text) => /,000$|Up| m$/.test(text)).sort();
/** The lines drawn outside marks in one colour, by their ends: without roughness each runs straight from one to the other. */
const linesIn = (layout: ChartLayout, stroke: string) => unmarkedSketches(layout).flatMap(({ sketch }) => sketch.paths.filter((path) => path.stroke === stroke))
  .map(({ d }) => endsOfPath(d));
/** How far the nearest corner of a text is from the line through an axis: z is the first line in ink, and x the next after its five ticks. */
const clearance = (layout: ChartLayout, text: string, line: number) => {
  const [[x1, y1], [x2, y2]] = linesIn(layout, INK)[line]!;
  const { x, y, width, height } = placedAs(layout, text)[0]!.box;
  const length = Math.sqrt((x2 - x1) ** 2 + (y2 - y1) ** 2);
  return Math.min(...[[x, y], [x + width, y], [x, y + height], [x + width, y + height]].map(([px, py]) => Math.abs((px! - x1) * (y2 - y1) - (py! - y1) * (x2 - x1)) / length));
};
/** A narrow chart with long labels and titles, so that few labels have room, and those of two axes want the same place. */
const CROWDED = {
  width: 320, height: 260,
  axes: { x: { type: 'time', title: 'Day of the year' }, y: { type: 'log', title: 'Distance from the shore, metres' }, z: { type: 'linear', title: 'Temperature in the water', format: { suffix: ' °C', decimals: 2 } } },
  series: [{ type: 'surface', name: 'S', data: { x: ['2026-01-01', '2026-12-31'], y: [1, 5000], values: [[4, 18], [6, 7]] } }],
};
/** A linear axis whose labels end in `suffix`. */
const inUnits = (suffix: string, options: { step?: number; ticks?: number[] } = {}) => ({ type: 'linear', format: { suffix }, ...options }) as const;
const SHORE = 'Distance from the shore';
/** Linear axes with these titles, and a unit after the labels of some. */
const titled = (x: string, y: string, z: string, units: { x?: string; y?: string; z?: string }) =>
  ({ x: { ...inUnits(units.x ?? ''), title: x }, y: { ...inUnits(units.y ?? ''), title: y }, z: { ...inUnits(units.z ?? ''), title: z } });
const LONG_TITLES = titled('Metres above the sea', SHORE, 'Height of the water', { z: ' degrees' });
/** A small chart in large type, with these options on each of its axes. */
const crowdedIn = (options: { title?: string }) => layoutChart(chart({ azimuth: 212, elevation: 28, boxHeight: 1.8 }, {
  fontSize: 16, width: 360, height: 340, axes: { x: { ...inUnits(' degrees'), ...options }, y: { ...inUnits(' m'), ...options }, z: { ...LINEAR, ...options } }, series: [slopeTo(6.7e7, 140)],
}));
/** A slope between 0 and so far east and north, from 0 up to 100. */
const slopeTo = (east: number, north: number) => ({ ...SLOPE, data: { x: [0, east], y: [0, north], values: [[0, 40], [60, 100]] } });
/** A label of z of so many letters: fifty are nearly as wide as a chart of 400 units, and 99 wider than one of 480. */
const lettersUpZ = (letters: number) => ({ type: 'linear', ticks: [1000, 2000, { value: 3000, label: 'm'.repeat(letters) }, 4000, 5000] }) as const;
const VIEWS = [0, 45, 90, 135, 180, 225, 270, 315, 30, -60].flatMap((azimuth) => [10, 45, 80].map((elevation) => [azimuth, elevation] as const));

describe('the projection of a chart in space', () => {
  // Raised by 30°, a floor is half as deep on the page as it is wide, and the box half of the square root of 3 as high as it is.
  it.each([
    ['x to the right', 0, [1, 0.5, 0], [0.5, 0]],
    ['y away, and so up the page', 0, [0.5, 1, 0], [0, -0.25]],
    ['z up', 0, [0.5, 0.5, 1], [0, -ROOT_3 / 4]],
    ['x away after a quarter turn', 90, [1, 0.5, 0], [0, -0.25]],
    ['y to the left after a quarter turn', 90, [0.5, 1, 0], [-0.5, 0]],
    ['x to the left after half a turn', 180, [1, 0.5, 0], [-0.5, 0]],
    ['x towards the viewer after three quarters', 270, [1, 0.5, 0], [0, 0.25]],
  ] as const)('leads %s', (_, azimuth, place, expected) => {
    expect(projection({ azimuth }).at(place)).toEqual(near(expected));
  });

  it('draws equal heights equal, in front and behind', () => {
    expect(rise(30, [0, 0, 0], [0, 0, 1])).toBeCloseTo(rise(30, [1, 1, 0], [1, 1, 1]), 12);
  });

  it('draws a box taller by its boxHeight', () => {
    expect(projection({ boxHeight: 2 }).at([0.5, 0.5, 1])).toEqual(near([0, -ROOT_3]));
  });
});

describe('the axes of a chart in space', () => {
  it('is looked at from 30° round and 30° up by default, half as high as it is wide', () => {
    expect(layoutChart(chart())).toEqual(layoutChart(chart({ azimuth: 30, elevation: 30, boxHeight: 0.5 })));
  });

  it.each([[-360, 0], [-270, 90], [-180, 180], [-90, 270], [360, 0]])('looks the same from %i° as from %i°', (azimuth, same) => {
    expect(layoutChart(chart({ azimuth }))).toEqual(layoutChart(chart({ azimuth: same })));
  });

  // z stands on the near corner then, and not behind the box.
  it.each([0, 90, 180, 270])('has z in front on the left where the box is seen straight on, at %i°', (azimuth) => {
    const [z, x, y] = axisLines(layoutChart(chart({ azimuth }, { axes: STEPS })));
    expect(z![0]).toEqual([Math.min(x![0][0], x![1][0], y![0][0], y![1][0]), Math.max(x![0][1], x![1][1], y![0][1], y![1][1])]);
  });

  it('draws the rules under the surface, and the axes over it', () => {
    expect(drawingOrder(layoutChart(chart()))).toEqual([GRID, 'mark', INK, 'text']);
  });

  it.each(VIEWS)('keeps the whole box on the chart at %i° and %i° up', (azimuth, elevation) => {
    const hidden = { type: 'linear', hidden: true };
    expect(pointsOutside(layoutChart(chart({ azimuth, elevation }, { axes: { x: hidden, y: hidden, z: hidden } })), PAD - 2)).toBe(0);
  });

  // Here the ticks of the first size have other labels than those of the second.
  it('fits the labels that it writes, not those of the first size it tries', () => {
    const data = { x: [0, 7], y: [0, 930], values: [[0, 5000], [1700, 2500]] };
    const small = { width: 320, height: 260, axes: { x: LINEAR, y: LINEAR, z: { type: 'linear', title: 'Up' } }, series: [{ ...SLOPE, data }] };
    expect(labelsOutside(layoutChart(chart({ azimuth: 70, elevation: 60, boxHeight: 0.3 }, small)))).toBe(0);
  });

  it('labels x, y and z', () => {
    expect(texts(layoutChart(chart({}, { axes: STEPS })))).toEqual(expect.arrayContaining(['1', '110', '3,000']));
  });

  // The middle of z stands left of the box, x runs along its near side and y along the other one.
  it.each([
    ['in front on the right, and y on the left', 30, '1', '110'],
    ['on the left, and y in front on the right', 120, '110', '1'],
    ['in front on the right again after half a turn', 210, '1', '110'],
  ])('writes x %s', (_, azimuth, right, left) => {
    const layout = layoutChart(chart({ azimuth }, { axes: STEPS }));
    const [[onRight], [onLeft], [up]] = [placesOf(layout, right)[0]!, placesOf(layout, left)[0]!, placesOf(layout, '3,000')[0]!];
    expect([onLeft - up > 0, onRight - onLeft > 100]).toEqual([true, true]);
  });

  it.each(VIEWS)('keeps its labels on the chart and off each other at %i° and %i° up', (azimuth, elevation) => {
    const layout = layoutChart(chart({ azimuth, elevation }));
    expect([labelsOutside(layout), overlappingTexts(layout)]).toEqual([0, []]);
  });

  it.each(VIEWS)('writes at least one label on each axis at %i° and %i° up, on a small chart', (azimuth, elevation) => {
    const fromOne = { ...AXES, z: { type: 'linear', min: 1000, max: 5000 } };
    const written = texts(layoutChart(chart({ azimuth, elevation }, { width: 200, height: 160, axes: fromOne })));
    expect(written).toEqual(expect.arrayContaining([expect.stringMatching(/^[012](\.\d)?$/), expect.stringMatching(/^1\d\d$/), expect.stringMatching(/,\d{3}$/)]));
  });

  // In the first two, both axes have room for the label of their 0 alone, and want the near corner for it. In the third, that
  // of z is in the way. The label in the middle of the axis is tried first.
  it.each([
    ['y', { azimuth: 45, elevation: 10, boxHeight: 2 }, { width: 640, height: 480, axes: { x: inUnits(' m'), y: inUnits(' km'), z: LINEAR } }, [3e6, 3e7], ['0 m', '20,000,000 km']],
    ['y with many ticks', { azimuth: 15, elevation: 10, boxHeight: 2 }, { width: 320, height: 240, axes: { x: inUnits(' m'), y: inUnits(' km', { step: 3 }), z: LINEAR } }, [3e7, 30], ['0 m', '15 km']],
    ['x', { azimuth: -75, elevation: 15 }, { width: 640, height: 480, axes: { x: inUnits(' m', { ticks: [0, 5] }), y: inUnits(''), z: inUnits(' °C', { ticks: [0, 2] }) } }, [100, 100], ['0 °C', '5 m']],
  ])('writes another label of %s where none of its own is clear', (_, from, options, [east, north], written) => {
    const layout = layoutChart(chart(from, { ...options, series: [slopeTo(east!, north!)] }));
    expect([withUnits(layout), overlappingTexts(layout)]).toEqual([written, []]);
  });

  // y has none here, and no room for one unless x gives its 100 up.
  it('takes no label from another axis for one that has none', () => {
    const data = { x: [1, 50], y: [1000, 3e7], values: [[1, 29], [38, 50]] };
    const axes = { x: { type: 'log' }, y: { type: 'sqrt' }, z: { type: 'log' } };
    expect(texts(layoutChart(chart({ azimuth: -159, elevation: 11, boxHeight: 0.1 }, { width: 292, height: 399, axes, series: [{ ...SLOPE, data }] })))).toEqual(['1', '10', '1', '100']);
  });

  it('writes a label that can be read where the one of an axis is empty', () => {
    const data = { x: [0, 10_000], y: [0, 2000], values: [[1, 4923], [3370, 5000]] };
    const axes = { x: { type: 'sqrt', ticks: [5060, { value: 6490, label: '' }] }, y: { type: 'sqrt' }, z: { type: 'log', format: { suffix: ' m' } } };
    expect(texts(layoutChart(chart({ azimuth: 315, elevation: 11, boxHeight: 0.3 }, { width: 342, height: 273, axes, series: [{ ...SLOPE, data }] })))).toContain('5,060');
  });

  // The last label of x reaches into the title of y, which runs along its axis, or stands level where y is short.
  it.each([
    ['in small type', 10, { azimuth: 225, elevation: 20, boxHeight: 2 }, {}, ['0 degrees', '20,000,000 degrees']],
    ['in type of the usual size', 12, { azimuth: 315, elevation: 20, boxHeight: 1 }, { width: 480, height: 360 }, ['0 degrees', '20,000,000 degrees']],
    ['in large type', 24, { azimuth: 225, elevation: 20 }, { width: 800, height: 600 }, ['0 degrees', '10,000,000 degrees', '20,000,000 degrees']],
    ['that stands level', 12, { azimuth: 225, elevation: 20, boxHeight: 2 }, {}, ['0 degrees', '20,000,000 degrees']],
    ['by its lower half only', 12, { azimuth: 315, elevation: 20 }, { width: 480, height: 360 }, ['0 degrees', '10,000,000 degrees', '20,000,000 degrees']],
    ['by its end only', 12, { azimuth: 195, elevation: 20 }, {}, ['0 degrees', '10,000,000 degrees', '20,000,000 degrees']],
  ])('leaves out a label that would lie on a title %s', (_, fontSize, from, options, written) => {
    const axes = { x: { ...inUnits(' degrees'), title: 'Longitude' }, y: { type: 'linear', title: 'Distance from the shore' }, z: { type: 'linear', title: 'Height' } };
    const layout = layoutChart(chart(from, { fontSize, axes, series: [slopeTo(3e7, 30)], ...options }));
    expect([textsOnEachOther(layout), inDegrees(layout)]).toEqual([[], written]);
  });

  // All that has room: a title takes no more than its own box, turned and cut short as it is, and a label left out takes none.
  it.each([
    ['above a title that rises', 16, { azimuth: 300, elevation: 10 }, { width: 480, height: 360 }, titled('Longitude', SHORE, 'Height', { y: ' degrees' }), [3e7, 3e7], ['0', '0 degrees', '50', '100']],
    ['past titles that are cut short', 24, { azimuth: 345, elevation: 45 }, {}, titled(SHORE, `${SHORE}, along the coast`, 'Height', { y: ' degrees' }), [30, 3e7], ['0', '0 degrees', '20']],
    ['past the end of a short title', 24, { azimuth: 345, elevation: 45, boxHeight: 1 }, { width: 480, height: 360 }, titled('Longitude', 'Latitude', 'Height', { y: ' degrees' }), [3e7, 3e7], ['0', '0 degrees', '100']],
    ['but on the title of x', 16, { azimuth: 15, elevation: 10, boxHeight: 2 }, { width: 480, height: 360 }, titled(SHORE, 'Latitude', 'Height', { y: ' degrees' }), [3e7, 3e7], ['0', '50', '0', '100']],
    ['but on the title of z', 24, { azimuth: 195, elevation: 30, boxHeight: 2 }, { width: 400, height: 600 }, titled('Longitude', 'Latitude', 'Height above the sea', { y: ' degrees' }), [3e7, 30], ['0', '20 degrees', '60', '0', '20', '40', '80', '100']],
    ['where another was left out', 24, { azimuth: 60, elevation: 20 }, { width: 480, height: 360 }, titled('Longitude', SHORE, 'Height', { x: ' degrees' }), [3e7, 30], ['50', '20', '0', '40']],
  ])('writes the labels that have room %s', (_, fontSize, from, options, axes, [east, north], written) => {
    const layout = layoutChart(chart(from, { fontSize, axes, series: [slopeTo(east!, north!)], ...options }));
    // The three titles are written last.
    expect([textsOnEachOther(layout), texts(layout).slice(0, -3)]).toEqual([[], written]);
  });

  // The box comes out smaller than the one that they were measured for, and the titles of x and y met in front of its near corner.
  it.each([
    ['of the usual size', 12, { azimuth: 40, elevation: 10 }, { width: 480, height: 600 }, 233.8],
    ['of 18 units', 18, { azimuth: 200, elevation: 10 }, { width: 480, height: 360 }, 235.3],
  ])('keeps two long titles apart in type %s, round a box as large as there is room for', (_, fontSize, from, size, floor) => {
    const spec = chart(from, { fontSize, ...size, axes: LONG_TITLES, series: [slopeTo(3e7, 30)] });
    expect([textsOnEachOther(layoutChart(spec)), widthOfFloor(spec)]).toEqual([[], expect.closeTo(floor, 0)]);
  });

  // It comes out smaller here too, but its titles are not in each other's way. Measured again, the floor would be 282 wide.
  it('draws the box as large as it was where no title is in the way of another', () => {
    const view = { azimuth: 290, elevation: 30, boxHeight: 0.7 };
    expect(widthOfFloor(chart(view, { fontSize: 18, width: 560, height: 680, axes: LONG_TITLES, series: [slopeTo(3e7, 30)] }))).toBeCloseTo(369, 0);
  });

  it('keeps no room for a title without a letter', () => {
    expect(texts(crowdedIn({ title: '' }))).toEqual(texts(crowdedIn({})));
  });

  // x has ticks at every tenth of 2, and room for five of their labels.
  it('writes no other label where those of an axis are clear', () => {
    const tenths = { ...STEPS, x: { type: 'linear', step: 0.1, format: { suffix: ' m' } } };
    expect(upZ(layoutChart(chart({}, { axes: { ...tenths, z: { type: 'linear', hidden: true } } })))).toEqual(['0.0 m', '0.5 m', '1.0 m', '1.5 m', '2.0 m']);
  });

  // Seen from low down, a label is wide beside how deep the floor is.
  it.each([
    ['z', '3,000', 0],
    ['x', '1', 6],
  ])('keeps the labels of %s their gap away from it', (_, text, line) => {
    expect(clearance(layoutChart(chart({ elevation: 10 }, { axes: STEPS })), text, line)).toBeGreaterThanOrEqual(GAP);
  });

  it.each([300, 315, 330, 345])('writes a label on each axis at %i°, where two of them want the same place', (azimuth) => {
    const written = texts(layoutChart(chart({ azimuth, elevation: 10 }, CROWDED)));
    expect(written).toEqual(expect.arrayContaining([expect.stringMatching(/^1[0,]*$/), expect.stringMatching(/°C$/), expect.stringMatching(/^(2026|2027|[A-Z][a-z]{2})$/)]));
  });

  // The long label is not written, as z is too short then for all five. Without room for it z would be long enough, and
  // start at 53.
  it('keeps room for a label that it leaves out', () => {
    const layout = layoutChart(chart({}, { axes: { ...AXES, z: lettersUpZ(36) }, width: 400, height: 400 }));
    expect(linesIn(layout, INK)[0]![0][0]).toBeGreaterThan(300);
  });

  // At 30° x rises to the right and y to the left. Half a turn on, both run the other way, and their titles do not.
  it.each([30, 210])('turns each title along its axis at %i°, never on its head', (azimuth) => {
    expect(turns(chart({ azimuth }, { axes: TITLED }))).toEqual([-90, expect.closeTo(-16, 0), expect.closeTo(41, 0)]);
  });

  // The first two rules are those of x at 0: along the floor, and up the wall behind.
  it('draws the rules up the wall behind', () => {
    const [onFloor, onWall] = linesIn(layoutChart(chart({}, { axes: STEPS })), GRID);
    expect([onWall![0], onWall![1][1] < onWall![0][1]]).toEqual([onFloor![1], true]);
  });

  // At 30° the far corner of the floor is where x and y end. z has its rules along the two far sides, from corner to corner.
  it('draws the rules of z along the walls behind', () => {
    const rules = linesIn(layoutChart(chart({}, { axes: STEPS })), GRID);
    const [lastOfX, lastOfY] = [rules[4]!, rules[10]!];
    expect([rules[12]![1], rules[13]![1]]).toEqual([lastOfX[1], lastOfY[1]]);
  });

  // Seen from the front, the ticks of z go to the left and those of x down.
  it('draws the ticks away from the box', () => {
    const lines = linesIn(layoutChart(chart({ azimuth: 0 }, { axes: STEPS })), INK);
    const [[fromZ, toZ], [fromX, toX]] = [lines[1]!, lines[7]!];
    expect([toZ[0] - fromZ[0], toX[1] - fromX[1]]).toEqual([expect.closeTo(-5, 1), expect.closeTo(5, 1)]);
  });

  it('writes a title level where its axis is too short for it', () => {
    expect(turns(chart({ azimuth: 0, elevation: 10 }, { axes: TITLED, width: 420, height: 300 }))).toEqual([-90, 0, 0]);
  });

  it('writes a title level whole, where a title along its axis would be cut short', () => {
    expect(texts(layoutChart(chart({ azimuth: 0, elevation: 10 }, { axes: TITLED, width: 420, height: 300 })))).toContain('Northwards');
  });

  it('cuts a title short that stands level, at a quarter of the width', () => {
    const long = { ...TITLED, x: { type: 'linear', title: 'Eastwards from the western gate of the town, in steps' } };
    expect(cutWidth(layoutChart(chart({ azimuth: 0, elevation: 10 }, { axes: long, width: 300, height: 240 })))).toBeLessThanOrEqual(300 / 4);
  });

  it('draws nothing of a hidden axis', () => {
    const layout = layoutChart(chart({}, { axes: { ...STEPS, z: { type: 'linear', hidden: true, title: 'Up' } } }));
    // Left are x and y, with three ticks each, and two rules at each tick.
    expect([upZ(layout), linesIn(layout, INK).length, linesIn(layout, GRID).length]).toEqual([[], 8, 12]);
  });

  it('keeps no room for the labels and the title of a hidden axis', () => {
    const [long, hidden] = [{ ...lettersUpZ(20), title: 'Up' }, { ...lettersUpZ(20), title: 'Up', hidden: true }];
    expect(widthOfFloor(chart({}, { axes: { ...AXES, z: hidden } }))).toBeGreaterThan(1.3 * widthOfFloor(chart({}, { axes: { ...AXES, z: long } })));
  });

  it('leaves out the rules of an axis without a grid', () => {
    const bare = { ...STEPS, z: { ...STEPS.z, grid: false } };
    // One on each of the two walls at each of its five ticks.
    expect(layoutChart(chart({}, { axes: STEPS })).nodes.length - layoutChart(chart({}, { axes: bare })).nodes.length).toBe(10);
  });

  it('starts a box at the fixed ends of its axes', () => {
    const fixed = { ...AXES, z: { type: 'linear', min: -5000, max: 5000, step: 5000, format: { suffix: ' m' } } };
    expect(upZ(layoutChart(chart({}, { axes: fixed })))).toEqual(['-5,000 m', '0 m', '5,000 m']);
  });

  it('shows the heights that are given, and no 0 for a gap', () => {
    const inMetres = { ...AXES, z: { type: 'linear', format: { suffix: ' m' } } };
    const data = { x: [0, 1, 2], y: [0, 1], values: [[510, 520, null], [530, 540, 590]] };
    expect(upZ(layoutChart(chart({}, { axes: inMetres, series: [{ ...SLOPE, data }] })))).toEqual(['500 m', '520 m', '540 m', '560 m', '580 m', '600 m']);
  });

  it.each([
    ['an elevation that closes the walls up', { view: { elevation: 85 } }, 'view.elevation must be a number from 10 to 80, got 85'],
    ['an elevation that closes the floor up', { view: { elevation: 5 } }, 'view.elevation must be a number from 10 to 80, got 5'],
    ['more than a whole turn', { view: { azimuth: 361 } }, 'view.azimuth must be a number from -360 to 360, got 361'],
    ['a box too flat', { view: { boxHeight: 0 } }, 'view.boxHeight must be a number from 0.1 to 2, got 0'],
    ['a height by its name in pixels', { view: { height: 1 } }, 'view has an unknown key, "height"'],
    ['a band axis', { axes: { ...AXES, x: { type: 'band', categories: ['a'] } } }, 'axes.x.type must be "linear", "log", "sqrt" or "time", got "band"'],
    ['a step on a log axis', { axes: { ...AXES, z: { type: 'log', step: 2 } } }, 'axes.z has an unknown key, "step"'],
    ['heights in per cent', { axes: { ...AXES, z: { type: 'linear', percent: true } } }, 'axes.z has an unknown key, "percent"'],
    ['heights that are times', { axes: { ...AXES, z: { type: 'time' } } }, 'axes.z.type must be "linear", "log" or "sqrt", got "time"'],
    ['labels turned by hand', { axes: { ...AXES, x: { type: 'linear', labelAngle: 45 } } }, 'axes.x has an unknown key, "labelAngle"'],
    ['a floor without y', { axes: { x: LINEAR } }, 'axes.y is missing'],
    ['data past a fixed end', { axes: { ...AXES, z: { type: 'linear', max: 3000 } } }, 'axes.z.max is 3000, but the data reach 5000'],
    ['annotations', { annotations: [] }, 'annotations needs a Cartesian chart'],
    // Room is kept for every label, whether it is shown or not.
    ['a label that leaves no room for the box', { axes: { ...AXES, z: lettersUpZ(50) }, width: 400, height: 400 }, 'a 400 × 400 chart leaves no room for the plot after its title, legend and labels'],
    // The titles of the floor have no room then either, and are not to blame.
    ['a label wider than the chart, beside titles', { axes: { ...TITLED, z: lettersUpZ(99) }, width: 480, height: 400 }, 'a 480 × 400 chart leaves no room for the plot after its title, legend and labels'],
    ['a title of the colour axis too long for a narrow chart', { axes: { x: LINEAR, y: LINEAR }, colorAxis: { ...LINEAR, title: 'Metres' }, width: 110, height: 300 }, 'colorAxis.title does not fit even cut short'],
    ['a chart too small for its labels', { width: 40, height: 30 }, 'a 40 × 30 chart leaves no room for the plot after its title, legend and labels'],
  ])('rejects %s', (_, options, message) => {
    expect(laying(chart({}, options))).toThrow(`Invalid chart: ${message}`);
  });

  it.each([
    ['a flat chart', { axes: { x: LINEAR, y: LINEAR }, series: [{ type: 'scatter', name: 'A', data: [[1, 1]] }] }],
    ['a pie', { series: [{ type: 'pie', name: 'A', data: [{ name: 'B', value: 1 }] }] }],
  ])('rejects a view of %s', (_, flat) => {
    expect(laying({ width: 300, height: 200, view: {}, ...flat }))
      .toThrow('Invalid chart: view needs a chart in space: a surface');
  });
});
