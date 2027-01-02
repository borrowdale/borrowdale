import '../../core/test/support/forbid-unportable-calls.js';
import { describe, expect, it } from 'vitest';
import { layoutMap, type ChartLayout, type MapSpec } from '@borrowdale/geo';
import { countries } from '@borrowdale/geo/countries-110m';
import { BLACK_TO_WHITE, filledIn, fills, GREY, legendShapes, lines, near, reach, shapes, strokedIn, textsOn, titles, withHole, written } from './support/layout.js';
import { cases } from './support/cases.js';
import { mapOf, ROW, square } from './support/squares.js';

const PALE = '#a8a8a8';
const ORANGE = '#e69f00';
const sizes = (data: unknown, own: object = {}) => ({ type: 'cartogram', name: 'Sheep', data, ...own });
const drawing = (series: object[], extra: object = {}) => () => layoutMap({
  width: 600, height: 300, map: ROW, sphere: false, graticule: false, projection: { type: 'azimuthalEqualArea', rotate: [-15, -5] }, fit: 'map', series, ...extra,
} as unknown as MapSpec);
const draw = (series: object[], extra: object = {}) => drawing(series, extra)();
const colored = (data: unknown, extra: object = {}, own: object = {}) => draw([sizes(data, { size: { title: 'Sheep' }, ...own })], { legend: 'none', colorAxis: BLACK_TO_WHITE, ...extra });
/** How far the shapes filled in `fill` reach, across and down. */
const spans = (layout: ChartLayout, fill: string) => filledIn(layout, fill).map((shape) => {
  const [left, top, right, bottom] = reach([shape]);
  return { width: right - left, height: bottom - top, middle: (left + right) / 2 };
});
/** A lawn of 100 by 100 units with ponds on it, each as dense as the lawn and so drawn as large as it is, unless `sizes` says else. */
const garden = (ponds: string[], own: object = { type: 'cartogram', name: 'Area' }, sizes = ponds.map(areaOf)) => layoutMap({
  width: 300, height: 300, legend: 'none',
  map: { type: 'Plan', regions: [{ id: 'lawn', path: 'M0 0H100V100H0Z' }, ...ponds.map((path, i) => ({ id: `pond ${i}`, path }))] },
  series: [{ ...own, data: [['lawn', 10_000], ...sizes.map((size, i) => [`pond ${i}`, size])] }],
} as unknown as MapSpec);
/** The area of a box written as `M0 0H1V1H0Z`. */
function areaOf(path: string): number {
  const [left, top, right, bottom] = path.match(/\d+/g)!.map(Number) as [number, number, number, number];
  return (right - left) * (bottom - top);
}
// 21 of 2 by 2 units along the upper edge.
const SPECKS = Array.from({ length: 21 }, (_, i) => `M${4 * i} 1H${4 * i + 2}V3H${4 * i}Z`);
/** How far the first shape of each mark with a tooltip reaches: its land, then the region on it. */
const marked = (layout: ChartLayout, title: string) =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' && node.title === title ? [reach(shapes({ ...layout, nodes: [node] }).slice(0, 1))] : []));
const ALL = [['a', 400], [2, 100], ['c', 25]];
const EUROPE = cases.find(({ name }) => name === 'europe-by-people')!.spec;
/** The tooltips of land with a size and no shape on it: each region with a shape has its tooltip twice. */
function withoutShape(layout: ChartLayout): string[] {
  const told = titles(layout);
  return told.filter((title, i) => told.indexOf(title) === i && told.lastIndexOf(title) === i && !title.endsWith('no value'));
}

describe('a map of sizes', () => {
  it('draws each region as large as its size, where it lies', () => {
    const [a, b, c] = spans(draw([sizes(ALL)]), ORANGE) as [Span, Span, Span];
    const [, land] = spans(draw([sizes(ALL)]), '#ffffff') as [Span, Span];

    expect(a.width / b.width).toBeCloseTo(2, 1);
    expect(b.width / c.width).toBeCloseTo(2, 1);
    expect(b.middle).toBeCloseTo(land.middle, 0);
  });

  it('draws it over blank land with pale borders, and outlines it', () => {
    const layout = draw([sizes(ALL)], { style: { stroke: '#ff0000' } });

    expect(fills(layout)).toEqual(['#ffffff', '#ffffff', '#ffffff', ORANGE, ORANGE, ORANGE]);
    expect(lines(layout, PALE, 0.75)).toHaveLength(3);
    expect(lines(layout, '#ff0000', 0.75)).toHaveLength(3);
    expect(lines(draw([sizes(ALL)], { borders: 'coast' }), PALE, 0.75)).toHaveLength(1);
    expect(lines(draw([sizes(ALL)], { borders: 'none' }), PALE, 0.75)).toEqual([]);
    expect(strokedIn(draw([sizes(ALL)], { borders: 'none' }), ORANGE)).toEqual([]);
    expect(lines(draw([sizes(ALL)], { borders: 'none' }), '#333', 0.75)).toHaveLength(3);
  });

  // On a dark page a hairline between two countries would show the border that is left out.
  it('closes the gaps in the land where no border covers them', () => {
    expect(lines(draw([sizes(ALL)], { borders: 'coast' }), '#ffffff', 1)).toHaveLength(2);
    expect(lines(draw([sizes(ALL)]), '#ffffff', 1)).toEqual([]);
  });

  it('leaves the land blank whatever the style of the map', () => {
    expect(fills(draw([sizes(ALL)], { style: { fill: '#ff0000' } }))).toEqual(['#ffffff', '#ffffff', '#ffffff', '#ff0000', '#ff0000', '#ff0000']);
    expect(fills(draw([sizes(ALL)], { style: { fillStyle: 'hachure' } }))).toEqual(['#ffffff', '#ffffff', '#ffffff']);
  });

  it('says the size in the tooltip of the region and of its land', () => {
    expect(titles(draw([sizes([['a', 1400], [2, 100], ['c', 25]], { size: { format: { suffix: ' sheep' } } })])))
      .toEqual(['Ay: 1,400 sheep', 'Bee: 100 sheep', 'c: 25 sheep', 'Ay: 1,400 sheep', 'Bee: 100 sheep', 'c: 25 sheep']);
  });

  it.each([
    ['null', [['a', 400], [2, null]], ['Ay: 400', 'Bee: no value', 'c: no value', 'Ay: 400']],
    ['0', [['a', 400], [2, 0], ['c', 0]], ['Ay: 400', 'Bee: 0', 'c: 0', 'Ay: 400']],
    ['0 everywhere', [['a', 0], [2, 0], ['c', 0]], ['Ay: 0', 'Bee: 0', 'c: 0']],
    ['a size too small to be drawn', [['a', 400], [2, 0.001], ['c', 1]], ['Ay: 400', 'Bee: 0.001', 'c: 1', 'Ay: 400', 'c: 1']],
  ])('leaves the land blank, with its tooltip, for %s', (_, data, expected) => {
    expect(titles(draw([sizes(data)]))).toEqual(expected);
  });

  it('has a colour of its own, or a fill', () => {
    expect(fills(draw([sizes(ALL, { color: '#123456' })])).slice(3)).toEqual(['#123456', '#123456', '#123456']);
    expect(fills(draw([sizes(ALL, { color: '#123456', style: { fill: '#654321' } })])).slice(3)).toEqual(['#654321', '#654321', '#654321']);
  });

  it('writes names and sizes on the regions that have room for them', () => {
    expect(textsOn(draw([sizes(ALL)], { labels: 'name' }))).toEqual(['Ay', 'Bee', 'c']);
    expect(textsOn(draw([sizes(ALL)], { labels: 'value' }))).toEqual(['400', '100', '25']);
  });

  it('draws the larger first, and those of one size in the order of the map', () => {
    expect(titles(draw([sizes([['c', 100], ['a', 25], [2, 400]])])).slice(3)).toEqual(['Bee: 400', 'c: 100', 'Ay: 25']);
    expect(titles(draw([sizes([['c', 5], [2, 5], ['a', 5]])])).slice(3)).toEqual(['Ay: 5', 'Bee: 5', 'c: 5']);
  });

  describe('with smaller regions on a larger one', () => {
    it('keeps its name clear of them', () => {
      const layout = garden(['M20 40H80V60H20Z']);
      const [lawn, pond] = written(layout);

      expect([lawn!.text, pond!.text]).toEqual(['lawn', 'pond 0']);
      // Above the pond, which lies on the middle of the lawn.
      expect(lawn!.box.y + lawn!.box.height).toBeLessThan(reach(filledIn(layout, ORANGE).slice(1))[1]);
    });

    it('leaves its name out where they leave it no room', () => {
      expect(textsOn(garden(['M1 1H99V99H1Z']))).toEqual(['pond 0']);
    });

    it('finds room beside many of them', () => {
      expect(textsOn(garden(SPECKS))).toEqual(['lawn']);
    });

    // It takes nearly all of the lawn on the map, and a third of its width and height once it is as large as its size.
    it('keeps it clear of them as they are drawn, not of their land', () => {
      expect(textsOn(garden(['M1 1H99V99H1Z'], undefined, [1_000]))).toEqual(['lawn', 'pond 0']);
    });

    // There a region laid over another is a fault of the map.
    it('does so on no other map', () => {
      const [lawn] = written(garden(['M20 40H80V60H20Z'], { type: 'choropleth', name: 'Depth' }));

      expect(lawn!.text).toBe('lawn');
      expect(lawn!.box.y + lawn!.box.height / 2).toBeCloseTo(150, -1);
    });
  });

  it('shows its name in a legend where one is asked for', () => {
    expect(draw([sizes(ALL)]).labels).toEqual([]);
    expect(draw([sizes(ALL)], { legend: 'top' }).labels).toEqual(['Sheep']);
    expect(legendShapes(draw([sizes(ALL)], { legend: 'top' }))[0]!.paths).toMatchObject([{ fill: ORANGE }, { stroke: '#333' }]);
    expect(legendShapes(draw([sizes(ALL, { style: { fill: '#654321' } })], { legend: 'top' }))[0]!.paths[0]!.fill).toBe('#654321');
  });

  // Two parts of the first room share a wall, and the lower has a hole: 72, 60 and 12 square units, beside a room of 128.
  it('draws the parts and the holes of a room of a plan by all of its area', () => {
    const rooms = { type: 'Plan', regions: [{ id: 'a', path: 'M0 6H10V14H0Z M0 6H10V0H0Z M4 8V12H6V8Z M0 20H2V14H0Z' }, { id: 'b', path: 'M20 0H36V8H20Z' }] };
    const layout = drawing([sizes([['a', 33], ['b', 32]])], { map: rooms, projection: undefined, sphere: undefined, graticule: undefined, style: { roughness: 0 } })();
    const [lower, upper, small, whole] = spans(layout, ORANGE) as [Span, Span, Span, Span];

    expect(lower.width / upper.width).toBeCloseTo(1, 2);
    expect(lower.height / upper.height).toBeCloseTo(8 / 6, 2);
    expect(small.width / upper.width).toBeCloseTo(0.2, 2);
    expect((upper.width * upper.height) / (whole.width * whole.height)).toBeCloseTo(((60 / 144) * 33) / 32, 2);
    expect(withHole({ ...layout, nodes: layout.nodes.slice(-4) })).toHaveLength(1);
  });

  // Of the square on the right, a third is in view. All of its area counts.
  it('draws a region partly in view inside that part, by all of its area', () => {
    const cut = { fit: { west: 0, south: 0, east: 12, north: 10 }, width: 400, projection: { type: 'azimuthalEqualArea', rotate: [-5, -5] } };
    const [a, b] = spans(draw([sizes([['a', 100], [2, 4]])], cut), ORANGE) as [Span, Span];

    expect(a.width / b.width).toBeCloseTo(5, 0);
    expect(b.middle + b.width / 2).toBeLessThan(390);
  });

  // At each size there are countries whose centre lies far outside the drawing: Russia is the largest of them.
  it.each([[800, 460], [760, 600], [400, 400]])('leaves no country in view without its shape, at %d × %d units', (width, height) => {
    expect(withoutShape(layoutMap({ ...EUROPE, width, height }))).toEqual([]);
  });

  it('is measured against regions in view alone', () => {
    const far = mapOf(square('a', 'Ay', [0, 0, 10, 10]), square('b', 'Bee', [120, 0, 121, 1]));
    const view = { map: far, fit: { west: 0, south: 0, east: 10, north: 10 } };

    expect(draw([sizes([['a', 1], ['b', 1000]])], view)).toEqual(draw([sizes([['a', 1]])], view));
  });

  // The turn of the globe puts the edge of the map through the middle region.
  it('shrinks the pieces of a region that the edge of the map cuts, each where it lies', () => {
    const layout = draw([sizes([['a', 100], [2, 1], ['c', 100]])], { projection: { type: 'equalEarth', rotate: [165, 0] }, fit: 'sphere' });
    const [west, east] = spans(layout, ORANGE).slice(-2) as [Span, Span];

    expect(west.middle).toBeLessThan(50);
    expect(east.middle).toBeGreaterThan(550);
  });

  // Bangladesh has more people to its area than any other country in view.
  it('draws the densest country at its full size', () => {
    const view = { map: countries, fit: { west: 65, south: 5, east: 100, north: 37 }, projection: { type: 'azimuthalEqualArea', rotate: [-80, -20] } };
    const [land, shape] = marked(draw([sizes([['BGD', 175], ['IND', 1464]])], view), 'Bangladesh: 175');

    expect(shape).toEqual(near(land!, 0));
  });

  it('draws the rooms of a plan too', () => {
    const plan = { type: 'Plan', regions: [{ id: 'a', path: 'M0 0H100V100H0Z' }, { id: 'b', path: 'M100 0H200V100H100Z' }] };
    const [a, b] = spans(draw([sizes([['a', 4], ['b', 1]])], { map: plan, projection: undefined, sphere: undefined, graticule: undefined, labels: 'none' }), ORANGE) as [Span, Span];

    expect(a.width / b.width).toBeCloseTo(2, 1);
  });
});

describe('sizes with a value', () => {
  it('are coloured by it, and say both by name', () => {
    const layout = colored([['a', 400, 0], [2, 100, 5], ['c', 25, 10]], { colorAxis: { ...BLACK_TO_WHITE, title: 'Age' } });

    expect(fills(layout).slice(3)).toEqual(['#000000', '#808080', '#ffffff']);
    expect(titles(layout).slice(3)).toEqual(['Ay: Sheep 400, Age 0', 'Bee: Sheep 100, Age 5', 'c: Sheep 25, Age 10']);
    expect(titles(colored([['a', 400, 0]]))[0]).toBe('Ay: Sheep 400, 0');
  });

  it('are hatched in grey without one, which the legend shows', () => {
    const layout = colored([['a', 400, 0], [2, 100, null], ['c', null, 3]], { legend: undefined });

    expect(titles(layout)).toEqual(['Ay: Sheep 400, 0', 'Bee: Sheep 100, no value', 'c: Sheep no value, 3', 'Ay: Sheep 400, 0', 'Bee: Sheep 100, no value']);
    expect(strokedIn(layout, GREY)).toHaveLength(2);
    expect(layout.labels).toEqual(['0', '10', 'no value']);
    expect(colored([['a', 400, 0], [2, null, null]], { legend: undefined }).labels).toEqual(['0', '10']);
  });

  it('write both on the regions, and the size alone without a value', () => {
    expect(textsOn(colored([['a', 400, 0], [2, 100, 5], ['c', 100, null]], { labels: 'value' }))).toEqual(['400, 0', '100, 5', '100']);
  });

  it('are as regions left out where they have neither', () => {
    expect(colored([['a', 400, 0], [2, null, null]])).toEqual(colored([['a', 400, 0]]));
  });

  it('leave out rows that match nothing where the series says so, off the colour axis and the sizes', () => {
    const own = { size: { title: 'Sheep' }, unmatched: 'leave-out' };

    expect(draw([sizes([['a', 1, 1], [2, 2, 3], ['x', 1e6, 1000]], own)], { colorAxis: { type: 'linear' } })).toEqual(draw([sizes([['a', 1, 1], [2, 2, 3]], own)], { colorAxis: { type: 'linear' } }));
  });

  it('may be yet to come, with their colour axis', () => {
    expect(draw([sizes([])], { colorAxis: BLACK_TO_WHITE }).labels).toEqual(['0', '10']);
    expect(titles(draw([sizes([])], { colorAxis: BLACK_TO_WHITE }))).toEqual(['Ay: no value', 'Bee: no value', 'c: no value']);
  });
});

describe('a series of sizes', () => {
  it.each([
    ['a size below 0', [sizes([['a', -1]])], {}, 'series[0].data[0][1] must be a number from 0 to 1e15 or null, got -1'],
    ['a row without a size', [sizes([['a']])], {}, 'series[0].data[0] must be an [id, size] array, got ["a"]'],
    ['a value in some rows alone', [sizes([['a', 1], [2, 1, 5]])], {}, 'series[0].data[1] must be an [id, size] array, got [2, 1, 5]'],
    ['a row without the value that others have', [sizes([['a', 1, 5], [2, 1]])], {}, 'series[0].data[1] must be an [id, size, value] array, got [2, 1]'],
    ['values beside sizes without a title', [sizes([['a', 1, 5]])], {}, 'series[0].size is missing'],
    ['values beside sizes whose title is left out', [sizes([['a', 1, 5]], { size: {} })], {}, 'series[0].size.title is missing'],
    ['an unknown key of the size', [sizes(ALL, { size: { unit: 'km' } })], {}, 'series[0].size has an unknown key, "unit"'],
    ['another series beside it', [sizes(ALL.slice(0, 1)), { type: 'regions', name: 'G', data: [2] }], {}, 'series[1] is a regions series, which cannot share a map with series[0], a cartogram series'],
    ['itself beside another series', [{ type: 'regions', name: 'G', data: [2] }, sizes(ALL.slice(0, 1))], {}, 'series[1] is a cartogram series, which cannot share a map with series[0], a regions series'],
    ['a colour axis without values', [sizes(ALL)], { colorAxis: BLACK_TO_WHITE }, 'colorAxis needs a series coloured by value: choropleth, hexbin, density, or cartogram, points, bubble, spike, route or flow with a value in its rows'],
    ['a colour beside values', [sizes([['a', 1, 5]], { size: { title: 'S' }, color: '#ff0000' })], {}, 'series[0].color is not allowed: the colour axis colours it by value'],
    ['a colour of the land', [sizes(ALL)], { color: '#ff0000' }, 'color is not allowed: series[0] leaves the land blank'],
    ['a stroke of its own', [sizes(ALL, { style: { stroke: '#ff0000' } })], {}, 'series[0].style.stroke is not allowed: outlines are drawn in the style of the map'],
    ['a projection that bends areas', [sizes(ALL)], { projection: { type: 'mercator' } }, 'projection must keep areas in proportion for series[0], a cartogram series: equalEarth, azimuthalEqualArea or conicEqualArea, got mercator'],
  ])('refuses %s', (_, series, extra, problem) => {
    expect(drawing(series, extra)).toThrow(`Invalid chart: ${problem}`);
  });

  it.each(['equalEarth', 'azimuthalEqualArea', 'conicEqualArea'])('takes %s', (type) => {
    expect(drawing([sizes(ALL)], { projection: { type } })).not.toThrow();
  });
});

type Span = ReturnType<typeof spans>[number];
