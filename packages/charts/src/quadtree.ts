// A quadtree of points, for the force layout's many-body and collision forces. A port of d3-quadtree
// 3.0.2 (Copyright 2010-2026 Mike Bostock, ISC; see THIRD_PARTY_NOTICES.md): a tree built from points as
// d3-force builds it, `quadtree(data, x, y)` through `addAll`, `cover` and `add`, and walked before and
// after each node's children (`visit`, `visitAfter`). Points exactly coincident share a leaf, chained by
// `next`, the newest first. It uses + − × ÷ and Math's floor only, so every JavaScript engine builds the
// same tree. The points here are never NaN, so d3's checks for invalid points are left out.

/** What the many-body force keeps at a node: its strength and its centre. */
export interface Tally {
  value: number;
  x: number;
  y: number;
}

export interface QuadLeaf<T> extends Tally {
  data: T;
  /** The next point at exactly the same place. */
  next: QuadLeaf<T> | undefined;
}

export interface QuadBranch<T> extends Tally {
  /** The four quadrants: top left, top right, bottom left, bottom right, by `bottom << 1 | right`. */
  children: (QuadNode<T> | undefined)[];
}

export type QuadNode<T> = QuadLeaf<T> | QuadBranch<T>;

/** Called with a node and its square; for `visit`, returning true skips the node's children. */
export type QuadVisitor<T> = (node: QuadNode<T>, x0: number, y0: number, x1: number, y1: number) => boolean | void;

interface Quad<T> {
  node: QuadNode<T>;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const tally = (): Tally => ({ value: 0, x: 0, y: 0 });
const branch = <T>(): QuadBranch<T> => ({ ...tally(), children: [undefined, undefined, undefined, undefined] });

export const isBranch = <T>(node: QuadNode<T>): node is QuadBranch<T> => 'children' in node;

export class Quadtree<T> {
  #x0 = NaN;
  #y0 = NaN;
  #x1 = NaN;
  #y1 = NaN;
  #root: QuadNode<T> | undefined;

  /** The tree of `data`, each placed at `xOf` and `yOf`: d3-quadtree's `quadtree(data, x, y)`. */
  constructor(
    data: readonly T[],
    private readonly xOf: (d: T) => number,
    private readonly yOf: (d: T) => number,
  ) {
    this.#addAll(data);
  }

  /** Calls `visitor` on each node before its children, which it skips where `visitor` returns true. */
  visit(visitor: QuadVisitor<T>): void {
    const quads: Quad<T>[] = [];
    if (this.#root !== undefined) quads.push({ node: this.#root, x0: this.#x0, y0: this.#y0, x1: this.#x1, y1: this.#y1 });
    for (let q = quads.pop(); q !== undefined; q = quads.pop()) {
      const { node, x0, y0, x1, y1 } = q;
      if (!visitor(node, x0, y0, x1, y1) && isBranch(node)) {
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const [c0, c1, c2, c3] = node.children;
        if (c3 !== undefined) quads.push({ node: c3, x0: xm, y0: ym, x1, y1 });
        if (c2 !== undefined) quads.push({ node: c2, x0, y0: ym, x1: xm, y1 });
        if (c1 !== undefined) quads.push({ node: c1, x0: xm, y0, x1, y1: ym });
        if (c0 !== undefined) quads.push({ node: c0, x0, y0, x1: xm, y1: ym });
      }
    }
  }

  /** Calls `visitor` on each node after its children. */
  visitAfter(visitor: QuadVisitor<T>): void {
    const quads: Quad<T>[] = [];
    const after: Quad<T>[] = [];
    if (this.#root !== undefined) quads.push({ node: this.#root, x0: this.#x0, y0: this.#y0, x1: this.#x1, y1: this.#y1 });
    for (let q = quads.pop(); q !== undefined; q = quads.pop()) {
      const { node } = q;
      if (isBranch(node)) {
        const { x0, y0, x1, y1 } = q;
        const xm = (x0 + x1) / 2;
        const ym = (y0 + y1) / 2;
        const [c0, c1, c2, c3] = node.children;
        if (c0 !== undefined) quads.push({ node: c0, x0, y0, x1: xm, y1: ym });
        if (c1 !== undefined) quads.push({ node: c1, x0: xm, y0, x1, y1: ym });
        if (c2 !== undefined) quads.push({ node: c2, x0, y0: ym, x1: xm, y1 });
        if (c3 !== undefined) quads.push({ node: c3, x0: xm, y0: ym, x1, y1 });
      }
      after.push(q);
    }
    for (let q = after.pop(); q !== undefined; q = after.pop()) visitor(q.node, q.x0, q.y0, q.x1, q.y1);
  }

  // Covers the points' extent first, then adds each: the tree d3-force builds, which can differ from
  // adding the points one by one.
  #addAll(data: readonly T[]): void {
    const xs = data.map((d) => this.xOf(d));
    const ys = data.map((d) => this.yOf(d));
    let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
    xs.forEach((x, i) => {
      const y = ys[i]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    });
    if (x0 > x1 || y0 > y1) return;
    this.#cover(x0, y0);
    this.#cover(x1, y1);
    data.forEach((d, i) => this.#add(xs[i]!, ys[i]!, d));
  }

  // Widens the square to cover the point: from whole numbers at first, so that doubling it later keeps
  // every quadrant's edges exact.
  #cover(x: number, y: number): void {
    let [x0, y0, x1, y1] = [this.#x0, this.#y0, this.#x1, this.#y1];
    if (Number.isNaN(x0)) {
      x0 = Math.floor(x);
      x1 = x0 + 1;
      y0 = Math.floor(y);
      y1 = y0 + 1;
    } else {
      let z = x1 - x0 || 1;
      let node = this.#root;
      while (x0 > x || x >= x1 || y0 > y || y >= y1) {
        const i = ((y < y0 ? 1 : 0) << 1) | (x < x0 ? 1 : 0);
        const parent = branch<T>();
        parent.children[i] = node;
        node = parent;
        z *= 2;
        switch (i) {
          case 0:
            x1 = x0 + z;
            y1 = y0 + z;
            break;
          case 1:
            x0 = x1 - z;
            y1 = y0 + z;
            break;
          case 2:
            x1 = x0 + z;
            y0 = y1 - z;
            break;
          default:
            x0 = x1 - z;
            y0 = y1 - z;
        }
      }
      // A lone leaf at the root stays the root: d3 only wraps a branch.
      if (this.#root !== undefined && isBranch(this.#root)) this.#root = node;
    }
    [this.#x0, this.#y0, this.#x1, this.#y1] = [x0, y0, x1, y1];
  }

  #add(x: number, y: number, d: T): void {
    const leaf: QuadLeaf<T> = { ...tally(), data: d, next: undefined };
    let node = this.#root;
    if (node === undefined) {
      this.#root = leaf;
      return;
    }
    let [x0, y0, x1, y1] = [this.#x0, this.#y0, this.#x1, this.#y1];
    let parent: QuadBranch<T> | undefined;
    let i = 0;
    // Finds the leaf for the new point, or an empty quadrant for it.
    while (isBranch(node)) {
      const xm = (x0 + x1) / 2;
      const right = x >= xm;
      if (right) x0 = xm;
      else x1 = xm;
      const ym = (y0 + y1) / 2;
      const bottom = y >= ym;
      if (bottom) y0 = ym;
      else y1 = ym;
      parent = node;
      i = ((bottom ? 1 : 0) << 1) | (right ? 1 : 0);
      const child: QuadNode<T> | undefined = node.children[i];
      if (child === undefined) {
        node.children[i] = leaf;
        return;
      }
      node = child;
    }
    const [xp, yp] = [this.xOf(node.data), this.yOf(node.data)];
    if (x === xp && y === yp) {
      leaf.next = node;
      if (parent === undefined) this.#root = leaf;
      else parent.children[i] = leaf;
      return;
    }
    // Splits the leaf's quadrant until the old point and the new one fall apart.
    let j: number;
    do {
      const next = branch<T>();
      if (parent === undefined) this.#root = next;
      else parent.children[i] = next;
      parent = next;
      const xm = (x0 + x1) / 2;
      const right = x >= xm;
      if (right) x0 = xm;
      else x1 = xm;
      const ym = (y0 + y1) / 2;
      const bottom = y >= ym;
      if (bottom) y0 = ym;
      else y1 = ym;
      i = ((bottom ? 1 : 0) << 1) | (right ? 1 : 0);
      j = ((yp >= ym ? 1 : 0) << 1) | (xp >= xm ? 1 : 0);
    } while (i === j);
    parent.children[j] = node;
    parent.children[i] = leaf;
  }
}
