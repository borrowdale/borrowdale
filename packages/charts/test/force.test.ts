import type { Point } from '@borrowdale/core';
import { describe, expect, it } from 'vitest';
import { forceLayout, type ForceLink } from '../src/force.js';
import { COLLIDE_RADIUS } from '../src/network.js';
import { isBranch, Quadtree, type QuadNode } from '../src/quadtree.js';

// Points in all four quadrants, two of them at one place (1 and 4), and points on quadrants' edges,
// which fall in the right or lower quadrant.
const POINTS: Point[] = [[2, 3], [0, 0], [5, 1], [1, 4], [0, 0], [2.5, 2.5], [4, 4], [0, 4], [3, 0]];
type Visited = { branch: number[] } | { leaf: number[]; square: number[] };
/** Each node a walk of the points' tree visits: a branch by its square, a leaf by its points (its chain's first first) and its square. */
function walked(order: 'visit' | 'visitAfter'): Visited[] {
  const tree = new Quadtree(POINTS.map(([x, y], i) => ({ x, y, i })), (d) => d.x, (d) => d.y);
  const seen: Visited[] = [];
  tree[order]((node: QuadNode<{ i: number }>, x0, y0, x1, y1) => {
    if (isBranch(node)) {
      seen.push({ branch: [x0, y0, x1, y1] });
      return;
    }
    const points: number[] = [];
    for (let q: typeof node | undefined = node; q !== undefined; q = q.next) points.push(q.data.i);
    seen.push({ leaf: points, square: [x0, y0, x1, y1] });
  });
  return seen;
}

/**
 * The collide radius the network draws with, which the fixtures were computed with (5): a change to it
 * turns them red until they are computed again.
 */
const RADIUS = COLLIDE_RADIUS;
const linked = (pairs: readonly [number, number][]): ForceLink[] => pairs.map(([source, target]) => ({ source, target }));
// A small connected network: a hub, a triangle and a tail.
const SMALL = { starts: [[0, 0], [12, 3], [-7, 9], [4, -11], [-10, -4], [20, 15]] as Point[], links: linked([[0, 1], [0, 2], [0, 3], [1, 2], [3, 4], [4, 5]]) };
// Two nodes starting at one place, which only the generator parts.
const TIED = { starts: [[0, 0], [0, 0], [8, 0], [0, 8]] as Point[], links: linked([[0, 2], [1, 3], [2, 3]]) };
// Two parts with no link between them.
const DISJOINT = { starts: [[-20, 0], [-14, 6], [-26, 4], [20, 0], [24, -5]] as Point[], links: linked([[0, 1], [1, 2], [2, 0], [3, 4]]) };
// Two nodes at one place beside a third, and a fourth far off, which counts the three as one cell: the
// pair's charge counts twice there.
const FAR = { starts: [[0, 0], [0, 0], [1, 1], [60, 60]] as Point[], links: linked([[0, 2], [2, 3]]) };

// Computed once by d3-quadtree 3.0.2 and d3-force 3.0.1 themselves, with d3-force's own generator and
// its link, many-body, x, y and collide (radius 5) forces in that order, from the same places: the port
// must build, walk and place exactly as d3 does.
const D3 = {
  visit: [
    { branch: [0, 0, 8, 8] }, { branch: [0, 0, 4, 4] }, { leaf: [4, 1], square: [0, 0, 2, 2] }, { leaf: [8], square: [2, 0, 4, 2] },
    { branch: [2, 2, 4, 4] }, { leaf: [5], square: [2, 2, 3, 3] }, { leaf: [0], square: [2, 3, 3, 4] }, { leaf: [2], square: [4, 0, 8, 4] },
    { branch: [0, 4, 4, 8] }, { branch: [0, 4, 2, 6] }, { leaf: [7], square: [0, 4, 1, 5] }, { leaf: [3], square: [1, 4, 2, 5] },
    { leaf: [6], square: [4, 4, 8, 8] },
  ],
  visitAfter: [
    { leaf: [4, 1], square: [0, 0, 2, 2] }, { leaf: [8], square: [2, 0, 4, 2] }, { leaf: [5], square: [2, 2, 3, 3] }, { leaf: [0], square: [2, 3, 3, 4] },
    { branch: [2, 2, 4, 4] }, { branch: [0, 0, 4, 4] }, { leaf: [2], square: [4, 0, 8, 4] }, { leaf: [7], square: [0, 4, 1, 5] },
    { leaf: [3], square: [1, 4, 2, 5] }, { branch: [0, 4, 2, 6] }, { branch: [0, 4, 4, 8] }, { leaf: [6], square: [4, 4, 8, 8] },
    { branch: [0, 0, 8, 8] },
  ],
  small: {
    tick1: [[-2.8672429216878403, -0.7856773532538729], [17.403932417312877, 3.7073044401180155], [-10.556748493597796, 15.105405000710913], [8.358386512566206, -17.788239022245975], [-13.326798105036062, -4.365944535369784], [19.24545279631704, 15.231608734331978]],
    tick300: [[8.68906136968593, -3.598335675957405], [29.63679339699553, 16.155858692268204], [1.082590550905796, 25.973353212364785], [5.92035056435145, -32.24338307863429], [-21.94489497474312, -18.201700807592207], [-25.999954405844335, 11.70500476929953]],
  },
  tied: {
    tick1: [[-11.162593260733681, -19.785284215603237], [-19.432393188209584, -14.322715755667149], [18.214102530835525, -1.9857651418149538], [-1.9857651579834406, 18.214102537788865]],
    tick300: [[0.8046727813217571, -21.200357427953065], [-21.208233223863854, -0.8157326017681427], [21.196694299400395, 0.8033681978020467], [-0.8148966048283668, 21.186773952450086]],
  },
  disjoint: {
    tick1: [[-19.348439937852827, -7.45321672482459], [-7.153796851704245, 10.46555488798254], [-32.459748067797726, 6.767018514354204], [14.09977066261732, 7.437964645210343], [29.788300920081483, -12.473255906890001]],
    tick300: [[-9.328812727449463, -15.12280456999526], [-2.933161770712604, 16.39032406960154], [-30.35141827576106, 5.492491921641743], [24.330385134177433, 10.449253820600067], [16.658504205292413, -18.969968867157185]],
  },
  far: {
    tick1: [[-1.084878340737117, -9.026277052011054], [-9.305842576780266, -26.528221447030514], [28.431620127766227, 28.431620127766227], [44.72728845966968, 44.72728845966968]],
    tick300: [[15.216319504926748, -14.513590031709281], [-14.750232666862098, -15.511073239413374], [14.803560215602653, 15.483158858787853], [-15.180778766450322, 14.505676005215468]],
  },
  // Five nodes given no places, before any tick: d3's spiral, drawn with Math's sin and cos.
  spiral: [[7.0710678118654755, 0], [-9.03088751750192, 8.273032735715967], [1.3823220809823638, -15.750847141167634], [11.382848792909423, 14.846910566099618], [-20.88892748977138, -3.694957148205299]],
};

/** d3's spiral, each coordinate to 12 decimal places: the port draws it with core's portable sin and cos. */
const NEAR_SPIRAL = D3.spiral.map(([x, y]) => [expect.closeTo(x!, 12), expect.closeTo(y!, 12)]);

describe('quadtree', () => {
  it("builds and walks a tree as d3-quadtree does, each node before its children", () => {
    expect(walked('visit')).toEqual(D3.visit);
  });

  it("walks it as d3-quadtree does, each node after its children", () => {
    expect(walked('visitAfter')).toEqual(D3.visitAfter);
  });
});

describe('force layout', () => {
  it.each([
    ['a small network', SMALL, D3.small],
    ['two nodes starting at one place', TIED, D3.tied],
    ['two parts with no link between them', DISJOINT, D3.disjoint],
    ['a pair at one place that a far node counts as one cell with a third', FAR, D3.far],
  ])('places %s as d3-force does after one tick and after 300', (_, { starts, links }, d3) => {
    expect(forceLayout(starts.length, links, RADIUS, starts, 1)).toEqual(d3.tick1);
    expect(forceLayout(starts.length, links, RADIUS, starts)).toEqual(d3.tick300);
  });

  it("starts nodes given no places on d3's spiral, to within its sine and cosine", () => {
    expect(forceLayout(5, [], RADIUS, undefined, 0)).toEqual(NEAR_SPIRAL);
  });
});
