// A Voronoi map: a convex polygon divided into one cell per value, each cell's area near its value's
// share. The iteration is a port of d3-voronoi-map 2.1.1 (Copyright 2018 LEBEAU Franck, BSD-3-Clause;
// see THIRD_PARTY_NOTICES.md): its simulation, flickering mitigation, random initial positions and
// half-average-area initial weights. Where d3 computes each power diagram with d3-weighted-voronoi,
// this package clips the polygon by the half-plane each other site leaves a cell, which needs no
// trigonometry. Positions come from the caller's seeded generator, so every engine draws the same map.
import type { Point } from '@borrowdale/core';
import { clipHalfPlane, polygonArea, polygonCentroid, polygonContains } from './polygon.js';

/** The map stops once the cells' areas are off by less than this share of the polygon's, all told. */
const CONVERGENCE_RATIO = 0.01;
/** Or after this many rounds, converged or not. */
const MAX_ROUNDS = 50;
/**
 * Each value counts as at least this share of the largest, so every cell keeps room to show and to
 * point at: a smaller value is drawn this large.
 */
const MIN_WEIGHT_RATIO = 0.01;
/** A round changes a site's weight by at most this share of it, and less while the error flickers. */
const MAX_WEIGHT_CHANGE = 0.1;
/** The least weight a site may have. */
const EPSILON = 1e-10;
/**
 * The most fixes for overweighted sites in one pass. d3 throws past it; this stops fixing, and a site
 * left outweighed may lie outside its own cell, which can then come out empty: a treemap keeps that
 * node as a mark with its tooltip and no shape.
 */
const MAX_FIXES = 1000;
/** Tries for a random starting position inside the polygon before falling back to a point between its centroid and a corner. */
const MAX_TRIES = 100;

/** A site of a power diagram: its cell holds the points nearer it than any other site, by power. */
interface Site {
  x: number;
  y: number;
  weight: number;
  /** The area its cell should have. */
  target: number;
}

/**
 * The cells of `values` in the convex `polygon`, in order: each a polygon, or none where a cell came
 * out empty. `random` gives numbers in [0, 1).
 */
export function voronoiMap(values: readonly number[], polygon: readonly Point[], random: () => number): (Point[] | undefined)[] {
  const n = values.length;
  if (n === 0) return [];
  if (n === 1) return [[...polygon]];
  const total = Math.abs(polygonArea(polygon));
  const threshold = CONVERGENCE_RATIO * total;
  const floor = Math.max(...values) * MIN_WEIGHT_RATIO;
  const weights = values.map((value) => Math.max(value, floor));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  const initialWeight = total / n / 2;
  const sites: Site[] = weights.map((weight) => {
    const [x, y] = randomPoint(polygon, random);
    return { x, y, weight: initialWeight, target: (total * weight) / weightSum };
  });
  fixOverweighted(sites);
  let cells = powerCells(sites, polygon);
  const flickering = new Flickering(total);
  for (let round = 0; round < MAX_ROUNDS; round++) {
    cells = adapt(sites, cells, polygon, flickering.ratio());
    const error = sites.reduce((sum, site, i) => sum + Math.abs(site.target - areaOf(cells[i])), 0);
    flickering.add(error);
    if (error < threshold) break;
  }
  return cells;
}

/** The area of a cell, 0 for none. */
function areaOf(cell: readonly Point[] | undefined): number {
  return cell === undefined ? 0 : Math.abs(polygonArea(cell));
}

/**
 * One round: each site moves towards its cell's centroid, then each weight grows or shrinks by its
 * cell's area against its target, each change damped while the error flickers.
 */
function adapt(sites: Site[], cells: readonly (Point[] | undefined)[], polygon: readonly Point[], flickering: number): (Point[] | undefined)[] {
  const moved = 1 - 0.5 * flickering;
  sites.forEach((site, i) => {
    const cell = cells[i];
    if (cell === undefined) return;
    const [cx, cy] = polygonCentroid(cell);
    site.x += (cx - site.x) * moved;
    site.y += (cy - site.y) * moved;
  });
  fixOverweighted(sites);
  const repositioned = powerCells(sites, polygon);
  const damping = MAX_WEIGHT_CHANGE * flickering;
  sites.forEach((site, i) => {
    const ratio = Math.min(Math.max(site.target / areaOf(repositioned[i]), 1 - MAX_WEIGHT_CHANGE + damping), 1 + MAX_WEIGHT_CHANGE - damping);
    site.weight = Math.max(site.weight * ratio, EPSILON);
  });
  fixOverweighted(sites);
  return powerCells(sites, polygon);
}

/**
 * Raises light weights until no site outweighs another by more than their squared distance, so each
 * site lies in its own cell (d3-voronoi-map's second variant).
 */
function fixOverweighted(sites: Site[]): void {
  for (let fixes = 0; fixes < MAX_FIXES; fixes++) {
    const pair = overweighted(sites);
    if (pair === undefined) return;
    const [heavy, light, squared] = pair;
    light.weight += heavy.weight - light.weight - squared + EPSILON;
  }
}

/** The first pair whose heavier site outweighs the lighter by more than their squared distance. */
function overweighted(sites: readonly Site[]): [heavy: Site, light: Site, squared: number] | undefined {
  for (let i = 0; i < sites.length; i++) {
    const a = sites[i]!;
    for (let j = i + 1; j < sites.length; j++) {
      const b = sites[j]!;
      const squared = (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);
      if (squared < Math.abs(a.weight - b.weight)) return a.weight > b.weight ? [a, b, squared] : [b, a, squared];
    }
  }
  return undefined;
}

/**
 * The power diagram of `sites` in `polygon`: each site's cell is the polygon less the half-plane
 * nearer each other site by power, |p − s|² − weight.
 */
function powerCells(sites: readonly Site[], polygon: readonly Point[]): (Point[] | undefined)[] {
  return sites.map((site, i) => {
    let cell: Point[] | undefined = [...polygon];
    for (let j = 0; j < sites.length && cell !== undefined; j++) {
      if (j === i) continue;
      const other = sites[j]!;
      const normal: Point = [2 * (other.x - site.x), 2 * (other.y - site.y)];
      const c = other.x * other.x + other.y * other.y - site.x * site.x - site.y * site.y - other.weight + site.weight;
      // Two sites in one place with equal weights: the earlier one keeps the cell.
      if (normal[0] === 0 && normal[1] === 0) {
        if (c < 0 || (c === 0 && j < i)) cell = undefined;
        continue;
      }
      cell = clipHalfPlane(cell, normal, c);
    }
    return cell;
  });
}

/** A random point inside the polygon, tried within its bounding box, as d3 places sites. */
function randomPoint(polygon: readonly Point[], random: () => number): Point {
  const xs = polygon.map(([x]) => x);
  const ys = polygon.map(([, y]) => y);
  const [minX, minY] = [Math.min(...xs), Math.min(...ys)];
  const [dx, dy] = [Math.max(...xs) - minX, Math.max(...ys) - minY];
  for (let tries = 0; tries < MAX_TRIES; tries++) {
    const point: Point = [minX + dx * random(), minY + dy * random()];
    if (polygonContains(polygon, point)) return point;
  }
  // A polygon too thin to hit: a random point between its centroid and a corner, which a convex
  // polygon always holds.
  const [cx, cy] = polygonCentroid(polygon);
  const corner = polygon[Math.floor(random() * polygon.length)]!;
  const t = random();
  return [cx + (corner[0] - cx) * t, cy + (corner[1] - cy) * t];
}

/** How many past rounds the flickering of the error is judged over. */
const FLICKER_ROUNDS = 10;
/** Recent changes of direction count more: 3, 2, then 1 for the rest. */
const FLICKER_WEIGHTS = Array.from({ length: FLICKER_ROUNDS }, (_, i) => Math.max(3 - i, 1));
const FLICKER_WEIGHT_SUM = FLICKER_WEIGHTS.reduce((sum, weight) => sum + weight, 0);

/** How much the total error has been turning between growing and shrinking, as d3's FlickeringMitigation measures it. */
class Flickering {
  readonly #total: number;
  #lastError = NaN;
  #lastGrowth = NaN;
  /** Newest first: whether each round's growth changed direction. */
  readonly #changes: boolean[] = [];

  constructor(total: number) {
    this.#total = total;
  }

  add(error: number): void {
    const before = this.#lastError;
    this.#lastError = error;
    let growthBefore = NaN;
    if (!Number.isNaN(before)) {
      growthBefore = this.#lastGrowth;
      this.#lastGrowth = error >= before ? 1 : -1;
    }
    if (!Number.isNaN(growthBefore)) this.#changes.unshift(this.#lastGrowth !== growthBefore);
    if (this.#changes.length > FLICKER_ROUNDS) this.#changes.pop();
  }

  /** From 0, steady, to 1, turning every round; 0 until enough rounds are known or while the error is large. */
  ratio(): number {
    if (this.#changes.length < FLICKER_ROUNDS) return 0;
    if (this.#lastError > this.#total / 10) return 0;
    const changed = this.#changes.reduce((sum, change, i) => sum + (change ? FLICKER_WEIGHTS[i]! : 0), 0);
    return changed / FLICKER_WEIGHT_SUM;
  }
}
