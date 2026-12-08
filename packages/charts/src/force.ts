// The force layout of a network. A port of d3-force 3.0.1 (Copyright 2010-2026 Mike Bostock, ISC; see
// THIRD_PARTY_NOTICES.md): its simulation without the timer and events, and its link, many-body
// (Barnes–Hut, on the quadtree of `quadtree.ts`), x, y and collide forces, applied in that order each
// tick with d3's defaults. It runs a fixed 300 ticks, the number d3's alpha schedule takes to fall below
// its minimum. d3 takes the decay from `Math.pow`, which an engine is free to round differently, so it is
// written here as V8 computes it; its starting spiral uses core's portable `sin` and `cos` in place of
// Math's, so the starting places, and the layout after them, differ from d3's in their last bits. Its
// random numbers, which only break exact ties, come from d3's own generator. Otherwise it uses + − × ÷
// and Math's exact sqrt, min and abs, so every engine places the same nodes.
import type { Point } from '@borrowdale/core';
import { cos, sin } from '@borrowdale/core/math';
import { lcg } from './lcg.js';
import { isBranch, Quadtree, type QuadNode } from './quadtree.js';

/** How many ticks the layout runs: d3's alpha falls from 1 to below 0.001 in exactly these. */
export const TICKS = 300;
/** d3's `1 - Math.pow(0.001, 1 / 300)`, as V8 computes it. */
const ALPHA_DECAY = 0.02276277904418933;
/** d3's velocity decay of 0.4: what is kept of a node's velocity each tick. */
const VELOCITY_KEPT = 0.6;
/** d3's starting spiral: the first radius, and the golden angle between nodes. */
const INITIAL_RADIUS = 10;
const INITIAL_ANGLE = Math.PI * (3 - Math.sqrt(5));
/** d3's defaults: each link's length, each node's charge, the pull of the x and y forces toward 0. */
const LINK_DISTANCE = 30;
const CHARGE = -30;
const CENTRING = 0.1;
/** d3's many-body defaults: θ² of the Barnes–Hut test, and the least squared distance a force acts over. */
const THETA2 = 0.81;
const DISTANCE_MIN2 = 1;

interface Body {
  index: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

/** A link between two nodes, by their places in the list of nodes. */
export interface ForceLink {
  source: number;
  target: number;
}

type Force = (alpha: number) => void;

/**
 * Where `count` nodes joined by `links` settle after `ticks`, each kept `radius` from the others by the
 * collide force. They start on d3's spiral, or at `starts` where given, so that a test can compare the
 * layout with d3's from the same places, after any number of ticks.
 */
export function forceLayout(count: number, links: readonly ForceLink[], radius: number, starts?: readonly Point[], ticks = TICKS): Point[] {
  const bodies: Body[] = Array.from({ length: count }, (_, i) => {
    const [x, y] = starts?.[i] ?? spiral(i);
    return { index: i, x, y, vx: 0, vy: 0 };
  });
  const random = lcg();
  const forces: Force[] = [linkForce(bodies, links, random), manyBody(bodies, random), towardX(bodies), towardY(bodies), collide(bodies, radius, random)];
  let alpha = 1;
  for (let tick = 0; tick < ticks; tick++) {
    alpha += (0 - alpha) * ALPHA_DECAY;
    for (const force of forces) force(alpha);
    for (const body of bodies) {
      body.x += body.vx *= VELOCITY_KEPT;
      body.y += body.vy *= VELOCITY_KEPT;
    }
  }
  return bodies.map((body): Point => [body.x, body.y]);
}

function spiral(i: number): Point {
  const r = INITIAL_RADIUS * Math.sqrt(0.5 + i);
  const angle = i * INITIAL_ANGLE;
  return [r * cos(angle), r * sin(angle)];
}

/** A tiny nudge, to part two nodes at exactly the same place. */
const jiggle = (random: () => number): number => (random() - 0.5) * 1e-6;

/** d3's link force: each link pulled toward its length, weighted toward the end with fewer links. */
function linkForce(bodies: readonly Body[], links: readonly ForceLink[], random: () => number): Force {
  const count = bodies.map(() => 0);
  for (const { source, target } of links) {
    count[source]!++;
    count[target]!++;
  }
  const bias = links.map(({ source, target }) => count[source]! / (count[source]! + count[target]!));
  const strengths = links.map(({ source, target }) => 1 / Math.min(count[source]!, count[target]!));
  return (alpha) => {
    links.forEach((link, i) => {
      const source = bodies[link.source]!;
      const target = bodies[link.target]!;
      let x = target.x + target.vx - source.x - source.vx || jiggle(random);
      let y = target.y + target.vy - source.y - source.vy || jiggle(random);
      let l = Math.sqrt(x * x + y * y);
      l = ((l - LINK_DISTANCE) / l) * alpha * strengths[i]!;
      x *= l;
      y *= l;
      let b = bias[i]!;
      target.vx -= x * b;
      target.vy -= y * b;
      b = 1 - b;
      source.vx += x * b;
      source.vy += y * b;
    });
  };
}

/** d3's many-body force: every node repels every other, distant groups counted as one at their centre. */
function manyBody(bodies: readonly Body[], random: () => number): Force {
  return (alpha) => {
    const tree = new Quadtree(bodies, (body) => body.x, (body) => body.y);
    tree.visitAfter(accumulate);
    for (const body of bodies) {
      tree.visit((quad, x1, _y1, x2) => repel(quad, body, x2 - x1, alpha, random));
    }
  };
}

/** A node's total charge and its centre, weighted by charge; a leaf's are those of its coincident points. */
function accumulate(quad: QuadNode<Body>): void {
  let strength = 0;
  if (isBranch(quad)) {
    let weight = 0;
    let x = 0;
    let y = 0;
    for (const q of quad.children) {
      const c = q === undefined ? 0 : Math.abs(q.value);
      if (q !== undefined && c) {
        strength += q.value;
        weight += c;
        x += c * q.x;
        y += c * q.y;
      }
    }
    quad.x = x / weight;
    quad.y = y / weight;
  } else {
    quad.x = quad.data.x;
    quad.y = quad.data.y;
    for (let q: typeof quad | undefined = quad; q !== undefined; q = q.next) strength += CHARGE;
  }
  quad.value = strength;
}

// d3's `apply`: true skips the quadrant's children, either because it is far enough to count as one, or
// because it holds no charge.
function repel(quad: QuadNode<Body>, node: Body, w: number, alpha: number, random: () => number): boolean {
  if (!quad.value) return true;
  let x = quad.x - node.x;
  let y = quad.y - node.y;
  let l = x * x + y * y;
  if ((w * w) / THETA2 < l) {
    if (x === 0) (x = jiggle(random)), (l += x * x);
    if (y === 0) (y = jiggle(random)), (l += y * y);
    if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
    node.vx += (x * quad.value * alpha) / l;
    node.vy += (y * quad.value * alpha) / l;
    return true;
  }
  if (isBranch(quad)) return false;
  if (quad.data !== node || quad.next !== undefined) {
    if (x === 0) (x = jiggle(random)), (l += x * x);
    if (y === 0) (y = jiggle(random)), (l += y * y);
    if (l < DISTANCE_MIN2) l = Math.sqrt(DISTANCE_MIN2 * l);
  }
  for (let q: typeof quad | undefined = quad; q !== undefined; q = q.next) {
    if (q.data !== node) {
      const pull = (CHARGE * alpha) / l;
      node.vx += x * pull;
      node.vy += y * pull;
    }
  }
  return false;
}

/** d3's x force: each node pulled toward x = 0. */
function towardX(bodies: readonly Body[]): Force {
  return (alpha) => {
    for (const body of bodies) body.vx += (0 - body.x) * CENTRING * alpha;
  };
}

/** d3's y force: each node pulled toward y = 0. */
function towardY(bodies: readonly Body[]): Force {
  return (alpha) => {
    for (const body of bodies) body.vy += (0 - body.y) * CENTRING * alpha;
  };
}

/**
 * d3's collide force: nodes closer than twice `radius`, where they will be after this tick, pushed apart
 * at once (its strength 1, one iteration). Only the first of exactly coincident nodes is tested, as in d3.
 * Every node has the one radius, so the largest radius in each quadrant, which d3 works out before each
 * pass, is always `radius`.
 */
function collide(bodies: readonly Body[], radius: number, random: () => number): Force {
  return () => {
    const tree = new Quadtree(bodies, (body) => body.x + body.vx, (body) => body.y + body.vy);
    for (const node of bodies) {
      const ri = radius;
      const ri2 = ri * ri;
      const xi = node.x + node.vx;
      const yi = node.y + node.vy;
      tree.visit((quad, x0, y0, x1, y1) => {
        let rj = radius;
        let r = ri + rj;
        if (!isBranch(quad)) {
          const data = quad.data;
          if (data.index > node.index) {
            let x = xi - data.x - data.vx;
            let y = yi - data.y - data.vy;
            let l = x * x + y * y;
            if (l < r * r) {
              if (x === 0) (x = jiggle(random)), (l += x * x);
              if (y === 0) (y = jiggle(random)), (l += y * y);
              l = Math.sqrt(l);
              l = (r - l) / l;
              rj *= rj;
              r = rj / (ri2 + rj);
              node.vx += (x *= l) * r;
              node.vy += (y *= l) * r;
              r = 1 - r;
              data.vx -= x * r;
              data.vy -= y * r;
            }
          }
          return;
        }
        return x0 > xi + r || x1 < xi - r || y0 > yi + r || y1 < yi - r;
      });
    }
  };
}
