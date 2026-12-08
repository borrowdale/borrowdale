import { describe, expect, it } from 'vitest';
import { layoutChart, type BundleEdge, type ChartLayout, type ChartSpec } from '@borrowdale/charts';
import type { TextNode } from '../src/drawing.js';
import { PAD } from '../src/frame.js';
import type { ChartNode } from '../src/types.js';
import { labelsOutside, laying, placedTexts, pointsOnCurves, shapesOf, titles } from './support/layout.js';

/** An edge bundling on a `size` by `size` chart with no title or legend, of the tree `data` and the `edges`, with `options` beside them. */
function bundling(data: object, edges: readonly unknown[], options: object = {}, size = 400): ChartSpec {
  return { width: size, height: size, legend: 'none', series: [{ type: 'hierarchy', name: 'B', display: 'edgeBundling', data, edges, ...options }] } as ChartSpec;
}
/** A root with branches `a` and `b`, each with leaves `x`, `y` and `z`. */
const TWO = { name: 'root', children: [{ name: 'a', children: [{ name: 'x' }, { name: 'y' }, { name: 'z' }] }, { name: 'b', children: [{ name: 'x' }, { name: 'y' }, { name: 'z' }] }] };
const edge = (source: string, target: string, value?: number): BundleEdge => ({ source: source.split('/'), target: target.split('/'), ...(value === undefined ? {} : { value }) });
/** `count` branches of `leaves` leaves each, every leaf joined to the next. */
function ring(count: number, leaves: number) {
  const data = { name: 'root', children: Array.from({ length: count }, (_, b) => ({ name: `b${b}`, children: Array.from({ length: leaves }, (_, l) => ({ name: `leaf${l}` })) })) };
  const names = data.children.flatMap((branch) => branch.children.map((leaf) => `${branch.name}/${leaf.name}`));
  return { data, edges: names.map((name, i) => edge(name, names[(i + 1) % names.length]!)) };
}
const leafNameCount = (layout: ChartLayout) => placedTexts(layout).filter((placed) => placed.text.startsWith('leaf')).length;
/** How wide the dot of the leaf titled `title` is: its outline's extent across. */
function dotWidth(layout: ChartLayout, title: string): number {
  const xs = pointsOnCurves({ ...layout, nodes: shapesOf(layout, title).filter((node) => node.kind === 'sketch') }).map(([x]) => x);
  return Math.max(...xs) - Math.min(...xs);
}
/** How far from the centre of a `size` by `size` chart the dot of the leaf titled `title` lies. */
function leafRadius(layout: ChartLayout, title: string, size: number): number {
  const points = pointsOnCurves({ ...layout, nodes: shapesOf(layout, title).filter((node) => node.kind === 'sketch') });
  return points.reduce((sum, [x, y]) => sum + Math.hypot(x - size / 2, y - size / 2), 0) / points.length;
}
/** How near the centre of a `size` by `size` chart the curve of the edge titled `title` comes. */
function nearestCentre(layout: ChartLayout, title: string, size: number): number {
  return Math.min(...pointsOnCurves({ ...layout, nodes: shapesOf(layout, title) }).map(([x, y]) => Math.hypot(x - size / 2, y - size / 2)));
}
const strokeOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths.at(-1)!.stroke : '';
};
const widthOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.strokeWidth : 0;
};
const SPARSE = ring(4, 5);
const DENSE = ring(12, 30);
/** One branch of as many leaves as a 400-unit circle names every one of, and one leaf more, which names none. */
const ROOMY = ring(1, 63);
const CROWDED = ring(1, 64);
/** Every text node drawn. */
function textsOf(layout: ChartLayout): TextNode[] {
  const texts: TextNode[] = [];
  const walk = (node: ChartNode): void => {
    if (node.kind === 'text') texts.push(node);
    if (node.kind === 'mark' || node.kind === 'clip') node.nodes.forEach(walk);
  };
  layout.nodes.forEach(walk);
  return texts;
}
/** Which end of each name is at its point, by name: its `start` on the right half of a circle, its `end` on the left. */
const anchors = (layout: ChartLayout) => [...new Set(textsOf(layout).map(({ text: { box, pivot: [px] } }) => (Math.abs(box.x - px) < 0.01 ? 'start' : 'end')))].sort();
/** Every name written, sorted. */
const namesWritten = (layout: ChartLayout) => placedTexts(layout).map(({ text }) => text).sort();
/** The first name written that starts with `prefix`. */
const nameStarting = (layout: ChartLayout, prefix: string) => namesWritten(layout).find((name) => name.startsWith(prefix));
/**
 * Each written leaf name that reads upside down (turned past a quarter turn either way) or lies inwards
 * of the point it is written at, on a `size` by `size` chart: none, where every name reads left to
 * right along its radius, outwards.
 */
function misturned(layout: ChartLayout, size: number): string[] {
  return textsOf(layout).flatMap(({ text: { text, box, rotate, pivot: [px, py] } }) => {
    const turn = (rotate * Math.PI) / 180;
    const [dx, dy] = [box.x + box.width / 2 - px, box.y + box.height / 2 - py];
    const [cx, cy] = [px + dx * Math.cos(turn) - dy * Math.sin(turn), py + dx * Math.sin(turn) + dy * Math.cos(turn)];
    const outwards = Math.hypot(cx - size / 2, cy - size / 2) > Math.hypot(px - size / 2, py - size / 2);
    return rotate >= -90 && rotate <= 90 && outwards ? [] : [text];
  });
}
/** Two chains 10 levels deep round 60 leaves one level down, so the step across the circle's wrap is the least. */
const chain = (name: string, depth: number, leaf: string): object => (depth === 0 ? { name: leaf } : { name: `${name}${depth}`, children: [chain(name, depth - 1, leaf)] });
const DEEP_ENDS = { name: 'root', children: [chain('a', 9, 'first'), { name: 'mid', children: Array.from({ length: 60 }, (_, i) => ({ name: `m${i}` })) }, chain('z', 9, 'last')] };
const DEEP_EDGE = [{ source: [...Array.from({ length: 9 }, (_, i) => `a${9 - i}`), 'first'], target: [...Array.from({ length: 9 }, (_, i) => `z${9 - i}`), 'last'] }];
const deepNames = (startAngle: number, endAngle: number) => namesWritten(layoutChart(bundling(DEEP_ENDS, DEEP_EDGE, { startAngle, endAngle, sort: false }, 300)));
/** Two chains 10 levels deep, each ending in 100 leaves, and 450 edges between them: each runs along 21 nodes. */
const leafPath = (branch: string, leaf: number) => [...Array.from({ length: 9 }, (_, i) => `${branch}${9 - i}`), `${branch}${leaf}`];
const ROOTED = {
  name: 'root',
  children: ['a', 'b'].map((branch) => {
    const down = (depth: number): object => (depth === 1 ? { name: `${branch}1`, children: Array.from({ length: 100 }, (_, i) => ({ name: `${branch}${i + 10}` })) } : { name: `${branch}${depth}`, children: [down(depth - 1)] });
    return down(9);
  }),
};
const ROOTED_EDGES = Array.from({ length: 450 }, (_, i) => ({ source: leafPath('a', 10 + (i % 100)), target: leafPath('b', 10 + ((i * 7 + Math.floor(i / 100)) % 100)) }));
/** A leaf named with 100 characters. */
const LONG = { name: 'root', children: [{ name: 'a', children: [{ name: 'x'.repeat(100) }, { name: 'y' }] }, { name: 'b', children: [{ name: 'z' }] }] };
/** A name of 101 characters, one more than a name in a path may have. */
const LONG_NAME = 'x'.repeat(101);
/** 451 edges, the first of them not even an object. */
const PAST_THE_LIMIT = [5, ...Array.from({ length: 450 }, () => edge('a/x', 'b/y'))];
/** A tree of 2,000 nodes, its leaves children of the root, and 450 edges among them: 2,450 data points. */
const WIDE = { name: 'root', children: Array.from({ length: 1999 }, (_, i) => ({ name: `l${i}` })) };
const WIDE_EDGES = Array.from({ length: 450 }, (_, i) => edge(`l${i}`, `l${i + 1}`));
/** 41 such bundlings: 100,450 data points, past the 100,000 a chart holds only with their edges counted. */
const MANY = { width: 400, height: 400, legend: 'none', series: Array.from({ length: 41 }, (_, i) => ({ type: 'hierarchy', name: `B${i}`, display: 'edgeBundling', data: WIDE, edges: WIDE_EDGES })) };

describe('edge bundling', () => {
  it("names each edge by its ends' paths, and each leaf by its path", () => {
    expect(titles(layoutChart(bundling(TWO, [edge('a/x', 'b/y')])))).toEqual(['a › x → b › y', 'a › x', 'a › y', 'a › z', 'b › x', 'b › y', 'b › z']);
  });

  // The two edges of a pair draw one curve, as a chord diagram's ribbon does, named by both.
  it('draws an edge and one the other way as one curve, named by both', () => {
    const layout = layoutChart(bundling(TWO, [edge('a/x', 'b/y', 2), edge('b/y', 'a/x', 5)]));
    expect(titles(layout)).toEqual(['a › x → b › y: 2, b › y → a › x: 5', 'a › x', 'a › y', 'a › z', 'b › x', 'b › y', 'b › z']);
    expect(widthOf(layout, 'a › x → b › y: 2, b › y → a › x: 5')).toBe(8);
  });

  it("draws each edge in its source's branch colour", () => {
    const layout = layoutChart(bundling(TWO, [edge('a/x', 'b/y'), edge('b/z', 'a/z')]));
    expect([strokeOf(layout, 'a › x → b › y'), strokeOf(layout, 'b › z → a › z')]).toEqual(['#e69f00', '#56b4e9']);
  });

  it('draws edges as wide as their values are of the largest', () => {
    const layout = layoutChart(bundling(TWO, [edge('a/x', 'b/y', 4), edge('a/y', 'b/z', 1)]));
    expect([widthOf(layout, 'a › x → b › y: 4'), widthOf(layout, 'a › y → b › z: 1')]).toEqual([8, 2]);
  });

  // A pair is as wide as the larger of its two values, so a first edge of 0 does not hide the second.
  it('draws a pair whose first edge is 0 at its other value', () => {
    expect(widthOf(layoutChart(bundling(TWO, [edge('a/x', 'b/y', 0), edge('b/y', 'a/x', 5)])), 'a › x → b › y: 0, b › y → a › x: 5')).toBe(8);
  });

  it('names an edge of 0 in its tooltip only', () => {
    expect(shapesOf(layoutChart(bundling(TWO, [edge('a/x', 'b/y', 0), edge('a/y', 'b/z', 1)])), 'a › x → b › y: 0')).toEqual([]);
  });

  // An edge between two leaves of one branch bends through that branch, halfway out, and stays outside
  // it: through the root it would come within a third of the way.
  it("bundles an edge through its ends' nearest common ancestor", () => {
    const layout = layoutChart(bundling(TWO, [edge('a/x', 'a/z')]));
    expect(nearestCentre(layout, 'a › x → a › z', 400)).toBeGreaterThan(leafRadius(layout, 'a › x', 400) / 2);
  });

  it("writes every leaf's name where the circle has room", () => {
    expect(leafNameCount(layoutChart(bundling(SPARSE.data, SPARSE.edges)))).toBe(20);
  });

  // 360 leaves on a 400-unit chart leave a leaf too little of the circle for a line of text.
  it('leaves a name to its tooltip where its neighbours leave no line of room', () => {
    expect(leafNameCount(layoutChart(bundling(DENSE.data, DENSE.edges)))).toBe(0);
  });

  // 63 leaves of one branch are a line apart where their names start; 64 are not, and evenly spaced, all
  // their names go.
  it('writes names up to the last count that leaves a line of room, and none past it', () => {
    expect(leafNameCount(layoutChart(bundling(ROOMY.data, ROOMY.edges)))).toBe(63);
    expect(leafNameCount(layoutChart(bundling(CROWDED.data, CROWDED.edges)))).toBe(0);
  });

  // Drawn without roughness, a dot is as wide as the arc to its nearer neighbour at the rim, 2.5 units
  // here, not the 6 of a dot with room: for a branch's first leaf the nearer is the one after it, for its
  // last the one before it.
  it("shrinks each leaf's dot to the arc to its nearer neighbour", () => {
    const layout = layoutChart({ ...bundling(DENSE.data, DENSE.edges), style: { roughness: 0 } });
    expect(dotWidth(layout, 'b0 › leaf0')).toBeCloseTo(2.5, 2);
    expect(dotWidth(layout, 'b0 › leaf29')).toBeCloseTo(2.5, 2);
  });

  it("writes each leaf's value after its name with dataLabels, and a leaf with none by its name", () => {
    const data = { name: 'root', children: [{ name: 'a', children: [{ name: 'x', value: 3 }, { name: 'y' }] }, { name: 'b', children: [{ name: 'z', value: 1 }] }] };
    expect(namesWritten(layoutChart(bundling(data, [edge('a/x', 'b/z')], { dataLabels: true })))).toEqual(['x: 3', 'y', 'z: 1']);
  });

  // On the right half of the circle, from 0 to 180 degrees, every name starts at its leaf, as only the
  // right half's names do; a whole circle names leaves on both halves.
  it('places the leaves on the part of the circle between startAngle and endAngle', () => {
    expect(anchors(layoutChart(bundling(TWO, [edge('a/x', 'b/y')], { startAngle: 0, endAngle: 180 })))).toEqual(['start']);
    expect(anchors(layoutChart(bundling(TWO, [edge('a/x', 'b/y')])))).toEqual(['end', 'start']);
  });

  it("draws a node's own colour on its leaves' dots and on the edges from them", () => {
    const data = { ...TWO, children: [{ ...TWO.children[0]!, color: '#123456' }, TWO.children[1]!] };
    const layout = layoutChart(bundling(data, [edge('a/x', 'b/y')]));
    expect(strokeOf(layout, 'a › x → b › y')).toBe('#123456');
    expect(strokeOf(layout, 'a › x')).toBe('#123456');
  });

  // A pair draws in the colour of the edge given first, the only sign of direction the chart draws.
  it.each([
    ['b › y first', [edge('b/y', 'a/x'), edge('a/x', 'b/y')], 'b › y → a › x, a › x → b › y', '#56b4e9'],
    ['a › x first', [edge('a/x', 'b/y'), edge('b/y', 'a/x')], 'a › x → b › y, b › y → a › x', '#e69f00'],
  ])("draws a pair given %s in its first edge's colour", (_, edges, title, color) => {
    expect(strokeOf(layoutChart(bundling(TWO, edges)), title)).toBe(color);
  });

  // On either half of the circle, each name runs outwards along its radius and reads left to right.
  it('turns every name to read left to right, outwards, on both halves', () => {
    expect(misturned(layoutChart(bundling(TWO, [edge('a/x', 'b/y')])), 400)).toEqual([]);
  });

  // Angles below 0 are taken round to the same half of the circle as the angle a turn later.
  it('turns every name to read left to right on a sweep below 0', () => {
    expect(misturned(layoutChart(bundling(TWO, [edge('a/x', 'b/y')], { startAngle: -180, endAngle: 180 })), 400)).toEqual([]);
  });

  // Names take at most a quarter of the radius, so the leaves stay at least three quarters of it out.
  it('cuts a long name short at a quarter of the radius', () => {
    const layout = layoutChart(bundling(LONG, [edge('a/y', 'b/z')]));
    expect(nameStarting(layout, 'x')).toMatch(/…$/);
    expect(leafRadius(layout, `a › ${'x'.repeat(100)}`, 400)).toBeGreaterThanOrEqual((400 / 2 - PAD) * 0.75);
    expect(labelsOutside(layout)).toBe(0);
  });

  // 152.3 to 512.3 degrees differ from a whole turn only in rounding, so the first and last leaves stay neighbours.
  it('takes a sweep a rounding short of a whole turn as whole', () => {
    expect(deepNames(152.3, 512.3)).toEqual(deepNames(152, 512));
  });

  // A degree short of a whole turn the first and last leaves are no neighbours, so the first has room
  // for its name.
  it('counts the first and last leaves of a partial ring as no neighbours', () => {
    expect(namesWritten(layoutChart(bundling(DEEP_ENDS, DEEP_EDGE, { startAngle: 0, endAngle: 359, sort: false })))).toContain('first');
  });

  // Across the seam of a whole turn the first and last leaves are each other's nearest, too near for
  // their names, though the middle leaves have room for theirs.
  it('counts the first and last leaves of a whole turn as neighbours', () => {
    const names = namesWritten(layoutChart(bundling(DEEP_ENDS, DEEP_EDGE, { startAngle: 152.3, endAngle: 512.3, sort: false })));
    expect(names).not.toContain('first');
    expect(names).toContain('m30');
  });

  // 450 edges of this pairing, every one through the root of a tree 10 levels deep, fit the drawing budget
  // at both measured sizes, at the default roughness and at 0, which costs more. Other pairings and
  // shapes can fit fewer, down to 108, as the README gives.
  it.each([
    [800, 600, {}],
    [1600, 1200, {}],
    [800, 600, { roughness: 0 }],
    [1600, 1200, { roughness: 0 }],
  ])('draws 450 edges through the root of a tree 10 levels deep on a %i × %i chart, styled %j', { timeout: 30_000 }, (width, height, style) => {
    expect(laying({ ...bundling(ROOTED, ROOTED_EDGES), width, height, style })).not.toThrow();
  });

  // The count is checked before any edge is read.
  it('refuses more than 450 edges before reading them', () => {
    expect(laying(bundling(TWO, PAST_THE_LIMIT))).toThrow('Invalid chart: series[0].edges must have 1 to 450 entries, got 451');
  });

  // Each edge counts as a data point beside the tree's nodes, so 41 bundlings pass the chart's limit
  // before any is laid out; with the nodes alone they would not.
  it('counts each edge as a data point', () => {
    expect(laying(MANY)).toThrow('Invalid chart: series hold at least 100450 data points in all, more than 100000');
  });

  it.each([
    ['an end naming no node', bundling(TWO, [edge('a/w', 'b/y')]), 'Invalid chart: series[0].edges[0].source is ["a", "w"], but "w" names no child of "a"'],
    ['an end naming no child of the root', bundling(TWO, [edge('w/x', 'b/y')]), 'Invalid chart: series[0].edges[0].source is ["w", "x"], but "w" names no child of the root'],
    ['an end at an inner node', bundling(TWO, [edge('a', 'b/y')]), 'Invalid chart: series[0].edges[0].source is ["a"], which names a node with children: an edge joins two leaves'],
    ['an edge from a leaf to itself', bundling(TWO, [edge('a/x', 'a/x')]), 'Invalid chart: series[0].edges[0].target is ["a", "x"], the edge\'s own source: an edge joins two different nodes'],
    ['an edge given twice', bundling(TWO, [edge('a/x', 'b/y'), edge('a/x', 'b/y')]), 'Invalid chart: series[0].edges[1] runs from "a › x" to "b › y", as edges[0] does: give each source and target one edge'],
    ['a value on some edges only', bundling(TWO, [edge('a/x', 'b/y', 1), edge('a/y', 'b/z')]), 'Invalid chart: series[0].edges[1].value is missing, but edges[0] gives a value: give every edge one, or none'],
    ['an empty path', bundling(TWO, [{ source: [], target: ['b', 'y'] }]), 'Invalid chart: series[0].edges[0].source must have 1 to 10 entries, got 0'],
    ['no edges', bundling(TWO, []), 'Invalid chart: series[0].edges must have 1 to 450 entries, got 0'],
    ['edges on a radial tree', bundling(TWO, [edge('a/x', 'b/y')], { display: 'radialTree' }), 'Invalid chart: series[0] has an unknown key, "edges"'],
    ['a tree option', bundling(TWO, [edge('a/x', 'b/y')], { layout: 'tidy' }), 'Invalid chart: series[0] has an unknown key, "layout"'],
    ['a name of 101 characters in a path', bundling(TWO, [{ source: ['a', LONG_NAME], target: ['b', 'y'] }]), 'Invalid chart: series[0].edges[0].source[1] must be a string of at most 100 characters, got a string of 101 characters'],
    ['a colour on the root', bundling({ ...TWO, color: 'red' }, [edge('a/x', 'b/y')]), 'Invalid chart: series[0].data.color must be left out: the root is not drawn; give each branch below it a color'],
    ['a root alone', bundling({ name: 'root' }, [edge('a/x', 'b/y')]), 'Invalid chart: series[0].data.children is missing: the root is not drawn, so a tree of one node has no leaves to join'],
    ['a length on a node', bundling({ ...TWO, children: [{ ...TWO.children[0]!, length: 2 }, TWO.children[1]!] }, [edge('a/x', 'b/y')]), 'Invalid chart: series[0].data.children[0].length must be left out: only a tree or a radialTree given distance: \'length\' draws lengths'],
    ['a length on the root', bundling({ ...TWO, length: 2 }, [edge('a/x', 'b/y')]), 'Invalid chart: series[0].data.length must be left out: the root is where lengths start from'],
    ['a value on some edges only, the first without', bundling(TWO, [edge('a/x', 'b/y'), edge('a/y', 'b/z', 1)]), 'Invalid chart: series[0].edges[1].value is given, but edges[0] gives none: give every edge one, or none'],
    ['every value 0', bundling(TWO, [edge('a/x', 'b/y', 0), edge('a/y', 'b/z', 0)]), 'Invalid chart: series[0].edges gives every edge a value of 0, so nothing can be drawn: at least one must be above 0'],
    ['values below the least total', bundling(TWO, [edge('a/x', 'b/y', 1e-301), edge('a/y', 'b/z', 0)]), 'Invalid chart: series[0].edges has values adding up to 1e-301, too little to draw: they must add up to at least 1e-300'],
  ])('refuses %s', (_, spec, message) => {
    expect(laying(spec)).toThrow(message);
  });
});
