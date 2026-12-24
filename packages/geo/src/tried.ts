/** Counts the edges tried in a search over a map, which neither its positions nor the budget of strokes bound. */
export class Tried {
  readonly #most: number;
  readonly #search: string;
  #edges = 0;

  /** `search` ends the message for more than `most` edges, as in `to find room for labels`. */
  constructor(most: number, search: string) {
    this.#most = most;
    this.#search = search;
  }

  /** Throws a plain error, as the budget of strokes does, before the edges are tried. */
  add(edges: number): void {
    this.#edges += edges;
    if (this.#edges > this.#most) throw new Error(`Drawing too complex (more than ${this.#most} edges tried ${this.#search})`);
  }
}
