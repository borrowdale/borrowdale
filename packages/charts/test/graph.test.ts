import { describe, expect, it } from 'vitest';
import { layoutChart, type ChartLayout, type ChartSpec, type ChordLinks, type GraphDisplay, type GraphEdge, type GraphNode, type GraphSeries, type NetworkLinks } from '@borrowdale/charts';
import type { Point } from '@borrowdale/core';
import { PAD } from '../src/frame.js';
import { legendEntries } from '../src/layout.js';
import { arrowShapes } from '../src/network.js';
import { band } from '../src/sankey.js';
import { checkChart } from '../src/validate.js';
import { labelsOutside, laying, overlappingTexts, pathCounts, placedTexts, placesOf, pointsOnCurves, pointsOutside, shapesOf, titles } from './support/layout.js';

/** A graph series on a 400 by 400 chart with no legend, its edges `data`, with `options` beside them. */
function graph(display: string, data: readonly object[], options: object = {}): ChartSpec {
  return { width: 400, height: 400, legend: 'none', series: [{ type: 'graph', name: 'G', display, data, ...options }] } as ChartSpec;
}
const legendNames = (spec: ChartSpec) => legendEntries(checkChart(spec)).map((entry) => entry.name);
/** The outline colour of the first shape of the mark titled `title`: its last path, after any fill. */
const strokeOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths.at(-1)!.stroke : '';
};
/** The stroke width of the first shape of the mark titled `title`. */
const widthOf = (layout: ChartLayout, title: string) => {
  const [first] = shapesOf(layout, title);
  return first?.kind === 'sketch' ? first.sketch.paths[0]!.strokeWidth : 0;
};
/** The highest point on the curves of the mark titled `title`, or of the whole chart: the least y. */
const topOf = (layout: ChartLayout, title?: string) => {
  const marked = title === undefined ? layout : { ...layout, nodes: shapesOf(layout, title) };
  return Math.min(...pointsOnCurves(marked).map(([, y]) => y));
};
/** The lowest point on the curves of the mark titled `title`: the greatest y. */
const bottomOf = (layout: ChartLayout, title: string) =>
  Math.max(...pointsOnCurves({ ...layout, nodes: shapesOf(layout, title) }).map(([, y]) => y));
/** The middle of the first cubic of the mark titled `title`, as drawn: (P0 + 3 P1 + 3 P2 + P3) / 8. */
const curveMiddle = (layout: ChartLayout, title: string): Point => {
  const [first] = shapesOf(layout, title);
  const d = first?.kind === 'sketch' ? first.sketch.paths[0]!.d : '';
  const [x0, y0, x1, y1, x2, y2, x3, y3] = (d.match(/-?[\d.]+/g) ?? []).slice(0, 8).map(Number);
  return [(x0! + 3 * x1! + 3 * x2! + x3!) / 8, (y0! + 3 * y1! + 3 * y2! + y3!) / 8];
};
const drawn = (spec: ChartSpec) => layoutChart(spec).nodes;
// A band's ends and width, fractional, and a frame whose flow runs along x.
const FRACTIONAL_LINK = { from: 24.5, to: 100.25, y0: 10.3, y1: 40.7, width: 5.5 };
const alongX = (across: number, along: number): Point => [along, across];
const FRACTIONAL_BAND = 'M24.5 7.55 C62.38 7.55 62.38 37.95 100.25 37.95 L100.25 43.45 C62.38 43.45 62.38 13.05 24.5 13.05 Z';
// The places of names on a square chart of 400 with no title or legend, turned over, mirrored and flipped.
const transposed = (points: readonly Point[]) => points.map(([x, y]) => [y, x]);
const mirrored = (points: readonly Point[]) => points.map(([x, y]) => [400 - x, y]);
const flipped = (points: readonly Point[]) => points.map(([x, y]) => [x, 400 - y]);

// Edges between named nodes.
// A chain, A to B to C, of 5 then 3, and the same without values.
const CHAIN = [{ source: 'A', target: 'B', value: 5 }, { source: 'B', target: 'C', value: 3 }];
const CHAIN_UNWEIGHTED = [{ source: 'A', target: 'B' }, { source: 'B', target: 'C' }];
// A to D in order, without values.
const ABCD = [{ source: 'A', target: 'B' }, { source: 'B', target: 'C' }, { source: 'C', target: 'D' }];
// A flowing to B and C: two nodes in a column, so the padding between them counts.
const FORK = [{ source: 'A', target: 'B', value: 5 }, { source: 'A', target: 'C', value: 3 }];
// A and B trading both ways.
const BOTH_WAYS = [{ source: 'A', target: 'B', value: 5 }, { source: 'B', target: 'A', value: 3 }];
// Four nodes and an edge of 0 between A and D, so D has no edge above 0.
const WITH_ZERO = [{ source: 'A', target: 'B', value: 5 }, { source: 'B', target: 'C', value: 3 }, { source: 'A', target: 'D', value: 0 }];
// A gift going straight into savings, a column after its start under `end` and in it under `justify`.
const ALIGNED = [
  { source: 'Pay', target: 'Budget', value: 30 },
  { source: 'Budget', target: 'Rent', value: 12 },
  { source: 'Budget', target: 'Savings', value: 18 },
  { source: 'Gift', target: 'Savings', value: 4 },
  { source: 'Savings', target: 'Pension', value: 22 },
];

// Sankey circles: A → B → C → A, closed by data[2].
const CYCLE = [{ source: 'A', target: 'B', value: 5 }, { source: 'B', target: 'C', value: 3 }, { source: 'C', target: 'A', value: 1 }];
// Two circles: B's edges, in order, go on to C, whose edge comes back to A, before the edge B → A.
const TWO_CYCLES = [...CYCLE, { source: 'B', target: 'A', value: 1 }];
// The same edges with B → A before B → C: the walk takes it first.
const TWO_CYCLES_BACK_FIRST = [CYCLE[0]!, { source: 'B', target: 'A', value: 1 }, CYCLE[1]!, CYCLE[2]!];
// A circle the walk from the first node, X, never reaches.
const CYCLE_ELSEWHERE = [{ source: 'X', target: 'Y', value: 1 }, ...BOTH_WAYS];

// Nodes named n0, n1, ….
/** `count` edges, each joining two new nodes. */
const PAIRS = (count: number) => Array.from({ length: count }, (_, i) => ({ source: `n${2 * i}`, target: `n${2 * i + 1}`, value: 1 }));
/** A path from n0 through `count` nodes, one edge each. */
const RUN = (count: number) => Array.from({ length: count - 1 }, (_, i) => ({ source: `n${i}`, target: `n${i + 1}` }));
const NAMED = (count: number): GraphNode[] => Array.from({ length: count }, (_, i) => ({ name: `n${i}` }));
/** `count` nodes, each with its own colour. */
const COLOURED = (count: number): GraphNode[] => Array.from({ length: count }, (_, i) => ({ name: `n${i}`, color: '#336699' }));
/** `count` nodes in 7 groups, so the palette has pairs to spare. */
const GROUPED = (count: number): GraphNode[] => Array.from({ length: count }, (_, i) => ({ name: `n${i}`, group: `g${i % 7}` }));
const EDGE_TO = (source: number, target: number, value: number) => ({ source: `n${source}`, target: `n${target}`, value });

// Typed by the public names, so the check fails without their exports.
const DISPLAY: GraphDisplay = 'sankey';
const LINKS: ChordLinks = 'arrow';
const ARROWS: NetworkLinks = 'arrow';
const NODE: GraphNode = { name: 'A', group: 'Letters' };
const EDGE = { source: 'A', target: 'B', value: 2 } satisfies GraphEdge;
const SERIES: GraphSeries = { type: 'graph', name: 'G', display: DISPLAY, nodes: [NODE, { name: 'B' }], data: [EDGE] };

// The densest graphs each display allows, as the limits were measured:
// - a sankey's 100 bands between two columns of 50 nodes, each node sending to the nodes 12 and 25
//   further on, so the bands all cross, with values of 1 to 7, or all 1, each band then wide enough
//   to hatch on the larger chart;
// - a chord diagram's 100 nodes, each sending to the next and half of them to the one after, and its
//   15 nodes, each sending to the next 10;
// - an arc diagram's 500 nodes, the first 20 each joined to the last 20, nearly the whole line apart;
// - a network's 300 nodes, each joined to two others spread by multiplication, one tangled ball of 594
//   edges, as lines and as arrows;
// - a tangled tree's 300 nodes in a wide fan of three levels.
const FAN = [12, 25];
const CROSSING = Array.from({ length: 100 }, (_, i) => EDGE_TO(i % 50, 50 + (((i % 50) + FAN[Math.floor(i / 50)]!) % 50), (i % 7) + 1));
const EVEN_CROSSING = Array.from({ length: 100 }, (_, i) => EDGE_TO(i % 50, 50 + (((i % 50) + FAN[Math.floor(i / 50)]!) % 50), 1));
const RING = Array.from({ length: 150 }, (_, i) => EDGE_TO(i % 100, (i % 100 + 1 + Math.floor(i / 100)) % 100, (i % 7) + 1));
const TEN_EACH = Array.from({ length: 150 }, (_, i) => EDGE_TO(i % 15, ((i % 15) + 1 + Math.floor(i / 15)) % 15, (i % 7) + 1));
const ACROSS = Array.from({ length: 400 }, (_, i) => EDGE_TO(Math.floor(i / 20), 480 + (i % 20), (i % 7) + 1));
const JOINED = (source: number, target: number) => ({ source: `n${source}`, target: `n${target}` });
const BALL = [...new Map(Array.from({ length: 300 }, (_, i) => [JOINED(i, (i * 7 + 3) % 300), JOINED(i, (i * 13 + 5) % 300)]).flat()
  .filter((edge) => edge.source !== edge.target)
  .map((edge) => [[edge.source, edge.target].sort().join(' '), edge])).values()];
const FAN_OF_300 = Array.from({ length: 299 }, (_, i) => JOINED(i < 10 ? 0 : 1 + (i % 9), i + 1));
// Two full levels of 150, each parent joined to 4 children: all 600 edges run between adjacent levels,
// the most pairs for the tangled tree's crossing count.
const TWO_LEVELS = Array.from({ length: 600 }, (_, i) => JOINED(Math.floor(i / 4), 150 + ((Math.floor(i / 4) * 37 + (i % 4) * 41) % 150)));
const DENSEST = [
  ['sankey', graph('sankey', CROSSING, { nodes: GROUPED(100) })],
  ['sankey of even bands', graph('sankey', EVEN_CROSSING, { nodes: GROUPED(100) })],
  ['chord diagram', graph('chord', RING, { nodes: GROUPED(100) })],
  ['chord diagram of ribbons between few nodes', graph('chord', TEN_EACH, { nodes: GROUPED(15) })],
  ['chord diagram of arrows', graph('chord', TEN_EACH, { nodes: GROUPED(15), links: 'arrow' })],
  ['arc diagram', graph('arc', ACROSS, { nodes: GROUPED(500) })],
  ['network', graph('network', BALL, { nodes: GROUPED(300) })],
  ['network of arrows', graph('network', BALL, { nodes: GROUPED(300), links: 'arrow' })],
  ['tangled tree', graph('tangledTree', FAN_OF_300, { nodes: GROUPED(300) })],
  ['tangled tree of two full levels', graph('tangledTree', TWO_LEVELS, { nodes: GROUPED(300) })],
] as const;
// The densest network on an 800 × 600 chart, where many names would run across other nodes' dots.
const DENSE_NETWORK = { ...graph('network', BALL, { nodes: GROUPED(300) }), width: 800, height: 600 } as ChartSpec;
const BALL_NAMES = GROUPED(300).map((node) => node.name);
/**
 * Each name written across another node's dot, as "name / node", among the nodes named `names`: the
 * dot's centre, the mean of its sketch's points, inside the name's box grown by 2 units, less than the
 * dot's radius of 3, so that the sketch's wobble cannot count a name that only touches a dot.
 */
function namesOverDots(layout: ChartLayout, names: readonly string[]): string[] {
  const centres = names.map((name) => {
    const points = pointsOnCurves({ ...layout, nodes: shapesOf(layout, name).slice(0, 1) });
    const mean = (values: readonly number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
    return { name, x: mean(points.map(([x]) => x)), y: mean(points.map(([, y]) => y)) };
  });
  return placedTexts(layout).flatMap(({ text, box }) =>
    centres
      .filter(({ name, x, y }) => name !== text && x > box.x - 2 && x < box.x + box.width + 2 && y > box.y - 2 && y < box.y + box.height + 2)
      .map(({ name }) => `${text} / ${name}`),
  );
}
// A hub flowing to 50 nodes in one column, too many for the default padding on a 400 by 300 chart:
// d3-sankey's room between them would fill the column.
const STAR = graph('sankey', Array.from({ length: 50 }, (_, i) => EDGE_TO(50, i, 1)), { nodes: [...GROUPED(50), { name: 'n50' }] });
// 100 nodes around a ring at the most padding: the pads would fill the ring but take half of it.
const PADDED_RING = graph('chord', RING, { nodes: GROUPED(100), padding: 50 });
// Two arcs on a plot far wider than tall, A to D in order: as half a circle, the long one would rise
// nearly 300 units.
const SHORT_PLOT = {
  ...graph('arc', [{ source: 'A', target: 'D' }, { source: 'B', target: 'C' }], { nodes: [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }] }),
  width: 800,
  height: 120,
} as ChartSpec;
// A ring of four with a chord across it, without values: a network's lines.
const RING_OF_FOUR = [...ABCD, { source: 'D', target: 'A' }, { source: 'A', target: 'C' }];
// A and B messaging both ways, and B on to C: a pair to bow apart and one edge to draw straight.
const MESSAGES = [...BOTH_WAYS, { source: 'B', target: 'C', value: 2 }];
// A tangled tree: D has two parents, B and C, and E two levels below A by one path and three by another.
const TANGLE = [
  { source: 'A', target: 'B' }, { source: 'A', target: 'C' }, { source: 'B', target: 'D' }, { source: 'C', target: 'D' },
  { source: 'D', target: 'E' }, { source: 'A', target: 'E' },
];
// Valued arrows where one edge runs nearly along a side of the plot into the outermost node (found by a
// search of small graphs): its head, 7 units to either side of the edge, would pass the plot by 2.9.
const ALONG_THE_SIDE = [
  { source: 'D', target: 'F', value: 2 }, { source: 'F', target: 'B', value: 4 }, { source: 'C', target: 'F', value: 4 },
  { source: 'C', target: 'D', value: 7 }, { source: 'C', target: 'E', value: 1 },
];
// A → B → C with a short cut A → C: each level holds one node, in the middle across the flow.
const SHORT_CUT = [{ source: 'A', target: 'B' }, { source: 'B', target: 'C' }, { source: 'A', target: 'C' }];
// The ring of four under two chart seeds.
const RING_SEEDED_1 = { ...graph('network', RING_OF_FOUR), seed: 1 } as ChartSpec;
const RING_SEEDED_ANOTHER = { ...graph('network', RING_OF_FOUR), seed: 'another' } as ChartSpec;
// S → T past a level of 17 nodes, M0 to M16, 22.6 units apart on a 400 by 400 chart, with M8 in line
// with S and T; S → T has the largest value, so it is drawn 8 units wide.
const CROWDED = [
  ...Array.from({ length: 17 }, (_, i) => [{ source: 'S', target: `M${i}`, value: 1 }, { source: `M${i}`, target: 'T', value: 1 }]).flat(),
  { source: 'S', target: 'T', value: 10 },
];
// A chain's three nodes and a fourth, Z, that no edge names.
const LONE_Z = [{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'Z' }];
// B reached by an edge of 0 alone, and the same tree without that edge: B is a root in both.
const ZERO_INTO_B = [{ source: 'A', target: 'B', value: 0 }, { source: 'B', target: 'C', value: 1 }];
const B_TO_C = [{ source: 'B', target: 'C', value: 1 }];
// A, B and C listed as the nodes, in the order ZERO_INTO_B first names them.
const ABC_NODES = [{ name: 'A' }, { name: 'B' }, { name: 'C' }];
// An arc diagram on a plot with no room across the line for its arcs.
const FLAT_PLOT = { ...graph('arc', CHAIN), width: 400, height: 40 } as ChartSpec;
// Values on the arc diagram's edges: the largest is 8 units wide.
const WEIGHTED_ARCS = graph('arc', [{ ...EDGE, value: 6 }, { source: 'B', target: 'C', value: 3 }]);

/** Two nodes in one group, each with its own colour, so the legend has no entries. */
const OWN_COLOURED_NODES = [{ name: 'A', group: 'g', color: '#1f77b4' }, { name: 'B', group: 'g', color: '#ff7f0e' }];
const withLegend = (display: string, legend: string) =>
  layoutChart({ ...graph(display, [{ source: 'A', target: 'B', value: 1 }], { nodes: OWN_COLOURED_NODES }), legend } as ChartSpec);

describe('graph series', () => {
  // A graph whose every node has its own colour has no legend entries: a legend on the right draws
  // nothing and takes no room.
  it.each([['network', 'right'], ['sankey', 'right'], ['arc', 'right']])('lays out the %s display with an empty legend at %s as with none', (display, legend) => {
    expect(withLegend(display, legend)).toEqual(withLegend(display, 'none'));
  });

  it('draws the edges, then the nodes, each a mark named by its tooltip', () => {
    expect(titles(layoutChart(graph('sankey', CHAIN)))).toEqual(['A → B: 5', 'B → C: 3', 'A: 5', 'B: 5', 'C: 3']);
  });

  it('takes its nodes from the edges in the order they first name them', () => {
    expect(titles(layoutChart(graph('arc', [{ source: 'C', target: 'A' }, { source: 'B', target: 'C' }])))).toEqual(['C → A', 'B → C', 'C', 'A', 'B']);
  });

  it.each([
    ['a sankey', 'sankey', 'A → D: 0'],
    ['a chord diagram', 'chord', 'A → D: 0'],
    ['an arc diagram', 'arc', 'A → D: 0'],
    ['a tangled tree', 'tangledTree', 'A → D: 0'],
  ])('names an edge of 0 and a node with no edge above 0 in their tooltips in %s, and draws neither', (_, display, title) => {
    expect(shapesOf(layoutChart(graph(display, WITH_ZERO)), title)).toEqual([]);
    expect(shapesOf(layoutChart(graph(display, WITH_ZERO)), 'D: 0')).toEqual([]);
  });

  it('accepts its public types', () => {
    expect(titles(layoutChart({ width: 300, height: 200, series: [SERIES] }))).toEqual(['A → B: 2', 'A: 2', 'B: 2']);
    expect(titles(layoutChart(graph('chord', BOTH_WAYS, { links: LINKS })))).toEqual(['A → B: 5', 'B → A: 3', 'A: 8', 'B: 8']);
  });

  it('lists each group whose nodes are not all coloured, and each node in no group, in node order', () => {
    const nodes = [{ name: 'A', group: 'G' }, { name: 'B' }, { name: 'C', group: 'H' }, { name: 'D', group: 'I', color: '#123456' }];
    expect(legendNames(graph('arc', ABCD, { nodes }))).toEqual(['G', 'B', 'H']);
  });

  it('paints the nodes of a group alike and apart from other nodes, and a node with its own colour in it', () => {
    const nodes = [{ name: 'A', group: 'G' }, { name: 'B' }, { name: 'C', group: 'G' }, { name: 'D', group: 'G', color: '#123456' }];
    const layout = layoutChart(graph('arc', ABCD, { nodes }));
    expect(strokeOf(layout, 'C')).toBe(strokeOf(layout, 'A'));
    expect(strokeOf(layout, 'B')).not.toBe(strokeOf(layout, 'A'));
    expect(strokeOf(layout, 'D')).toBe('#123456');
  });

  it.each([
    ['a sankey', 'sankey', 'B → A: 5'],
    ['a chord diagram', 'chord', 'B → A: 5'],
    ['an arc diagram', 'arc', 'B → A: 5'],
    ['a network', 'network', 'B → A: 5'],
    ['a tangled tree', 'tangledTree', 'B → A: 5'],
  ])("paints an edge of %s in its source's colour", (_, display, title) => {
    const nodes = [{ name: 'A', color: '#aa0000' }, { name: 'B', color: '#0000aa' }];
    expect(strokeOf(layoutChart(graph(display, [{ source: 'B', target: 'A', value: 5 }], { nodes })), title)).toBe('#0000aa');
  });

  // A node with its own colour takes no palette pair, so 30 of them fit the 28 pairs.
  it('draws more nodes with their own colours than the palette has pairs', () => {
    expect(laying(graph('arc', RUN(30), { nodes: COLOURED(30) }))).not.toThrow();
  });

  it('runs out of palette pairs at the 29th node in no group and with no colour', () => {
    expect(laying(graph('arc', RUN(29), { nodes: NAMED(29) }))).toThrow('Invalid chart: series[0].nodes[28] needs a color: the 28 colour and hatching pairs of the palette are used up');
  });

  it.each([
    ['a sankey', 'sankey', CHAIN],
    ['a chord diagram', 'chord', BOTH_WAYS],
    ['an arc diagram', 'arc', CHAIN],
    ['a network', 'network', CHAIN],
    ['a tangled tree', 'tangledTree', CHAIN],
  ])("writes each node's value after its name in %s with dataLabels", (_, display, data) => {
    expect(placesOf(layoutChart(graph(display, data, { dataLabels: true })), 'A: 5')).toHaveLength(1);
  });

  it.each([
    ['a sankey, the larger of what flows in and out', 'sankey', 'B: 5'],
    ['an arc diagram, its edges in and out added up', 'arc', 'B: 8'],
    ['a network, its edges in and out added up', 'network', 'B: 8'],
    ['a tangled tree, its edges in and out added up', 'tangledTree', 'B: 8'],
  ])("writes a node's value in %s", (_, display, name) => {
    expect(placesOf(layoutChart(graph(display, CHAIN, { dataLabels: true })), name)).toHaveLength(1);
  });
});

describe('graph displays', () => {
  it.each([
    ['a sankey flowing right', graph('sankey', CHAIN, { direction: 'right', dataLabels: true })],
    ['a sankey flowing down', graph('sankey', CHAIN, { direction: 'down', dataLabels: true })],
    ['a sankey flowing left', graph('sankey', CHAIN, { direction: 'left', dataLabels: true })],
    ['a sankey flowing up', graph('sankey', CHAIN, { direction: 'up', dataLabels: true })],
    ['a chord diagram of ribbons', graph('chord', BOTH_WAYS, { links: 'ribbon', dataLabels: true })],
    ['a chord diagram of arrows', graph('chord', BOTH_WAYS, { links: 'arrow', dataLabels: true })],
    ['a chord diagram of lines', graph('chord', BOTH_WAYS, { links: 'line', dataLabels: true })],
    ['a horizontal arc diagram', graph('arc', CHAIN, { orientation: 'horizontal', dataLabels: true })],
    ['a vertical arc diagram', graph('arc', CHAIN, { orientation: 'vertical', dataLabels: true })],
    ['an arc diagram with no room for its arcs', FLAT_PLOT],
    ['a network of lines', graph('network', RING_OF_FOUR, { dataLabels: true })],
    ['a network of arrows, a pair of them both ways', graph('network', MESSAGES, { links: 'arrow', dataLabels: true })],
    ['a tangled tree flowing right', graph('tangledTree', TANGLE, { direction: 'right', dataLabels: true })],
    ['a tangled tree flowing down', graph('tangledTree', TANGLE, { direction: 'down', dataLabels: true })],
    ['a tangled tree flowing left', graph('tangledTree', TANGLE, { direction: 'left', dataLabels: true })],
    ['a tangled tree flowing up', graph('tangledTree', TANGLE, { direction: 'up', dataLabels: true })],
    ['a network with a node no edge names', graph('network', CHAIN_UNWEIGHTED, { nodes: LONE_Z, dataLabels: true })],
    ['a tangled tree with an edge bent past a node', graph('tangledTree', SHORT_CUT, { dataLabels: true })],
  ] as const)('keep every stroke and label of %s inside the chart, no two names crossing', (_, spec) => {
    expect(pointsOutside(layoutChart(spec))).toBe(0);
    expect(labelsOutside(layoutChart(spec))).toBe(0);
    expect(overlappingTexts(layoutChart(spec))).toEqual([]);
  });

  it.each([
    ['sankey', ALIGNED, { direction: 'right', align: 'justify', padding: 8 }],
    ['chord', BOTH_WAYS, { links: 'ribbon', padding: 4 }],
    ['arc', CHAIN, { orientation: 'horizontal' }],
    ['network', CHAIN, { links: 'line' }],
    ['tangledTree', CHAIN, { direction: 'right' }],
  ] as const)('draw a %s as its defaults spelt out draw it', (display, data, options) => {
    expect(drawn(graph(display, data))).toEqual(drawn(graph(display, data, options)));
  });

  it.each([
    ['sankey', ALIGNED, { align: 'end' }],
    ['sankey', FORK, { padding: 20 }],
    ['chord', BOTH_WAYS, { padding: 20 }],
    ['network', CHAIN, { links: 'arrow' }],
    ['tangledTree', CHAIN, { direction: 'down' }],
  ] as const)('draw a %s with %o otherwise than by default', (display, data, options) => {
    expect(drawn(graph(display, data))).not.toEqual(drawn(graph(display, data, options)));
  });
});

describe('sankey', () => {
  // From 24.5 to 100.25 along the flow, 5.5 wide, its middle at 10.3 and then 40.7 across it: each side
  // is the cubic with both control points halfway, at 62.375, written to two decimals.
  it('draws a band as two cubics halfway between its ends, its width apart', () => {
    expect(band(FRACTIONAL_LINK, alongX).shape).toEqual({ kind: 'path', d: FRACTIONAL_BAND });
  });

  it('draws a flow running down as one running right, turned over', () => {
    expect(placesOf(layoutChart(graph('sankey', CHAIN, { direction: 'down' })), 'A')).toEqual(transposed(placesOf(layoutChart(graph('sankey', CHAIN)), 'A')));
  });

  it('draws a flow running left as one running right, mirrored', () => {
    expect(placesOf(layoutChart(graph('sankey', CHAIN, { direction: 'left' })), 'A')).toEqual(mirrored(placesOf(layoutChart(graph('sankey', CHAIN)), 'A')));
  });

  it('draws a flow running up as one running down, flipped', () => {
    expect(placesOf(layoutChart(graph('sankey', CHAIN, { direction: 'up' })), 'A')).toEqual(flipped(placesOf(layoutChart(graph('sankey', CHAIN, { direction: 'down' })), 'A')));
  });

  // The room between the column's nodes takes half of it, and the nodes and bands the other half.
  it('draws a column too tall for its padding, the room between its nodes at most half of it', () => {
    expect(pathCounts(layoutChart({ ...STAR, height: 300 }), 'n50 → n0: 1')).toEqual([1]);
  });

  it('hatches a band, and its node', () => {
    expect(pathCounts(layoutChart(graph('sankey', CHAIN)), 'A → B: 5')).toEqual([2]);
    expect(pathCounts(layoutChart(graph('sankey', CHAIN)), 'A: 5')).toEqual([2, 0]);
  });

  it('rejects edges that run in a circle at the edge that closes it', () => {
    expect(laying(graph('sankey', CYCLE))).toThrow('Invalid chart: series[0].data[2] leads from "C" back to "A", closing a circle: a sankey\'s flows must run one way');
  });

  it('rejects two nodes flowing to each other as a circle', () => {
    expect(laying(graph('sankey', BOTH_WAYS))).toThrow('Invalid chart: series[0].data[1] leads from "B" back to "A", closing a circle: a sankey\'s flows must run one way');
  });

  it.each([
    ["taking each node's edges in order", TWO_CYCLES, 'series[0].data[2] leads from "C" back to "A"'],
    ['the edge back first', TWO_CYCLES_BACK_FIRST, 'series[0].data[1] leads from "B" back to "A"'],
    ['from a later node, where the first does not reach', CYCLE_ELSEWHERE, 'series[0].data[2] leads from "B" back to "A"'],
  ])('names the first edge back that a walk from each node in turn meets, %s', (_, data, message) => {
    expect(laying(graph('sankey', data))).toThrow(message);
  });

  it('rejects an edge with no value', () => {
    expect(laying(graph('sankey', [{ source: 'A', target: 'B' }]))).toThrow('Invalid chart: series[0].data[0].value is missing');
  });

  it('rejects an alignment it does not draw', () => {
    expect(laying(graph('sankey', CHAIN, { align: 'left' }))).toThrow('Invalid chart: series[0].align must be one of justify, start, center, end, got "left"');
  });
});

describe('chord diagram', () => {
  it('draws a pair trading both ways as one ribbon, named by both edges', () => {
    expect(titles(layoutChart(graph('chord', BOTH_WAYS)))).toEqual(['A → B: 5, B → A: 3', 'A: 5', 'B: 3']);
  });

  it('draws each edge as its own arrow, each node holding what it sends and receives', () => {
    expect(titles(layoutChart(graph('chord', BOTH_WAYS, { links: 'arrow' })))).toEqual(['A → B: 5', 'B → A: 3', 'A: 8', 'B: 8']);
  });

  it('hatches a ribbon, and draws a line as an outline', () => {
    expect(pathCounts(layoutChart(graph('chord', BOTH_WAYS)), 'A → B: 5, B → A: 3')).toEqual([2]);
    expect(pathCounts(layoutChart(graph('chord', BOTH_WAYS, { links: 'line' })), 'A → B: 5')).toEqual([1]);
  });

  // With ribbons a node's arc holds what it sends, so one that only receives has none; with lines it
  // holds what it receives too.
  it('draws a line for each edge, each node holding what it sends and receives', () => {
    expect(titles(layoutChart(graph('chord', CHAIN, { links: 'line' })))).toEqual(['A → B: 5', 'B → C: 3', 'A: 5', 'B: 8', 'C: 3']);
    expect(shapesOf(layoutChart(graph('chord', CHAIN)), 'C: 0')).toEqual([]);
  });

  it('writes each node\'s name beside its arc', () => {
    expect(placesOf(layoutChart(graph('chord', BOTH_WAYS)), 'A')).toHaveLength(1);
    expect(placesOf(layoutChart(graph('chord', BOTH_WAYS)), 'B')).toHaveLength(1);
  });

  // Unchecked, 100 pads of 50 units would fill the ring and leave every arc empty.
  it('keeps the pads to half the ring, so every node keeps an arc', () => {
    expect(pathCounts(layoutChart(PADDED_RING), 'n0: 4')[0]).toBe(2);
  });

  it('rejects an option of another display', () => {
    expect(laying(graph('chord', BOTH_WAYS, { direction: 'down' }))).toThrow('Invalid chart: series[0] has an unknown key, "direction"');
  });

  // Without nodes, each node takes a palette pair, so the 29th has no colour to take.
  it('rejects a 29th node found from the edges, where it is first named', () => {
    expect(laying(graph('chord', PAIRS(15)))).toThrow('Invalid chart: series[0].data[14].source is "n28", a node past the 28 the palette has colours for: list the nodes in nodes, giving a color or a group to those past 28');
  });
});

describe('arc diagram', () => {
  // The arcs keep half the largest arc's width from the top of the plot, which is the padding's.
  it('fits its arcs in a short plot, the longer higher', () => {
    expect(topOf(layoutChart(SHORT_PLOT))).toBeGreaterThanOrEqual(PAD);
    expect(topOf(layoutChart(SHORT_PLOT), 'A → D')).toBeLessThan(topOf(layoutChart(SHORT_PLOT), 'B → C'));
  });

  it('draws the largest value 8 units wide, and edges without values at the line width', () => {
    expect(widthOf(layoutChart(WEIGHTED_ARCS), 'A → B: 6')).toBe(8);
    expect(widthOf(layoutChart(WEIGHTED_ARCS), 'B → C: 3')).toBe(4);
    expect(widthOf(layoutChart(graph('arc', CHAIN_UNWEIGHTED)), 'A → B')).toBe(2);
  });

  it('draws its line down the left with orientation vertical', () => {
    expect(placesOf(layoutChart(graph('arc', CHAIN, { orientation: 'vertical' })), 'A')[0]![1]).toBeLessThan(placesOf(layoutChart(graph('arc', CHAIN, { orientation: 'vertical' })), 'C')[0]![1]);
  });

  it('rejects an edge back the other way as the same pair', () => {
    expect(laying(graph('arc', BOTH_WAYS))).toThrow('Invalid chart: series[0].data[1] joins "B" and "A", as data[0] does: an arc diagram draws one arc between two nodes');
  });

  it.each([
    ['missing after one given', [CHAIN[0]!, CHAIN_UNWEIGHTED[1]!], 'series[0].data[1].value is missing, but data[0] gives a value: give every edge one, or none'],
    ['given after one missing', [CHAIN_UNWEIGHTED[0]!, CHAIN[1]!], 'series[0].data[1].value is given, but data[0] gives none: give every edge one, or none'],
  ])('rejects a value %s', (_, data, message) => {
    expect(laying(graph('arc', data))).toThrow(`Invalid chart: ${message}`);
  });
});

describe('network', () => {
  it.each([
    ['a network', 'network'],
    ['a tangled tree', 'tangledTree'],
  ])('draws the largest value of %s 8 units wide, and edges without values at the line width', (_, display) => {
    expect(widthOf(layoutChart(graph(display, [{ ...EDGE, value: 6 }, { source: 'B', target: 'C', value: 3 }])), 'A → B: 6')).toBe(8);
    expect(widthOf(layoutChart(graph(display, [{ ...EDGE, value: 6 }, { source: 'B', target: 'C', value: 3 }])), 'B → C: 3')).toBe(4);
    expect(widthOf(layoutChart(graph(display, CHAIN_UNWEIGHTED)), 'A → B')).toBe(2);
  });

  it('bows the two edges of a pair apart, each to the left of its way, its middle an eighth of its length off', () => {
    expect(arrowShapes([0, 0], [100, 0], 2, true)?.shaft).toMatchObject({ kind: 'path', d: expect.stringContaining('Q50 -12.5 ') });
    expect(arrowShapes([100, 0], [0, 0], 2, true)?.shaft).toMatchObject({ kind: 'path', d: expect.stringContaining('Q50 12.5 ') });
  });

  it("draws an edge in one direction only straight, its arrowhead's tip on the target's dot", () => {
    expect(arrowShapes([0, 0], [100, 0], 2, false)).toEqual({
      shaft: { kind: 'linearPath', points: [[0, 0], [89, 0]] },
      head: { kind: 'polygon', points: [[97, 0], [89, 4], [89, -4]] },
    });
  });

  it('draws a node with no edge above 0, and one no edge names, each a dot with its name, but not an edge of 0', () => {
    expect(shapesOf(layoutChart(graph('network', WITH_ZERO)), 'A → D: 0')).toEqual([]);
    expect(shapesOf(layoutChart(graph('network', WITH_ZERO)), 'D: 0')).toHaveLength(2);
    expect(placesOf(layoutChart(graph('network', CHAIN_UNWEIGHTED, { nodes: LONE_Z })), 'Z')).toHaveLength(1);
  });

  it('places its nodes by the edges above 0 alone, as though an edge of 0 were not there', () => {
    expect(placesOf(layoutChart(graph('network', ZERO_INTO_B)), 'B')).toEqual(placesOf(layoutChart(graph('network', B_TO_C, { nodes: ABC_NODES })), 'B'));
  });

  it("places a network's nodes whatever the chart's seed, which varies the strokes alone", () => {
    expect(placesOf(layoutChart(RING_SEEDED_1), 'A')).toEqual(placesOf(layoutChart(RING_SEEDED_ANOTHER), 'A'));
  });

  it('shortens an arrowhead to the room between two dots closer than its length, and draws no arrow where the dots touch', () => {
    expect(arrowShapes([0, 0], [10, 0], 2, false)).toEqual({
      shaft: { kind: 'linearPath', points: [[0, 0], [3, 0]] },
      head: { kind: 'polygon', points: [[7, 0], [3, 2.5], [3, -2.5]] },
    });
    expect(arrowShapes([0, 0], [6, 0], 2, false)).toBeUndefined();
  });

  // Within a unit of the plot: the hand-drawn head strays up to 0.7 off its triangle here.
  it("keeps every arrowhead on the plot, the widest beside a node at the plot's side, but for the sketch's wobble", () => {
    expect(pointsOutside(layoutChart(graph('network', ALONG_THE_SIDE, { links: ARROWS })), PAD - 1)).toBe(0);
  });

  it("writes no name across another node's dot, on the densest network", () => {
    expect(namesOverDots(layoutChart(DENSE_NETWORK), BALL_NAMES)).toEqual([]);
  });

  it('draws both edges of a pair of arrows, which a network of lines refuses', () => {
    expect(pathCounts(layoutChart(graph('network', MESSAGES, { links: ARROWS })), 'B → A: 3')).toHaveLength(2);
    expect(laying(graph('network', BOTH_WAYS))).toThrow('Invalid chart: series[0].data[1] joins "B" and "A", as data[0] does: a network of lines draws one line between two nodes');
  });

  it("rejects a link style the network does not draw, when the spec is read and by the series' type", () => {
    // @ts-expect-error a network's links are 'line' or 'arrow'
    const ribbons: GraphSeries = { type: 'graph', name: 'G', display: 'network', links: 'ribbon', data: [EDGE] };
    const lines: GraphSeries = { type: 'graph', name: 'G', display: 'chord', links: 'line', data: [EDGE] };
    expect(laying({ width: 400, height: 400, series: [ribbons] })).toThrow('Invalid chart: series[0].links must be one of line, arrow, got "ribbon"');
    expect(laying({ width: 400, height: 400, series: [lines] })).not.toThrow();
  });
});

describe('tangled tree', () => {
  it('draws a node of two parents once, with an edge from each', () => {
    expect(titles(layoutChart(graph('tangledTree', [{ source: 'A', target: 'C' }, { source: 'B', target: 'C' }])))).toEqual(['A → C', 'B → C', 'A', 'C', 'B']);
  });

  it('draws an edge that skips a level beside the node it passes, not over it', () => {
    expect(curveMiddle(layoutChart(graph('tangledTree', SHORT_CUT)), 'A → C')[1]).toBeLessThan(topOf(layoutChart(graph('tangledTree', SHORT_CUT)), 'B'));
  });

  it('draws an edge of the widest width bent past a crowded level halfway between two nodes, clear of both', () => {
    expect(curveMiddle(layoutChart(graph('tangledTree', CROWDED)), 'S → T: 10')[1] + 4).toBeLessThan(topOf(layoutChart(graph('tangledTree', CROWDED)), 'M8: 2'));
    expect(curveMiddle(layoutChart(graph('tangledTree', CROWDED)), 'S → T: 10')[1] - 4).toBeGreaterThan(bottomOf(layoutChart(graph('tangledTree', CROWDED)), 'M7: 2'));
  });

  it('places its nodes by the edges above 0 alone, as though an edge of 0 were not there', () => {
    expect(placesOf(layoutChart(graph('tangledTree', ZERO_INTO_B)), 'B')).toEqual(placesOf(layoutChart(graph('tangledTree', B_TO_C)), 'B'));
  });

  it.each(['right', 'down', 'left', 'up'])("writes the last level's names, flowing %s", (direction) => {
    expect(placesOf(layoutChart(graph('tangledTree', CHAIN_UNWEIGHTED, { direction })), 'C')).toHaveLength(1);
  });
});

describe('graph limits', () => {
  // The README's measure: the densest graphs at each display's limits fit the drawing budget.
  it.each(DENSEST)('draws the densest %s it allows on an 800 × 600 chart', (_, spec) => {
    expect(laying({ ...spec, width: 800, height: 600 })).not.toThrow();
  });

  it.each(DENSEST)('draws the densest %s it allows on a 1600 × 1200 chart', (_, spec) => {
    expect(laying({ ...spec, width: 1600, height: 1200 })).not.toThrow();
  });

  it.each([
    ['more nodes than a sankey draws', graph('sankey', [EDGE], { nodes: NAMED(101) }), 'series[0].nodes must have 1 to 100 entries, got 101'],
    ['more edges than a sankey draws', graph('sankey', Array(101).fill(EDGE)), 'series[0].data must have 1 to 100 entries, got 101'],
    ['more nodes than a chord diagram draws', graph('chord', [EDGE], { nodes: NAMED(101) }), 'series[0].nodes must have 1 to 100 entries, got 101'],
    ['more edges than a chord diagram draws', graph('chord', Array(151).fill(EDGE)), 'series[0].data must have 1 to 150 entries, got 151'],
    ['more nodes than an arc diagram draws', graph('arc', [EDGE], { nodes: NAMED(501) }), 'series[0].nodes must have 1 to 500 entries, got 501'],
    ['more edges than an arc diagram draws', graph('arc', Array(401).fill(EDGE)), 'series[0].data must have 1 to 400 entries, got 401'],
    ['more nodes than a network draws', graph('network', [EDGE], { nodes: NAMED(301) }), 'series[0].nodes must have 1 to 300 entries, got 301'],
    ['more edges than a network draws', graph('network', Array(601).fill(EDGE)), 'series[0].data must have 1 to 600 entries, got 601'],
    ['more nodes than a tangled tree draws', graph('tangledTree', [EDGE], { nodes: NAMED(301) }), 'series[0].nodes must have 1 to 300 entries, got 301'],
    ['more edges than a tangled tree draws', graph('tangledTree', Array(601).fill(EDGE)), 'series[0].data must have 1 to 600 entries, got 601'],
  ] as const)('rejects %s', (_, spec, message) => {
    expect(laying(spec)).toThrow(`Invalid chart: ${message}`);
  });
});

describe('graph checks', () => {
  it.each([
    ['an edge from a node to itself', graph('arc', [{ source: 'A', target: 'A' }]), 'series[0].data[0].target is "A", the edge\'s own source: an edge joins two different nodes'],
    ['an end that names no node', graph('arc', [{ source: 'A', target: 'Z' }], { nodes: [{ name: 'A' }, { name: 'B' }] }), 'series[0].data[0].target is "Z", which names no node in nodes'],
    ['two edges from one source to one target', graph('chord', [...BOTH_WAYS, BOTH_WAYS[0]!]), 'series[0].data[2] runs from "A" to "B", as data[0] does: give each source and target one edge'],
    ['a negative value', graph('chord', [{ ...EDGE, value: -1 }]), 'series[0].data[0].value must be a number from 0 to 1e15, got -1'],
    ['every value 0', graph('chord', [{ ...EDGE, value: 0 }]), 'series[0].data gives every edge a value of 0, so nothing can be drawn: at least one must be above 0'],
    ['values a sankey would divide by to overflow', graph('sankey', [{ ...EDGE, value: 5e-324 }]), 'series[0].data has values adding up to 5e-324, too little to draw: they must add up to at least 1e-300'],
    ['values a chord diagram would divide by to overflow', graph('chord', [{ ...EDGE, value: 1e-308 }]), 'series[0].data has values adding up to 1e-308, too little to draw: they must add up to at least 1e-300'],
    ['values an arc diagram could draw, below the same least total', graph('arc', [{ ...EDGE, value: 1e-301 }]), 'series[0].data has values adding up to 1e-301, too little to draw: they must add up to at least 1e-300'],
    ['a group named like a node in no group', graph('arc', [EDGE], { nodes: [{ name: 'A' }, { name: 'B', group: 'A' }] }), 'series[0].nodes[1].group is "A", the name of series[0].nodes[0], a node in no group: a group and such a node need different names'],
    ['a node named twice', graph('arc', [EDGE], { nodes: [{ name: 'A' }, { name: 'B' }, { name: 'A' }] }), 'series[0].nodes[2].name repeats "A"'],
    ['a display it does not draw', graph('web', [EDGE]), 'series[0].display must be one of sankey, chord, arc, network, tangledTree, got "web"'],
    ['a tangled tree edge back to an ancestor', graph('tangledTree', CYCLE), 'series[0].data[2] leads from "C" back to "A", closing a circle: a tangled tree\'s edges must run from parent to child'],
    ['axes', { ...graph('arc', [EDGE]), axes: {} }, 'axes must be left out: a graph has no axes'],
    ['a second graph series', { ...graph('arc', [EDGE]), series: [SERIES, { ...SERIES, name: 'H' }] }, 'series of a graph must be one graph series, got 2'],
  ] as const)('rejects %s', (_, spec, message) => {
    expect(laying(spec)).toThrow(`Invalid chart: ${message}`);
  });

  it.each(['sankey', 'chord', 'arc', 'network', 'tangledTree'])('draws a %s whose values add up to the least total, 1e-300', (display) => {
    expect(laying(graph(display, [{ ...EDGE, value: 1e-300 }]))).not.toThrow();
  });
});
