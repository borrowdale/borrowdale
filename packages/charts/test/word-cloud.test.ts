import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartLayout, type ChartSpec, type WordCloudSeries, type WordCloudShape, type WordCloudWord } from '@borrowdale/charts';
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import type { TextNode } from '../src/drawing.js';
import { PAD } from '../src/frame.js';
import { legendEntries } from '../src/layout.js';
import { checkChart } from '../src/validate.js';
import { labelsOutside, laying, overlappingTexts, shapesOf, titles } from './support/layout.js';

/** A word cloud on a `width` by `height` chart with no title or legend, its words `data`, with `options` beside them. */
function cloud(data: readonly unknown[], options: object = {}, width = 400, height = 300): ChartSpec {
  return { width, height, legend: 'none', series: [{ type: 'wordCloud', name: 'Words', data, ...options }] } as ChartSpec;
}
/** Words `w0`, `w1` and so on, of the values given. */
const valued = (values: readonly number[]) => values.map((value, i) => ({ name: `w${i}`, value }));
const COMMUTE = [
  { name: 'bus', value: 62, group: 'public' }, { name: 'train', value: 55, group: 'public' }, { name: 'bike', value: 48, group: 'active' },
  { name: 'walk', value: 44, group: 'active' }, { name: 'car', value: 40 }, { name: 'tram', value: 26, group: 'public' },
  { name: 'scooter', value: 21, group: 'active' }, { name: 'metro', value: 19, group: 'public' }, { name: 'carpool', value: 15 },
  { name: 'ferry', value: 12, group: 'public' }, { name: 'taxi', value: 11 }, { name: 'run', value: 10, group: 'active' },
  { name: 'coach', value: 9, group: 'public' }, { name: 'motorbike', value: 8 }, { name: 'skate', value: 6, group: 'active' },
  { name: 'van', value: 5 }, { name: 'cable car', value: 4, group: 'public' }, { name: 'boat', value: 3, group: 'public' },
];
const words = (layout: ChartLayout): TextNode[] =>
  layout.nodes.flatMap((node) => (node.kind === 'mark' ? node.nodes.filter((child): child is TextNode => child.kind === 'text') : []));
/** The text written for `word`. */
const written = (layout: ChartLayout, word: string) => words(layout).find((text) => text.text.text === word)!;
const sizeOf = (layout: ChartLayout, word: string) => written(layout, word).text.fontSize;
const turnOf = (layout: ChartLayout, word: string) => written(layout, word).text.rotate;
const colorOf = (layout: ChartLayout, word: string) => written(layout, word).fill;
const pivotOf = (layout: ChartLayout, word: string) => written(layout, word).text.pivot;
/** A written word's layout box turned about its pivot, as its corners. */
function corners({ text: { box, rotate, pivot: [px, py] } }: TextNode): Point[] {
  const [c, s] = [cos((rotate * Math.PI) / 180), sin((rotate * Math.PI) / 180)];
  return ([[box.x, box.y], [box.x + box.width, box.y], [box.x + box.width, box.y + box.height], [box.x, box.y + box.height]] as const)
    .map(([x, y]): Point => [px + (x - px) * c - (y - py) * s, py + (x - px) * s + (y - py) * c]);
}
/** How far apart two convex outlines are along the direction where they are farthest apart: below 0 where they overlap. */
function apart(a: readonly Point[], b: readonly Point[]): number {
  const normals = [a, b].flatMap((outline) => [0, 1].map((i): Point => {
    const [[x0, y0], [x1, y1]] = [outline[i]!, outline[i + 1]!];
    const length = Math.hypot(x1 - x0, y1 - y0);
    return [(y0 - y1) / length, (x1 - x0) / length];
  }));
  return Math.max(...normals.map(([nx, ny]) => {
    const [as, bs] = [a, b].map((outline) => outline.map(([x, y]) => x * nx + y * ny));
    return Math.max(Math.min(...bs!) - Math.max(...as!), Math.min(...as!) - Math.max(...bs!));
  }));
}
/**
 * The least room left between two written words, less the gap they keep, an eighth of each one's font
 * size: 0 or more where every pair keeps its gap.
 */
function leastRoom(layout: ChartLayout): number {
  const all = words(layout);
  return Math.min(...all.flatMap((a, i) => all.slice(i + 1).map((b) => apart(corners(a), corners(b)) - (a.text.fontSize + b.text.fontSize) / 8)));
}
/** How far the farthest corner of a written word lies outside the ellipse inside the plot, as a share of its radii: 1 is on the rim. */
function farthestInEllipse(layout: ChartLayout, width: number, height: number): number {
  const [cx, cy, a, b] = [width / 2, height / 2, width / 2 - PAD, height / 2 - PAD];
  return Math.max(...words(layout).flatMap(corners).map(([x, y]) => Math.hypot((x - cx) / a, (y - cy) / b)));
}
const legendNames = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.name);
/** A colour's contrast on white, by WCAG 2's relative luminance. */
function contrastOnWhite(hex: string): number {
  const linear = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]! + 0.05);
}
/** Eight groups of one word each, `g0` to `g7`. */
const EIGHT_GROUPS = Array.from({ length: 8 }, (_, i) => ({ name: `w${i}`, value: i + 1, group: `g${i}` }));
/** Seven groups of one word each: the most palette colours a word cloud tells apart. */
const SEVEN_GROUPS = EIGHT_GROUPS.slice(0, 7);
const legendColors = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.paint.color);
/** The palette's seven colours, darkened for text, in the palette's order. */
const TEXT_COLORS = ['#9e6d00', '#3c7da2', '#008763', '#0072b2', '#c35600', '#a46186', '#7f7923'];
/** 30 words, enough at 20 to 60 units to crowd the ellipse inside a 400 by 300 plot. */
const CROWDED = valued(Array.from({ length: 30 }, (_, i) => 30 - i));
/** 20 words, to be written at 12 to 40 units at angles other than a multiple of 45 degrees. */
const TURNED = valued(Array.from({ length: 20 }, (_, i) => 20 - i));
/** Where each written word is written, in the order of the marks. */
const pivots = (layout: ChartLayout) => words(layout).map((text) => text.text.pivot);
/** 300 words, the most a word cloud places. */
const DENSEST = valued(Array.from({ length: 300 }, (_, i) => 300 - i));
/** A word cloud of one series, for a second beside it. */
const ONE = { type: 'wordCloud', name: 'Words', data: valued([1]) };
/** 301 words, the first of them not even an object. */
const PAST_THE_LIMIT = [5, ...valued(Array.from({ length: 300 }, () => 1))];
/**
 * A word cloud whose placing would take 237 million steps, a little past the budget: one word at 18
 * units shrinks in each of 10 rounds while 299 below the 6-unit floor, 274 of them 100 characters long
 * and most at 45 degrees, do not, so each round fails after about 160 words.
 */
const STALLED = {
  width: 1500,
  height: 1500,
  legend: 'none',
  series: [{
    type: 'wordCloud',
    name: 'W',
    fontSizes: [5.9, 18],
    angles: [...Array(11).fill(45), 90],
    shape: 'ellipse',
    data: [
      { name: 'shrinks', value: 3 },
      ...Array.from({ length: 274 }, (_, i) => ({ name: `w${i}_`.padEnd(100, '%'), value: 1.01 })),
      ...Array.from({ length: 25 }, (_, i) => ({ name: `s${i}`, value: 1.01 })),
    ],
  }],
};
/**
 * The word cloud the README documents with the most placing steps, 179 million: 300 words of 100
 * characters at 16 units, turned 45 degrees either way, in an ellipse on a 3000 by 2000 chart.
 */
const SLOWEST = cloud(
  Array.from({ length: 300 }, (_, i) => ({ name: `w${i}_`.padEnd(100, 'mw'), value: 300 - i })),
  { fontSizes: [16, 16], angles: [45, -45], shape: 'ellipse' },
  3000,
  2000,
);
/** A group name of 101 characters, one more than a name may have. */
const LONG_GROUP = 'g'.repeat(101);
/** 13 angles, one more than a word cloud takes. */
const THIRTEEN_ANGLES = Array(13).fill(0);

/** Words that each have their own colour, so the legend has no entries. */
const OWN_COLOURS = [{ name: 'bus', value: 62, color: '#1f77b4' }, { name: 'car', value: 40, color: '#ff7f0e' }];
const legendAt = (legend: string) => layoutChart({ ...cloud(OWN_COLOURS), legend } as ChartSpec);

describe('word cloud', () => {
  // A legend with no entries, as where every word has its own colour, draws nothing and takes no room,
  // wherever it is placed.
  it.each(['right', 'top', 'bottom'])('lays out a word cloud with an empty legend at %s as with none', (legend) => {
    expect(legendAt(legend)).toEqual(legendAt('none'));
  });

  // The public types name a word cloud, a word and a shape.
  it('accepts its public types', () => {
    const word: WordCloudWord = { name: 'bus', value: 3, group: 'public' };
    const shape: WordCloudShape = 'ellipse';
    const series: WordCloudSeries = { type: 'wordCloud', name: 'Words', data: [word], fontSizes: [10, 30], angles: [0, 90], shape };
    expect(layoutChart({ width: 300, height: 200, series: [series] }).labels).toContain('bus');
  });

  it('writes every word above 0, none crossing another', () => {
    const layout = layoutChart(cloud(COMMUTE));
    expect(words(layout)).toHaveLength(18);
    expect(overlappingTexts(layout)).toEqual([]);
  });

  // Upright, each word keeps an eighth of its font size clear on every side.
  it('keeps a gap between words that grows with their size', () => {
    expect(leastRoom(layoutChart(cloud(COMMUTE)))).toBeGreaterThanOrEqual(-0.01);
  });

  // Turned words are kept apart by their turned rectangles, gap and all.
  it('keeps turned words apart by their turned rectangles', () => {
    expect(leastRoom(layoutChart(cloud(COMMUTE, { angles: [0, -45, 45, 90] })))).toBeGreaterThanOrEqual(-0.01);
  });

  // At 30 and -60 degrees each rectangle's own sides give the directions that part it from another:
  // testing one rectangle's sides only, or upright boxes, places these words elsewhere.
  it('places words turned by angles other than multiples of 45 degrees where they were recorded', () => {
    expect(pivots(layoutChart(cloud(TURNED, { angles: [0, 30, -60], fontSizes: [12, 40] })))).toEqual([
      [200, 150], [130.4, 153.15], [272.38, 136.24], [196.7, 92.81], [256.74, 193.9], [163.57, 207.75], [143.54, 91.2],
      [209.61, 223.24], [111.44, 202.67], [247.64, 75.28], [317.13, 166.39], [93.18, 128.37], [294.08, 81.2],
      [77.86, 176.95], [299.7, 203.09], [100.34, 86.65], [250.12, 235.94], [322.99, 130.42], [186.53, 55.55], [239.68, 112.7],
    ]);
  });

  it("writes no word outside a rectangular cloud's plot", () => {
    expect(labelsOutside(layoutChart(cloud(CROWDED, { fontSizes: [20, 60], angles: [0, 90] })))).toBe(0);
  });

  // Placed by the spiral alone, which stays inside the ellipse, the crowded words' corners reach 1.06 of its radii.
  it('writes no word outside the ellipse of an elliptical cloud', () => {
    expect(farthestInEllipse(layoutChart(cloud(CROWDED, { shape: 'ellipse', fontSizes: [20, 60], angles: [0, 90] })), 400, 300)).toBeLessThanOrEqual(1);
    expect(farthestInEllipse(layoutChart(cloud(COMMUTE, { shape: 'ellipse', angles: [0, 90] })), 400, 300)).toBeLessThanOrEqual(1);
  });

  // The most words fill the ellipse to its rim, to 0.9998 of its radii, and no farther.
  it('fills an elliptical cloud to the rim of its ellipse', { timeout: 30_000 }, () => {
    const farthest = farthestInEllipse(layoutChart(cloud(DENSEST, { shape: 'ellipse' }, 800, 600)), 800, 600);
    expect(farthest).toBeLessThanOrEqual(1);
    expect(farthest).toBeGreaterThan(0.999);
  });

  // Words of one value are placed in their order, so the first takes the middle of the plot.
  it('places words of one value in their order', () => {
    const layout = layoutChart(cloud([{ name: 'first', value: 1 }, { name: 'second', value: 1 }]));
    expect(pivotOf(layout, 'first')).toEqual([200, 150]);
  });

  // The 84-unit plot holds the word's 83-unit rectangle, though not the rectangle grown by its gap.
  it('lets a word reach the edge of the plot, its gap kept from other words only', () => {
    expect(sizeOf(layoutChart(cloud([{ name: 'wide', value: 1 }], { fontSizes: [40, 40] }, 100, 120)), 'wide')).toBe(40);
  });

  // In proportion, 1.4 would come out a hair above 200, which the greatest value never passes.
  it('writes the greatest value at the larger size exactly', () => {
    expect(sizeOf(layoutChart(cloud([{ name: 'a', value: 0.1 }, { name: 'b', value: 1.4 }], { fontSizes: [1, 200] })), 'b')).toBe(200);
  });

  it('sizes each word in proportion between the least and the greatest value', () => {
    const layout = layoutChart(cloud(valued([1, 2, 3]), { fontSizes: [10, 30] }));
    expect([sizeOf(layout, 'w0'), sizeOf(layout, 'w1'), sizeOf(layout, 'w2')]).toEqual([10, 20, 30]);
  });

  it('writes every word at the largest size where the values are all one', () => {
    const layout = layoutChart(cloud(valued([5, 5]), { fontSizes: [10, 30] }));
    expect([sizeOf(layout, 'w0'), sizeOf(layout, 'w1')]).toEqual([30, 30]);
  });

  // A word of 0 is not written, and leaves the sizes of the others to the values above 0.
  it('names a word of 0 in its tooltip only', () => {
    const layout = layoutChart(cloud(valued([0, 2, 4]), { fontSizes: [10, 30] }));
    expect(shapesOf(layout, 'w0: 0')).toEqual([]);
    expect([sizeOf(layout, 'w1'), sizeOf(layout, 'w2')]).toEqual([10, 30]);
    expect(titles(layout)).toEqual(['w0: 0', 'w1: 2', 'w2: 4']);
  });

  // In data order, the word of 0 taking its turn too, not in the order the words are placed.
  it('turns the words by the angles in turn, in their order', () => {
    const layout = layoutChart(cloud(valued([0, 1, 3, 2]), { angles: [0, 90] }));
    expect([turnOf(layout, 'w1'), turnOf(layout, 'w2'), turnOf(layout, 'w3')]).toEqual([90, 0, 90]);
  });

  it("defaults to sizes of 12 to 48, upright words and the plot's rectangle", () => {
    expect(checkChart(cloud(valued([1, 2]))).series[0]).toMatchObject({ fontSizes: [12, 48], angles: [0], shape: 'rectangle' });
  });

  // Each palette colour is darkened to 4.5:1 on white for text, in the legend as in the words.
  it('lists the series, for the words in no group, then the groups, in the colours for text', () => {
    const spec = { ...cloud(COMMUTE), legend: 'top' } as ChartSpec;
    expect(legendNames(spec)).toEqual(['Words', 'public', 'active']);
    expect(legendColors(spec)).toEqual(['#9e6d00', '#3c7da2', '#008763']);
  });

  it("writes a word in its own colour, else its group's, else the series'", () => {
    const layout = layoutChart(cloud([{ name: 'a', value: 3, color: '#123456', group: 'g' }, { name: 'b', value: 2, group: 'g' }, { name: 'c', value: 1 }]));
    expect([colorOf(layout, 'a'), colorOf(layout, 'b'), colorOf(layout, 'c')]).toEqual(['#123456', '#3c7da2', '#9e6d00']);
  });

  // A style's fill recolours the words as it does their legend swatches, a series' over the chart's.
  it.each([
    ["the chart's", { ...cloud([{ name: 'a', value: 2, color: '#123456', group: 'g' }, { name: 'b', value: 1 }]), style: { fill: '#ff0000' } }],
    ["the series'", { ...cloud([{ name: 'a', value: 2, color: '#123456', group: 'g' }, { name: 'b', value: 1 }], { style: { fill: '#ff0000' } }), style: { fill: '#00ff00' } }],
  ])('writes every word in %s style fill', (_, spec) => {
    const layout = layoutChart(spec as ChartSpec);
    expect([colorOf(layout, 'a'), colorOf(layout, 'b')]).toEqual(['#ff0000', '#ff0000']);
  });

  // A swatch with no fill shows its outline: in the style's stroke, else in the word's own colour.
  it.each([
    ['no stroke', { fill: 'none' }, ['#3c7da2', '#9e6d00']],
    ['a stroke', { fill: 'none', stroke: '#00ff00' }, ['#00ff00', '#00ff00']],
    ['a stroke of none', { fill: 'none', stroke: 'none' }, ['#3c7da2', '#9e6d00']],
  ])("writes the words in their swatches' outline colour under a fill of none and %s", (_, style, colors) => {
    const layout = layoutChart({ ...cloud([{ name: 'a', value: 2, group: 'g' }, { name: 'b', value: 1 }]), style } as ChartSpec);
    expect([colorOf(layout, 'a'), colorOf(layout, 'b')]).toEqual(colors);
  });

  it("takes the series' stroke over the chart's under a fill of none", () => {
    const spec = { ...cloud([{ name: 'a', value: 2 }], { style: { fill: 'none', stroke: '#ff0000' } }), style: { stroke: '#00ff00' } };
    expect(colorOf(layoutChart(spec as ChartSpec), 'a')).toBe('#ff0000');
  });

  it("writes the words in no group in the series' own colour where it has one", () => {
    const layout = layoutChart({ ...cloud(valued([1])), series: [{ type: 'wordCloud', name: 'Words', color: '#654321', data: valued([1]) }] } as ChartSpec);
    expect(colorOf(layout, 'w0')).toBe('#654321');
  });

  it('shrinks every size until the words fit', () => {
    const layout = layoutChart(cloud(valued([1, 1, 1, 1]), { fontSizes: [60, 60] }, 160, 120));
    expect(sizeOf(layout, 'w0')).toBeLessThan(60);
    expect(overlappingTexts(layout)).toEqual([]);
  });

  // A word given a size under the floor keeps it while the rest shrink.
  it('keeps a word given less than 6 units at its own size while the others shrink', () => {
    const layout = layoutChart(cloud([{ name: 'tiny', value: 1 }, { name: 'a-rather-long-word', value: 100 }], { fontSizes: [4, 40] }, 200, 120));
    expect(sizeOf(layout, 'a-rather-long-word')).toBeLessThan(40);
    expect(sizeOf(layout, 'tiny')).toBe(4);
  });

  it.each([
    ["a group with the series' name", cloud([{ name: 'a', value: 1, group: 'Words' }]), 'Invalid chart: series[0].data[0].group is "Words", the series\' name: the series\' entry in the legend stands for the words in no group'],
    ['an eighth colour', cloud(EIGHT_GROUPS), 'Invalid chart: series[0].data[7].color is needed: "g7" would be the 8th colour, and a word cloud\'s words tell only the palette\'s 7 apart'],
    ['sizes the wrong way round', cloud(valued([1]), { fontSizes: [30, 10] }), 'Invalid chart: series[0].fontSizes is [30, 10]: the smallest size comes first'],
    ['an angle past 90', cloud(valued([1]), { angles: [0, 120] }), 'Invalid chart: series[0].angles[1] must be a number from -90 to 90, got 120'],
    ['an unknown key', cloud(valued([1]), { edges: [] }), 'Invalid chart: series[0] has an unknown key, "edges"'],
    ['a group of 101 characters', cloud([{ name: 'a', value: 1, group: LONG_GROUP }]), 'Invalid chart: series[0].data[0].group must be a string of at most 100 characters, got a string of 101 characters'],
    ['a font size below 1', cloud(valued([1]), { fontSizes: [0, 10] }), 'Invalid chart: series[0].fontSizes[0] must be a number from 1 to 200, got 0'],
    ['a font size above 200', cloud(valued([1]), { fontSizes: [10, 201] }), 'Invalid chart: series[0].fontSizes[1] must be a number from 1 to 200, got 201'],
    ['13 angles', cloud(valued([1]), { angles: THIRTEEN_ANGLES }), 'Invalid chart: series[0].angles must have 1 to 12 entries, got 13'],
    ['an unknown shape', cloud(valued([1]), { shape: 'circle' }), 'Invalid chart: series[0].shape must be one of rectangle, ellipse, got "circle"'],
    ['axes', { ...cloud(valued([1])), axes: {} }, 'Invalid chart: axes must be left out: a word cloud has no axes'],
    ['a second word cloud', { ...cloud(valued([1])), series: [ONE, { ...ONE, name: 'More' }] }, 'Invalid chart: series of a word cloud must be one wordCloud series, got 2'],
    ['no value above 0', cloud(valued([0, 0])), 'Invalid chart: series[0].data has no value above 0, so there is nothing to draw'],
  ])('refuses %s', (_, spec, message) => {
    expect(laying(spec)).toThrow(message);
  });

  // The most words, at the default sizes: they fit an 800 × 600 chart after shrinking.
  it('places 300 words on an 800 × 600 chart', { timeout: 30_000 }, () => {
    expect(laying(cloud(DENSEST, {}, 800, 600))).not.toThrow();
  });

  // The count is checked before any word is read: the first word here is not even an object.
  it('refuses more than 300 words before reading them', () => {
    expect(laying(cloud(PAST_THE_LIMIT))).toThrow('Invalid chart: series[0].data must have 1 to 300 entries, got 301');
  });

  // Seven groups' words take the palette's seven colours: an eighth with its own colour needs none.
  it('takes an eighth group whose word has its own colour', () => {
    expect(legendNames(cloud([...SEVEN_GROUPS, { name: 'w7', value: 8, group: 'g7', color: '#123456' }]))).toHaveLength(7);
  });

  // A series with its own colour takes no palette colour, which leaves all seven to the groups.
  it("leaves the palette's seven colours to the groups where the series has its own", () => {
    const spec = { ...cloud([]), series: [{ type: 'wordCloud', name: 'Words', color: '#654321', data: [...SEVEN_GROUPS, { name: 'loose', value: 1 }] }] };
    expect(legendColors(spec as ChartSpec)).toEqual(['#654321', '#9e6d00', '#3c7da2', '#008763', '#0072b2', '#c35600', '#a46186', '#7f7923']);
  });

  // Every word in no group has its own colour, so the series names no word and the group takes the first colour.
  it('lists no entry for the series where every word in no group has its own colour', () => {
    const spec = cloud([{ name: 'a', value: 2, color: '#123456' }, { name: 'b', value: 1, group: 'g' }]);
    expect(legendNames(spec)).toEqual(['g']);
    expect(legendColors(spec)).toEqual(['#9e6d00']);
  });

  it('fails the chart, naming the word, where it fits nowhere after shrinking', () => {
    expect(laying(cloud([{ name: 'extraordinarily', value: 1 }], { fontSizes: [60, 60] }, 100, 60))).toThrow(
      'Invalid chart: series[0].data[0] is "extraordinarily", which finds no room in the plot at 20.92 units, after 10 shrinks: give the chart more room, or fewer or smaller words',
    );
  });

  // The larger word is placed first and fails first, named by its place in the data, not in the placing.
  it('names the word that fits nowhere by its place in the data', () => {
    expect(laying(cloud([{ name: 'a', value: 1 }, { name: 'extraordinarily', value: 2 }], { fontSizes: [60, 60] }, 100, 60))).toThrow(
      'Invalid chart: series[0].data[1] is "extraordinarily", which finds no room in the plot at 20.92 units, after 10 shrinks: give the chart more room, or fewer or smaller words',
    );
  });

  // One word keeps shrinking, so 11 rounds would run, 237 million steps, each placing about 160 long
  // turned words before one finds no room: the budget stops it 84 words into the tenth.
  it('fails a word cloud whose placing would take more than 200 million steps', { timeout: 30_000 }, () => {
    expect(laying(STALLED)).toThrow('Drawing too complex (more than 200000000 steps placing words)');
  });

  // The budget leaves room for every word cloud the README documents, the one of most steps included.
  it('places the word cloud documented with the most steps within the placing budget', { timeout: 30_000 }, () => {
    expect(laying(SLOWEST)).not.toThrow();
  });

  // 8 units shrink to 7.2, 6.48 and then 6, the floor, after which shrinking would change nothing.
  it('stops shrinking where no size can shrink further', () => {
    expect(laying(cloud([{ name: 'extraordinarily', value: 1 }], { fontSizes: [8, 8] }, 40, 30))).toThrow(
      'Invalid chart: series[0].data[0] is "extraordinarily", which finds no room in the plot at 6 units, after 3 shrinks, as small as the words may shrink: give the chart more room, or fewer or smaller words',
    );
  });

  it('places the words once where none can shrink', () => {
    expect(laying(cloud([{ name: 'extraordinarily', value: 1 }], { fontSizes: [6, 6] }, 40, 30))).toThrow(
      'Invalid chart: series[0].data[0] is "extraordinarily", which finds no room in the plot at 6 units, as small as the words may shrink: give the chart more room, or fewer or smaller words',
    );
  });

  // Colour alone may not tell a group, to a reader who sees fewer colours.
  it("names a word's group in its tooltip", () => {
    expect(titles(layoutChart(cloud(COMMUTE.slice(0, 5))))).toEqual(['bus (public): 62', 'train (public): 55', 'bike (active): 48', 'walk (active): 44', 'car: 40']);
  });

  // Each of the palette's seven colours, darkened for text, in the palette's order.
  it('gives seven groups the seven text colours', () => {
    expect(legendColors(cloud(SEVEN_GROUPS))).toEqual(TEXT_COLORS);
  });

  it.each(TEXT_COLORS)('writes in %s, at least 4.5:1 on white', (color) => {
    expect(contrastOnWhite(color)).toBeGreaterThanOrEqual(4.5);
  });
});
